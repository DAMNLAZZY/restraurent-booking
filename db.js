// ===== Nipha Winery — PostgreSQL Database Connection =====
const { Pool } = require('pg');
require('dotenv').config();

const DB_NAME = process.env.DB_NAME || 'nipha_winery';

let pool;

/**
 * Initialize database: create DB if not exists, create tables, return pool
 */
async function initDatabase() {
  // First connect to default 'postgres' database to create our DB
  const initPool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: 'postgres',
  });

  try {
    const dbCheck = await initPool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`, [DB_NAME]
    );

    if (dbCheck.rows.length === 0) {
      await initPool.query(`CREATE DATABASE "${DB_NAME}"`);
      console.log(`✅ Database "${DB_NAME}" created`);
    } else {
      console.log(`✅ Database "${DB_NAME}" exists`);
    }
  } catch (err) {
    // If we can't create it, assume it exists or user will create manually
    console.warn(`⚠️ Could not auto-create database: ${err.message}`);
  } finally {
    await initPool.end();
  }

  // Now connect to our actual database
  pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: DB_NAME,
    max: 10,
  });

  // Create reservations table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reservations (
      id               SERIAL PRIMARY KEY,
      guest_name       VARCHAR(255) NOT NULL,
      email            VARCHAR(255) NOT NULL,
      phone            VARCHAR(50)  NOT NULL,
      guest_count      VARCHAR(10)  NOT NULL,
      booking_date     DATE         NOT NULL,
      time_slot        VARCHAR(20)  NOT NULL,
      allergies        TEXT,
      special_requests TEXT,
      status           VARCHAR(20)  DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
      created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log('✅ Table "reservations" ready');

  return pool;
}

/**
 * Get the connection pool (must call initDatabase first)
 */
function getPool() {
  if (!pool) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return pool;
}

module.exports = { initDatabase, getPool };
