const { getPool, initDatabase } = require('./db');
async function test() {
  await initDatabase();
  const pool = getPool();
  const now = new Date();
  now.setMinutes(now.getMinutes() + 60); // exactly 60 mins
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const dateStr = new Date().toISOString().split('T')[0];

  console.log('Inserting test booking for today at', timeStr);
  const result = await pool.query(
    "INSERT INTO reservations (guest_name, email, phone, guest_count, booking_date, time_slot, status) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    ['Reminder Test', 'test@test.com', '123', 2, dateStr, timeStr, 'confirmed']
  );
  console.log('Inserted ID:', result.rows[0].id);
  process.exit(0);
}
test();
