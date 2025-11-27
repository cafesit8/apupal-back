import { Payment } from 'mercadopago';

export function construirPaymentData (token, monto, descripcion, email, dni, nombre, horarios) {
  return {
    body: {
      transaction_amount: parseFloat(monto),
      token: token,
      description: descripcion,
      installments: 1,
      payment_method_id: 'visa',
      payer: {
        email: email,
        identification: {
          type: 'DNI',
          number: dni
        },
        first_name: nombre.split(' ')[0] || nombre,
        last_name: nombre.split(' ').slice(1).join(' ') || 'Usuario'
      },
      metadata: {
        horarios_count: horarios.length,
        email: email,
        test: true
      }
    }
  };
}

export async function procesarPago (client, paymentData) {
  const payment = new Payment(client);
  console.log('💳 Procesando pago...');

  const pago = await payment.create(paymentData);

  console.log('✅ Pago creado:', {
    id: pago.id,
    status: pago.status,
    status_detail: pago.status_detail
  });

  return pago;
}