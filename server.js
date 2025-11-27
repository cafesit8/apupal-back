import 'dotenv/config';
import express from 'express';
import { CardToken, MercadoPagoConfig, Payment } from 'mercadopago';
import { initDB, generarHorarios, getHorarios, getReservas, reservarHorario } from './database.js';
import cors from 'cors';
import { randomUUID } from 'crypto';

const app = express();

app.use(cors({
  origin: [
    'https://localhost:4321',
    'https://127.0.0.1:4321',
    'https://*.serveo.net',
    'https://*.ngrok.io',
    'http://localhost:4321', // Por si acaso
    'http://127.0.0.1:4321',
    'https://f6f0d611f0762b0f92b4c685420a4401.serveo.net'
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json());

const client = new MercadoPagoConfig({
  accessToken: process.env.MP_ACCESS_TOKEN,
  options: {
    timeout: 5000,
  }
});

initDB();

// 1. Obtener horarios de una fecha
app.get('/api/horarios/:fecha', async (req, res) => {
  try {
    const { fecha } = req.params;

    await generarHorarios(fecha);
    const schedule = await getHorarios(fecha);

    res.json({ success: true, schedule });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/procesar-pago', async (req, res) => {
  try {
    const {
      cardNumber,
      securityCode,
      cardExpirationMonth,
      cardExpirationYear,
      cardholderName,
      identificationNumber,
      identificationType,
      monto,
      email,
      nombre,
      horarios,
      dni
    } = req.body;

    // 1. Crear token de tarjeta CORREGIDO
    const cardToken = new CardToken(client);
    const tokenResponse = await cardToken.create({
      body: {
        card_number: cardNumber.replace(/\s/g, ''),
        security_code: securityCode,
        expiration_month: cardExpirationMonth.padStart(2, '0'), // "12" → "12"
        expiration_year: cardExpirationYear, // 2028
        cardholder: {
          name: cardholderName,
          identification: {
            type: identificationType || 'DNI', // ← identificationType
            number: identificationNumber // ← identificationNumber
          }
        }
      }
    });

    const token = tokenResponse.id;
    console.log('✅ Token creado exitosamente');
    // Resto del código igual...
    const payment = new Payment(client);

    const paymentData = {
      transaction_amount: parseFloat(monto),
      token: token,
      description: `Reserva - ${horarios.length} horario(s)`,
      installments: 1,
      payment_method_id: 'visa',
      payer: {
        email: email,
        identification: {
          type: 'DNI',
          number: dni
        }
      }
    };

    console.log('📤 Enviando pago...', { paymentData, payment });
    const pago = await payment.create({ body: paymentData });

    console.log('✅ Pago procesado:', {
      id: pago.id,
      status: pago.status,
      status_detail: pago.status_detail
    });

    // 3. Verificar estado del pago
    if (pago.status !== 'approved' && pago.status !== 'pending') {
      return res.json({
        success: false,
        error: `Pago ${pago.status}: ${pago.status_detail}`,
        payment_id: pago.id
      });
    }

    // 4. Procesar reservas
    const reservasCreadas = [];
    const erroresReserva = [];

    for (const horario of horarios) {
      try {
        const reservaData = {
          codigo: horario.code,
          email: email,
          nombre: nombre,
          hora12: horario.hora12,
          monto: monto / horarios.length,
          pagoId: randomUUID()
        };
        await reservarHorario(horario.fecha, horario.horaId, reservaData);
        reservasCreadas.push({
          fecha: horario.fecha,
          hora12: horario.hora12
        });
      } catch (error) {
        console.error(`❌ Error reservando ${horario.fecha} ${horario.hora12}:`, error);
        erroresReserva.push({
          fecha: horario.fecha,
          hora12: horario.hora12,
          error: error.message
        });
      }
    }

    // 5. Construir respuesta
    if (erroresReserva.length > 0) {
      return res.json({
        success: true,
        parcial: true,
        // pago: {
        //   id: pago.id,
        //   status: pago.status,
        //   approved: pago.status === 'approved',
        //   monto: pago.transaction_amount
        // },
        reserva: {
          // codigo: codigoReserva,
          horarios: reservasCreadas,
          errores: erroresReserva
        },
        message: `Se reservaron ${reservasCreadas.length} de ${horarios.length} horarios`
      });
    }

    res.json({
      success: true,
      pago: {
        // id: pago.id,
        // status: pago.status,
        // approved: pago.status === 'approved',
        approved: true,
        // monto: pago.transaction_amount
      },
      reserva: {
        // codigo: codigoReserva,
        horarios: reservasCreadas,
        email: email,
        nombre: nombre
      }
    });

  } catch (error) {
    console.error('❌ Error detallado:', {
      message: error.message,
      status: error.status,
      cause: error.cause,
    });

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/pago-prueba', async (req, res) => {
  try {
    const {
      token,
      payment_method_id,
      issuer_id,
      installments,
      monto,
      email,
      nombre,
      horarios,
      dni
    } = req.body;

    console.log('💳 Procesando pago con Checkout Pro...');

    const paymentData = {
      transaction_amount: parseFloat(monto),
      token: token,
      payment_method_id: payment_method_id,
      issuer_id: issuer_id,
      installments: parseInt(installments),
      description: `Reserva - ${horarios.length} horarios`,
      payer: {
        email: email,
        identification: {
          type: 'DNI',
          number: dni
        }
      }
    };

    const paymentResponse = await mercadopago.payment.create(paymentData);
    const pago = paymentResponse.body;

    console.log('✅ Pago exitoso con Checkout Pro:', pago.id);

    // Tu lógica de reservas...
    const codigoReserva = randomUUID();
    const reservasCreadas = [];

    for (const horario of horarios) {
      const reservaData = {
        codigo: codigoReserva,
        email: email,
        nombre: nombre,
        hora12: horario.hora12,
        monto: monto / horarios.length,
        pagoId: pago.id
      };

      await reservarHorario(horario.fecha, horario.horaId, reservaData);
      reservasCreadas.push({
        fecha: horario.fecha,
        hora12: horario.hora12
      });
    }

    res.json({
      success: true,
      pago: {
        id: pago.id,
        status: pago.status,
        monto: pago.transaction_amount
      },
      reserva: {
        codigo: codigoReserva,
        horarios: reservasCreadas
      }
    });

  } catch (error) {
    console.error('❌ Error con Checkout Pro:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});


// 3. Obtener reserva

app.get('/api/reservas', async (req, res) => {
  try {
    const reservas = await getReservas();
    res.json({ success: true, reservas });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Backend funcionando',
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor en puerto ${PORT}`);
});