// reservas/processor.js  
export async function procesarReservas (horarios, email, nombre, monto, pagoId) {
  const codigoReserva = 'RES-' + Date.now().toString(36).toUpperCase();
  const reservasCreadas = [];
  const erroresReserva = [];

  for (const horario of horarios) {
    try {
      const reservaData = {
        codigo: codigoReserva,
        email: email,
        nombre: nombre,
        hora12: horario.hora12,
        monto: monto / horarios.length,
        pagoId: pagoId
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

  return { codigoReserva, reservasCreadas, erroresReserva };
}

export function construirRespuesta (pago, reservaResult, email, nombre) {
  const { codigoReserva, reservasCreadas, erroresReserva } = reservaResult;

  const baseResponse = {
    pago: {
      id: pago.id,
      status: pago.status,
      approved: pago.status === 'approved',
      monto: pago.transaction_amount
    }
  };

  if (erroresReserva.length > 0) {
    return {
      success: true,
      parcial: true,
      ...baseResponse,
      reserva: {
        codigo: codigoReserva,
        horarios: reservasCreadas,
        errores: erroresReserva
      },
      message: `Se reservaron ${reservasCreadas.length} de ${reservasCreadas.length + erroresReserva.length} horarios`
    };
  }

  return {
    success: true,
    ...baseResponse,
    reserva: {
      codigo: codigoReserva,
      horarios: reservasCreadas,
      email: email,
      nombre: nombre
    }
  };
}