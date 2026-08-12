const { getPool, initDatabase } = require('./db');
async function run() {
  await initDatabase();
  const pool = getPool();
  try {
    await pool.query('ALTER TABLE reservations ADD COLUMN cancel_token VARCHAR(255)');
    console.log('Added cancel_token column');
  } catch (err) {
    if (err.code === '42701') console.log('Column cancel_token already exists');
    else console.error(err);
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS blocked_dates (
        id SERIAL PRIMARY KEY,
        blocked_date DATE NOT NULL UNIQUE,
        reason VARCHAR(255)
      )
    `);
    console.log('Created blocked_dates table');
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}
run();
