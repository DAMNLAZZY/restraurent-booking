const { getPool, initDatabase } = require('./db');
async function test() {
  await initDatabase();
  const pool = getPool();
  const todayStr = new Date().toISOString().split('T')[0];
  const res = await pool.query("SELECT * FROM reservations WHERE status = 'confirmed' AND booking_date = $1", [todayStr]);
  console.log('Found:', res.rows.length);
  const now = new Date();
  res.rows.forEach(r => {
    const [hours, mins] = r.time_slot.split(':').map(Number);
    const arrivalTime = new Date();
    arrivalTime.setHours(hours, mins, 0, 0);
    const diffMs = arrivalTime.getTime() - now.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    console.log(r.time_slot, 'diffMins:', diffMins);
  });
  process.exit(0);
}
test();
