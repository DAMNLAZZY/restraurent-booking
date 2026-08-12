const { getPool, initDatabase } = require('./db');
async function run() {
  await initDatabase();
  const pool = getPool();
  try {
    await pool.query("ALTER TABLE reservations ADD COLUMN order_items JSONB DEFAULT '[]'::jsonb");
    console.log('Added order_items column');
  } catch (err) {
    if (err.code === '42701') {
      console.log('Column order_items already exists');
    } else {
      console.error(err);
    }
  }
  process.exit(0);
}
run();
