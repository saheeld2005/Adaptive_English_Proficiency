// One shared PostgreSQL connection pool for the whole app.
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Small helper so routes can just write: const rows = await query('SELECT ...', [id])
export async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}
