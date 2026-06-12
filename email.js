// ===== Nipha Winery — Email Notification Service (Resend) =====
const { Resend } = require('resend');
require('dotenv').config();

let resend;

if (process.env.RESEND_API_KEY) {
  resend = new Resend(process.env.RESEND_API_KEY);
  console.log('📧 Email service ready (Resend)');
} else {
  console.warn('⚠️ Email not configured. Set RESEND_API_KEY in .env');
}

// Sender address — Resend free tier uses onboarding@resend.dev
const FROM_ADDRESS = process.env.EMAIL_FROM || 'Nipha Winery <onboarding@resend.dev>';

/**
 * Send a reservation status notification email to the guest.
 */
async function sendStatusEmail(reservation, newStatus) {
  if (!resend) return;

  const { guest_name, email, booking_date, time_slot, guest_count } = reservation;
  const formattedDate = formatDateNice(booking_date);
  const subject = getSubject(newStatus);
  const html = getStatusEmailHTML(guest_name, formattedDate, time_slot, guest_count, newStatus);

  const recipient = process.env.TEST_EMAIL_REDIRECT || email;
  if (process.env.TEST_EMAIL_REDIRECT) {
    console.log(`[TEST MODE] Redirecting status email (intended for ${email}) to ${recipient}`);
  }

  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: [recipient],
      subject: `${subject}${process.env.TEST_EMAIL_REDIRECT ? ` (Test Mode: Guest = ${email})` : ''}`,
      html,
    });
    console.log(`📧 Email sent to ${recipient} — Status: ${newStatus}`);
  } catch (err) {
    console.error(`❌ Failed to send email to ${recipient}:`, err.message);
  }
}

/**
 * Send a booking confirmation email immediately when a reservation is created.
 */
async function sendBookingReceivedEmail(reservation) {
  if (!resend) return;

  const { guest_name, email, booking_date, time_slot, guest_count, allergies, special_requests } = reservation;
  const formattedDate = formatDateNice(booking_date);
  const allergyText = allergies || 'None';
  const requestsText = special_requests || 'None';

  const recipient = process.env.TEST_EMAIL_REDIRECT || email;
  if (process.env.TEST_EMAIL_REDIRECT) {
    console.log(`[TEST MODE] Redirecting booking received email (intended for ${email}) to ${recipient}`);
  }

  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: [recipient],
      subject: `🍷 Booking Received — Nipha Winery${process.env.TEST_EMAIL_REDIRECT ? ` (Test Mode: Guest = ${email})` : ''}`,
      html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#0d0a07;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:600px;margin:24px auto;background:#1a1510;border:1px solid rgba(200,164,86,0.15);border-radius:16px;overflow:hidden;">
    
    <div style="background:linear-gradient(135deg,#9e7e38,#c8a456);padding:32px;text-align:center;">
      <h1 style="margin:0;font-size:28px;color:#0d0a07;font-weight:700;">🍷 Nipha Winery</h1>
      <p style="margin:8px 0 0;font-size:14px;color:rgba(13,10,7,0.7);letter-spacing:2px;text-transform:uppercase;">Booking Received</p>
    </div>

    <div style="padding:36px 32px;">
      <p style="color:#f5efe3;font-size:18px;margin:0 0 8px;">Hello ${esc(guest_name)},</p>
      <p style="color:#a89e8f;font-size:15px;line-height:1.7;margin:0 0 28px;">
        Thank you for your reservation! We've received your booking and our team will confirm it shortly. You'll receive another email once confirmed.
      </p>

      <div style="background:#12100e;border:1px solid rgba(200,164,86,0.12);border-radius:12px;padding:24px;">
        <h3 style="color:#c8a456;font-size:13px;text-transform:uppercase;letter-spacing:2px;margin:0 0 16px;">Reservation Details</h3>
        <table style="width:100%;border-collapse:collapse;">
          ${row('📅 Date', formattedDate)}
          ${row('🕐 Time', esc(time_slot))}
          ${row('👥 Guests', esc(guest_count))}
          ${row('⚠️ Allergies', esc(allergyText))}
          ${row('📝 Requests', esc(requestsText), true)}
        </table>
      </div>

      <p style="color:#a89e8f;font-size:13px;line-height:1.7;margin:28px 0 0;text-align:center;">
        Status: <span style="color:#ff9800;font-weight:600;">⏳ Pending Confirmation</span>
      </p>
    </div>

    ${footer()}
  </div>
</body>
</html>`,
    });
    console.log(`📧 Booking received email sent to ${recipient}`);
  } catch (err) {
    console.error(`❌ Failed to send booking email to ${recipient}:`, err.message);
  }
}

// ===== HELPERS =====

function formatDateNice(dateStr) {
  const dateOnly = String(dateStr).split('T')[0];
  const d = new Date(dateOnly + 'T00:00:00');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function getSubject(status) {
  switch (status) {
    case 'confirmed':  return '✅ Reservation Confirmed — Nipha Winery';
    case 'cancelled':  return '❌ Reservation Cancelled — Nipha Winery';
    case 'completed':  return '🎉 Thank You for Visiting — Nipha Winery';
    default:           return '🍷 Reservation Update — Nipha Winery';
  }
}

function getStatusEmailHTML(name, date, time, guests, status) {
  const cfg = {
    confirmed: { color: '#4caf50', icon: '✅', title: 'Reservation Confirmed!', message: 'Great news! Your reservation has been confirmed. We look forward to welcoming you at Nipha Winery.', badge: 'Confirmed' },
    cancelled: { color: '#ef5350', icon: '❌', title: 'Reservation Cancelled', message: "We're sorry to inform you that your reservation has been cancelled. If you believe this is an error, please contact us directly.", badge: 'Cancelled' },
    completed: { color: '#2196f3', icon: '🎉', title: 'Thank You for Visiting!', message: "We hope you had a wonderful experience at Nipha Winery. We'd love to see you again soon!", badge: 'Completed' }
  }[status] || { color: '#c8a456', icon: '🍷', title: 'Reservation Update', message: 'Your reservation status has been updated.', badge: status };

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#0d0a07;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:600px;margin:24px auto;background:#1a1510;border:1px solid rgba(200,164,86,0.15);border-radius:16px;overflow:hidden;">
    
    <div style="background:linear-gradient(135deg,#9e7e38,#c8a456);padding:32px;text-align:center;">
      <h1 style="margin:0;font-size:28px;color:#0d0a07;font-weight:700;">🍷 Nipha Winery</h1>
      <p style="margin:8px 0 0;font-size:14px;color:rgba(13,10,7,0.7);letter-spacing:2px;text-transform:uppercase;">Reservation Update</p>
    </div>

    <div style="padding:36px 32px;">
      <p style="color:#f5efe3;font-size:18px;margin:0 0 8px;">Hello ${esc(name)},</p>
      <p style="color:#a89e8f;font-size:15px;line-height:1.7;margin:0 0 28px;">${cfg.message}</p>

      <div style="background:#12100e;border:1px solid rgba(200,164,86,0.12);border-radius:12px;padding:24px;">
        <h3 style="color:#c8a456;font-size:13px;text-transform:uppercase;letter-spacing:2px;margin:0 0 16px;">Your Reservation</h3>
        <table style="width:100%;border-collapse:collapse;">
          ${row('📅 Date', date)}
          ${row('🕐 Time', esc(time))}
          ${row('👥 Guests', esc(guests), true)}
        </table>
      </div>

      <p style="text-align:center;margin:28px 0 0;">
        <span style="display:inline-block;padding:8px 24px;border-radius:50px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:1px;background:${cfg.color}22;color:${cfg.color};">
          ${cfg.icon} ${cfg.badge}
        </span>
      </p>
    </div>

    ${footer()}
  </div>
</body>
</html>`;
}

function row(label, value, isLast = false) {
  const border = isLast ? '' : 'border-bottom:1px solid rgba(200,164,86,0.08);';
  return `<tr>
    <td style="padding:10px 0;color:#8a8279;font-size:14px;${border}">${label}</td>
    <td style="padding:10px 0;color:#f5efe3;font-size:14px;text-align:right;font-weight:600;${border}">${value}</td>
  </tr>`;
}

function footer() {
  return `<div style="padding:24px 32px;border-top:1px solid rgba(200,164,86,0.1);text-align:center;">
    <p style="color:#5e574e;font-size:12px;margin:0;">Nipha Winery Estate · Vineyard Road, Nashik, Maharashtra 422003</p>
    <p style="color:#5e574e;font-size:12px;margin:6px 0 0;">📞 +91 98765 43210 · ✉️ hello@niphawinery.com</p>
  </div>`;
}

function esc(text) {
  if (!text) return '';
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = { sendStatusEmail, sendBookingReceivedEmail };
