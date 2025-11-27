import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'apupal_reservas',
  password: process.env.DB_PASSWORD,
  port: parseInt(process.env.DB_PORT) || 5432,
});

async function resetDB () {
  try {
    // Eliminar la tabla horarios
    await pool.query('DROP TABLE IF EXISTS horarios CASCADE;');
    console.log('✅ Tabla horarios eliminada correctamente');

    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

resetDB();