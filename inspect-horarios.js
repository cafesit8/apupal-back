import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'apupal_reservas',
  password: process.env.DB_PASSWORD,
  port: parseInt(process.env.DB_PORT) || 5432,
});

async function inspect (fecha) {
  try {
    const res = await pool.query('SELECT id, fecha, hora_id, hora12, disponible, reservada, academy, price_per_hour FROM horarios WHERE fecha = $1 ORDER BY hora_id', [fecha]);
    console.log(`Found ${res.rows.length} rows for ${fecha}`);
    for (const r of res.rows) console.log(r);
  } catch (e) {
    console.error('Error querying horarios:', e.message);
  } finally {
    await pool.end();
  }
}

const fecha = process.argv[2] || '2025-11-09';
inspect(fecha).then(() => process.exit(0));
