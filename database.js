import 'dotenv/config';
import { Pool } from 'pg';

// FORZAR uso de parámetros separados para desarrollo local
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'apupal_reservas',
  password: process.env.DB_PASSWORD,
  port: parseInt(process.env.DB_PORT) || 5432,
});

export async function initDB () {
  try {
    // Tabla de horarios
    await pool.query(`
      CREATE TABLE IF NOT EXISTS horarios (
        id SERIAL PRIMARY KEY,
        fecha DATE NOT NULL,
        hora_id INTEGER NOT NULL,
        hora12 TEXT NOT NULL,
        disponible BOOLEAN DEFAULT true,
        reservada BOOLEAN DEFAULT false,
        price_per_hour DECIMAL(10,2),
        academy BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(fecha, hora_id)
      )
    `);

    // Tabla de reservas
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reservas (
        id SERIAL PRIMARY KEY,
        codigo_reserva TEXT UNIQUE NOT NULL,
        cliente_email TEXT NOT NULL,
        cliente_nombre TEXT,
        fecha DATE NOT NULL,
        hora_id INTEGER NOT NULL,
        hora12 TEXT NOT NULL,
        monto_pagado DECIMAL(10,2),
        pago_id TEXT,
        status TEXT DEFAULT 'confirmada',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ PostgreSQL inicializado');
  } catch (error) {
    console.error('Error DB:', error);
  }
}

export async function generarHorarios (fecha) {
  const horasBase = [
    { id: 1, hora12: "6:00AM - 7:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 2, hora12: "7:00AM - 8:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 3, hora12: "8:00AM - 9:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 4, hora12: "9:00AM - 10:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 5, hora12: "10:00AM - 11:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 6, hora12: "11:00AM - 12:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 7, hora12: "12:00PM - 1:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 8, hora12: "1:00PM - 2:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 9, hora12: "2:00PM - 3:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 10, hora12: "3:00PM - 4:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 25 },
    { id: 11, hora12: "4:00PM - 5:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 25 },
    { id: 12, hora12: "5:00PM - 6:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 25 },
    { id: 13, hora12: "6:00PM - 7:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 30 },
    { id: 14, hora12: "7:00PM - 8:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 30 },
    { id: 15, hora12: "8:00PM - 9:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 30 },
    { id: 16, hora12: "9:00PM - 10:00PM", disponible: false, reservada: true, academy: true, price_per_hour: 30 },
    { id: 17, hora12: "10:00PM - 11:00PM", disponible: true, reservada: false, academy: false, price_per_hour: 30 },
    { id: 18, hora12: "11:00PM - 12:00AM", disponible: true, reservada: false, academy: false, price_per_hour: 30 }
  ];

  // Detectar si la fecha es domingo (0 = domingo). Usamos UTC para evitar problemas de huso horario.
  const isSunday = (new Date(fecha + 'T00:00:00Z')).getUTCDay() === 0;

  for (const time of horasBase) {
    // Si es domingo, forzamos academy = false y que esté disponible
    const academy = isSunday ? false : time.academy;
    const disponible = isSunday ? true : time.disponible;
    const reservada = isSunday ? false : time.reservada;

    await pool.query(`
      INSERT INTO horarios (fecha, hora_id, hora12, disponible, reservada, academy, price_per_hour)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (fecha, hora_id) DO UPDATE
        SET hora12 = EXCLUDED.hora12,
            -- No sobrescribimos un horario que ya esté reservado: preservamos disponible/reservada si ya hay reservada = true
            disponible = CASE WHEN horarios.reservada THEN horarios.disponible ELSE EXCLUDED.disponible END,
            reservada = CASE WHEN horarios.reservada THEN horarios.reservada ELSE EXCLUDED.reservada END,
            academy = EXCLUDED.academy,
            price_per_hour = EXCLUDED.price_per_hour
    `, [fecha, time.id, time.hora12, disponible, reservada, academy, time.price_per_hour]);
  }
}

// Obtener horarios de una fecha
export async function getHorarios (fecha) {
  const result = await pool.query(
    `SELECT * FROM horarios WHERE fecha = $1 ORDER BY hora_id`,
    [fecha]
  );
  return result.rows;
}

// Reservar un horario después del pago
export async function reservarHorario (fecha, horaId, reservaData) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Verificar si el horario está disponible primero
    const checkResult = await client.query(`
      SELECT * FROM horarios
      WHERE fecha = $1 AND hora_id = $2
    `, [fecha, horaId]);

    if (checkResult.rows.length === 0) {
      throw new Error('Horario no encontrado');
    }

    if (!checkResult.rows[0].disponible) {
      throw new Error(`Horario ${fecha} ${reservaData.hora12} no disponible`);
    }

    // 2. Actualizar horario a no disponible
    await client.query(`
      UPDATE horarios 
      SET disponible = false, reservada = true 
      WHERE fecha = $1 AND hora_id = $2
    `, [fecha, horaId]);

    // 3. Crear reserva
    await client.query(`
      INSERT INTO reservas (codigo_reserva, cliente_email, cliente_nombre, fecha, hora_id, hora12, monto_pagado, pago_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      reservaData.codigo,
      reservaData.email,
      reservaData.nombre,
      fecha,
      horaId,
      reservaData.hora12,
      reservaData.monto,
      reservaData.pagoId
    ]);

    await client.query('COMMIT');
    return { success: true };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Obtener todas las reservas
export async function getReservas () {
  const result = await pool.query(`
    SELECT * FROM reservas ORDER BY created_at DESC
  `);
  return result.rows;
}

// Obtener reservas por código
export async function getReservasByCodigo (codigo) {
  const result = await pool.query(`
    SELECT * FROM reservas WHERE codigo_reserva = $1 ORDER BY fecha, hora_id
  `, [codigo]);
  return result.rows;
}