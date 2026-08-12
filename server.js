// ===== Nipha Winery — Express Server =====
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { initDatabase, getPool } = require('./db');
const { sendStatusEmail, sendBookingReceivedEmail } = require('./email');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve customer site (static files from root)
app.use(express.static(path.join(__dirname), {
  index: 'index.html',
  extensions: ['html'],
}));

// Serve admin site
app.use('/admin', express.static(path.join(__dirname, 'admin')));

// ==========================================
//  SSE ADMIN UPDATES
// ==========================================
let adminClients = [];

function emitAdminUpdate() {
  adminClients.forEach(client => {
    client.res.write(`data: ${JSON.stringify({ type: 'update' })}\n\n`);
  });
}

app.get('/api/admin/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const client = { id: Date.now(), res };
  adminClients.push(client);

  req.on('close', () => {
    adminClients = adminClients.filter(c => c.id !== client.id);
  });
});

// ==========================================
//  API ROUTES
// ==========================================

// ----- CREATE reservation (from customer site) -----
app.post('/api/reservations', async (req, res) => {
  try {
    const { guest_name, email, phone, guest_count, booking_date, time_slot, allergies, special_requests, status } = req.body;

    // Validate required fields
    if (!guest_name || !email || !phone || !guest_count || !booking_date || !time_slot) {
      return res.status(400).json({ error: 'All required fields must be provided.' });
    }

    // Validate dates
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const booking = new Date(booking_date + 'T00:00:00');
    
    const diffTime = booking.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 2) {
      return res.status(400).json({ error: 'Reservations must be made at least 2 days in advance.' });
    }
    if (diffDays > 90) {
      return res.status(400).json({ error: 'Reservations cannot be made more than 3 months in advance.' });
    }

    const pool = getPool();

    // Check if date is blocked
    const blockedRes = await pool.query("SELECT * FROM blocked_dates WHERE blocked_date = $1", [booking_date]);
    if (blockedRes.rowCount > 0) {
      return res.status(400).json({ error: `Sorry, we are closed on this date: ${blockedRes.rows[0].reason || 'Private Event'}` });
    }

    // Check table capacity (max 10 tables per slot, 1 table = up to 4 guests)
    const tablesNeeded = Math.ceil(parseInt(guest_count) / 4.0);
    const capacityRes = await pool.query(
      "SELECT SUM(CEIL(CAST(guest_count AS numeric) / 4.0)) as tables_booked FROM reservations WHERE booking_date = $1 AND time_slot = $2 AND status IN ('pending', 'confirmed')",
      [booking_date, time_slot]
    );
    const tablesBooked = parseInt(capacityRes.rows[0].tables_booked || 0);

    if (tablesBooked + tablesNeeded > 10) {
      return res.status(409).json({ error: 'This time slot is full. Please choose another time slot or date.' });
    }

    const cancel_token = crypto.randomBytes(16).toString('hex');
    const finalStatus = status || 'pending';

    const result = await pool.query(
      `INSERT INTO reservations (guest_name, email, phone, guest_count, booking_date, time_slot, allergies, special_requests, cancel_token, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [guest_name, email, phone, guest_count, booking_date, time_slot, allergies || '', special_requests || '', cancel_token, finalStatus]
    );

    const newId = result.rows[0].id;

    // Send booking received email (async, don't block response)
    sendBookingReceivedEmail({ id: newId, guest_name, email, booking_date, time_slot, guest_count, allergies, special_requests, cancel_token })
      .catch(err => console.error('Email send error:', err));

    // Notify admin clients of new booking
    emitAdminUpdate();

    res.status(201).json({
      message: 'Reservation created successfully',
      id: newId,
    });
  } catch (err) {
    console.error('Error creating reservation:', err);
    res.status(500).json({ error: 'Failed to create reservation.' });
  }
});

// ----- GET all reservations (for admin) -----
app.get('/api/reservations', async (req, res) => {
  try {
    const pool = getPool();
    const { status, search, date } = req.query;

    let query = 'SELECT * FROM reservations';
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (status && status !== 'all') {
      conditions.push(`status = $${paramIndex++}`);
      params.push(status);
    }

    if (date) {
      conditions.push(`booking_date = $${paramIndex++}`);
      params.push(date);
    }

    if (search) {
      conditions.push(`(guest_name ILIKE $${paramIndex} OR email ILIKE $${paramIndex} OR phone ILIKE $${paramIndex})`);
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY booking_date DESC, created_at DESC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching reservations:', err);
    res.status(500).json({ error: 'Failed to fetch reservations.' });
  }
});

// ----- GET dashboard stats -----
app.get('/api/reservations/stats', async (req, res) => {
  try {
    const pool = getPool();
    const today = new Date().toISOString().split('T')[0];

    const totalRes = await pool.query('SELECT COUNT(*) as count FROM reservations');
    const todayRes = await pool.query('SELECT COUNT(*) as count FROM reservations WHERE booking_date = $1', [today]);
    const upcomingRes = await pool.query("SELECT COUNT(*) as count FROM reservations WHERE booking_date >= $1 AND status IN ('pending', 'confirmed')", [today]);
    const cancelledRes = await pool.query("SELECT COUNT(*) as count FROM reservations WHERE status = 'cancelled'");
    const pendingRes = await pool.query("SELECT COUNT(*) as count FROM reservations WHERE status = 'pending'");

    res.json({
      total: parseInt(totalRes.rows[0].count),
      today: parseInt(todayRes.rows[0].count),
      upcoming: parseInt(upcomingRes.rows[0].count),
      cancelled: parseInt(cancelledRes.rows[0].count),
      pending: parseInt(pendingRes.rows[0].count),
    });
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch stats.' });
  }
});

// ----- UPDATE reservation status -----
app.patch('/api/reservations/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'confirmed', 'cancelled', 'completed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${validStatuses.join(', ')}` });
    }

    const pool = getPool();
    const result = await pool.query('UPDATE reservations SET status = $1 WHERE id = $2', [status, id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }

    // Fetch reservation details and send email notification
    const reservationRes = await pool.query('SELECT * FROM reservations WHERE id = $1', [id]);
    if (reservationRes.rows.length > 0 && ['confirmed', 'cancelled', 'completed'].includes(status)) {
      sendStatusEmail(reservationRes.rows[0], status)
        .catch(err => console.error('Email send error:', err));
    }

    // Notify admin clients of status change
    emitAdminUpdate();

    res.json({ message: 'Status updated successfully' });
  } catch (err) {
    console.error('Error updating status:', err);
    res.status(500).json({ error: 'Failed to update status.' });
  }
});

// ----- UPDATE reservation order -----
app.patch('/api/reservations/:id/order', async (req, res) => {
  try {
    const { id } = req.params;
    const { order_items } = req.body;

    if (!Array.isArray(order_items)) {
      return res.status(400).json({ error: 'order_items must be an array' });
    }

    const pool = getPool();
    const result = await pool.query('UPDATE reservations SET order_items = $1 WHERE id = $2 RETURNING *', [JSON.stringify(order_items), id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }

    emitAdminUpdate();
    res.json({ message: 'Order updated successfully', reservation: result.rows[0] });
  } catch (err) {
    console.error('Error updating order:', err);
    res.status(500).json({ error: 'Failed to update order.' });
  }
});

// ----- SEND Digital Bill -----
app.post('/api/reservations/:id/send-bill', async (req, res) => {
  try {
    const { id } = req.params;
    const pool = getPool();
    
    // Fetch reservation to ensure it exists and get email/order data
    const result = await pool.query('SELECT * FROM reservations WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }

    const reservation = result.rows[0];
    const orderItems = reservation.order_items || [];

    // Optional: We can mark the status as 'completed' automatically when bill is sent
    await pool.query("UPDATE reservations SET status = 'completed' WHERE id = $1", [id]);
    reservation.status = 'completed';

    // Send the email (Requires sendDigitalBillEmail in email.js)
    const { sendDigitalBillEmail } = require('./email');
    await sendDigitalBillEmail(reservation, orderItems);

    emitAdminUpdate();
    res.json({ message: 'Digital bill sent successfully' });
  } catch (err) {
    console.error('Error sending bill:', err);
    res.status(500).json({ error: 'Failed to send digital bill.' });
  }
});

// ----- DELETE reservation -----
app.delete('/api/reservations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const pool = getPool();
    const result = await pool.query('DELETE FROM reservations WHERE id = $1', [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }

    // Notify admin clients of deletion
    emitAdminUpdate();

    res.json({ message: 'Reservation deleted successfully' });
  } catch (err) {
    console.error('Error deleting reservation:', err);
    res.status(500).json({ error: 'Failed to delete reservation.' });
  }
});

// ----- GET booked slots for a specific date (for customer site) -----
app.get('/api/reservations/slots/:date', async (req, res) => {
  try {
    const { date } = req.params;
    const pool = getPool();

    // Check if the entire date is blocked
    const blockedRes = await pool.query("SELECT * FROM blocked_dates WHERE blocked_date = $1", [date]);
    if (blockedRes.rowCount > 0) {
      // Return a special flag indicating the day is blocked
      return res.json({ blockedDay: true, reason: blockedRes.rows[0].reason });
    }

    // Sum the tables needed per slot (1 table per 4 guests)
    const result = await pool.query(
      "SELECT time_slot, SUM(CEIL(CAST(guest_count AS numeric) / 4.0)) as tables FROM reservations WHERE booking_date = $1 AND status IN ('pending', 'confirmed') GROUP BY time_slot",
      [date]
    );

    // Winery has max 10 tables per slot
    const MAX_TABLES = 10;
    const bookedSlots = result.rows.filter(r => parseFloat(r.tables) >= MAX_TABLES).map(r => r.time_slot);

    res.json({ bookedSlots, blockedDay: false });
  } catch (err) {
    console.error('Error fetching slots:', err);
    res.status(500).json({ error: 'Failed to fetch slot availability.' });
  }
});

// ==========================================
//  BLOCKED DATES API
// ==========================================

app.get('/api/blocked-dates', async (req, res) => {
  try {
    const pool = getPool();
    const result = await pool.query("SELECT * FROM blocked_dates ORDER BY blocked_date ASC");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch blocked dates' });
  }
});

app.post('/api/blocked-dates', async (req, res) => {
  try {
    const { blocked_date, reason } = req.body;
    const pool = getPool();
    await pool.query("INSERT INTO blocked_dates (blocked_date, reason) VALUES ($1, $2) ON CONFLICT (blocked_date) DO UPDATE SET reason = $2", [blocked_date, reason || 'Closed']);
    res.json({ message: 'Date blocked successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to block date' });
  }
});

app.delete('/api/blocked-dates/:date', async (req, res) => {
  try {
    const pool = getPool();
    await pool.query("DELETE FROM blocked_dates WHERE blocked_date = $1", [req.params.date]);
    res.json({ message: 'Date unblocked' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to unblock date' });
  }
});

// ==========================================
//  CANCELLATION API
// ==========================================

app.get('/api/reservations/cancel', async (req, res) => {
  try {
    const { id, token } = req.query;
    if (!id || !token) return res.status(400).send('Invalid cancellation link.');

    const pool = getPool();
    const result = await pool.query("SELECT * FROM reservations WHERE id = $1 AND cancel_token = $2", [id, token]);
    
    if (result.rowCount === 0) {
      return res.status(404).send('Reservation not found or invalid token.');
    }

    const r = result.rows[0];
    if (r.status === 'cancelled') {
      return res.send('This reservation is already cancelled.');
    }

    await pool.query("UPDATE reservations SET status = 'cancelled' WHERE id = $1", [id]);
    
    // Notify admin clients
    emitAdminUpdate();
    
    // Send email to admin or just rely on SSE? SSE is enough.
    res.send(`
      <div style="font-family: sans-serif; text-align: center; margin-top: 50px;">
        <h1 style="color: #c8a456;">Reservation Cancelled</h1>
        <p>Your reservation for ${new Date(r.booking_date).toLocaleDateString()} at ${r.time_slot} has been cancelled.</p>
        <p>We hope to see you another time at Nipha Winery.</p>
      </div>
    `);
  } catch (err) {
    console.error('Cancel error:', err);
    res.status(500).send('Server error processing cancellation.');
  }
});

// ==========================================
//  REMINDER DAEMON (Runs every minute)
// ==========================================
const notifiedReminders = new Set();
const notifiedReminders24h = new Set();

setInterval(async () => {
  try {
    const pool = getPool();
    const todayStr = new Date().toISOString().split('T')[0];
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    // --- 1-Hour Admin Reminders (Today) ---
    const resToday = await pool.query(
      "SELECT * FROM reservations WHERE status = 'confirmed' AND booking_date = $1",
      [todayStr]
    );

    const now = new Date();

    resToday.rows.forEach(r => {
      const [hours, mins] = r.time_slot.split(':').map(Number);
      const arrivalTime = new Date();
      arrivalTime.setHours(hours, mins, 0, 0);

      const diffMs = arrivalTime.getTime() - now.getTime();
      const diffMins = Math.floor(diffMs / 60000);

      if (diffMins <= 65 && diffMins >= 55) {
        if (!notifiedReminders.has(r.id)) {
          notifiedReminders.add(r.id);
          adminClients.forEach(client => {
            client.res.write(`data: ${JSON.stringify({ type: 'reminder', reservation: r })}\n\n`);
          });
          console.log(`🛎️ Sent 1-hour admin reminder for reservation #${r.id} (${r.guest_name})`);
        }
      }
    });

    // --- 24-Hour Customer Reminders (Tomorrow) ---
    const resTomorrow = await pool.query(
      "SELECT * FROM reservations WHERE status = 'confirmed' AND booking_date = $1",
      [tomorrowStr]
    );

    resTomorrow.rows.forEach(r => {
      const [hours, mins] = r.time_slot.split(':').map(Number);
      const arrivalTime = new Date();
      arrivalTime.setDate(arrivalTime.getDate() + 1);
      arrivalTime.setHours(hours, mins, 0, 0);

      const diffMs = arrivalTime.getTime() - now.getTime();
      const diffHours = diffMs / 3600000;

      // If between 23.5 and 24.5 hours
      if (diffHours <= 24.5 && diffHours >= 23.5) {
        if (!notifiedReminders24h.has(r.id)) {
          notifiedReminders24h.add(r.id);
          const { send24HourReminderEmail } = require('./email');
          send24HourReminderEmail(r).catch(console.error);
          console.log(`📧 Sent 24-hour reminder email for reservation #${r.id} (${r.guest_name})`);
        }
      }
    });

  } catch (err) {
    console.error('Daemon error:', err);
  }
}, 60000); // Check every 60 seconds

// ==========================================
//  START SERVER
// ==========================================
async function start() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`\n🍷 Nipha Winery Server running at:`);
      console.log(`   Customer site:  http://localhost:${PORT}`);
      console.log(`   Admin panel:    http://localhost:${PORT}/admin`);
      console.log(`   API:            http://localhost:${PORT}/api/reservations\n`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err.message);
    console.error('\n💡 Make sure PostgreSQL is running and credentials are correct.');
    console.error('   You can create a .env file with: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME');
    process.exit(1);
  }
}

start();
