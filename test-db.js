require('dotenv').config();
const { Pool } = require('pg');

console.log('🔍 Verificando variables de entorno:');
console.log('DB_USER:', process.env.DB_USER);
console.log('DB_HOST:', process.env.DB_HOST);
console.log('DB_NAME:', process.env.DB_NAME);
console.log('DB_PASSWORD:', process.env.DB_PASSWORD ? '***existe***' : '❌ NO EXISTE');
console.log('DB_PORT:', process.env.DB_PORT);
console.log('DATABASE_URL:', process.env.DATABASE_URL ? 'existe' : 'no existe');
console.log('\n---\n');

async function testConnection () {
  // Prueba 1: Con configuración separada
  console.log('📝 Prueba 1: Configuración separada');
  const pool1 = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'reservas_cancha',
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
  });

  try {
    const result = await pool1.query('SELECT NOW()');
    console.log('✅ Conexión exitosa!');
    console.log('Hora del servidor:', result.rows[0].now);
    await pool1.end();
  } catch (error) {
    console.error('❌ Error en Prueba 1:', error.message);
  }

  console.log('\n---\n');

  // Prueba 2: Conexión sin contraseña (para testing)
  console.log('📝 Prueba 2: ¿PostgreSQL requiere contraseña?');
  const pool2 = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'postgres',
    password: '',
    port: 5432,
  });

  try {
    const result = await pool2.query('SELECT NOW()');
    console.log('✅ PostgreSQL NO requiere contraseña (método trust)');
    await pool2.end();
  } catch (error) {
    console.log('ℹ️ PostgreSQL SÍ requiere contraseña (esto es normal)');
  }

  console.log('\n---\n');

  // Prueba 3: Verificar tipo de la contraseña
  console.log('📝 Prueba 3: Tipo de contraseña');
  console.log('Tipo:', typeof process.env.DB_PASSWORD);
  console.log('Longitud:', process.env.DB_PASSWORD ? process.env.DB_PASSWORD.length : 0);
  console.log('Es string:', typeof process.env.DB_PASSWORD === 'string');

  if (process.env.DB_PASSWORD) {
    console.log('Primer carácter:', process.env.DB_PASSWORD.charCodeAt(0));
    console.log('Último carácter:', process.env.DB_PASSWORD.charCodeAt(process.env.DB_PASSWORD.length - 1));
  }

  process.exit();
}

testConnection();