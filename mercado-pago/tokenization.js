import { Customer, CustomerCard, CardToken } from 'mercadopago';
import fetch from 'node-fetch';

// mercadopago/tokenization.js  
export async function crearCustomer (client, email) {
  const customer = new Customer(client);
  return await customer.create({ body: { email } });
}

export async function crearTokenInicial (accessToken, cardData) {
  const response = await fetch('https://api.mercadopago.com/v1/card_tokens', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      card_number: cardData.card_number,
      expiration_year: cardData.expiration_year,
      expiration_month: cardData.expiration_month,
      security_code: cardData.security_code,
      cardholder: cardData.cardholder
    })
  });

  if (!response.ok) {
    throw new Error(`Error creando token inicial: ${response.statusText}`);
  }

  return await response.json();
}

export async function asociarTarjetaCustomer (client, customerId, tokenId) {
  const customerCard = new CustomerCard(client);
  return await customerCard.create({
    customerId,
    body: { token: tokenId }
  });
}

export async function crearTokenFinal (client, cardId, securityCode) {
  const cardToken = new CardToken(client);
  return await cardToken.create({
    body: {
      card_id: cardId,
      security_code: securityCode
    }
  });
}

export async function procesarTokenizacion (client, email, cardData) {
  try {
    // 1. Crear customer  
    const newCustomer = await crearCustomer(client, email);
    console.log('✅ Customer creado:', newCustomer.id);

    // 2. Crear token inicial  
    const tokenData = await crearTokenInicial(client.accessToken, cardData);
    console.log('✅ Token inicial creado:', tokenData.id);

    // 3. Asociar tarjeta al customer  
    const card = await asociarTarjetaCustomer(client, newCustomer.id, tokenData.id);
    console.log('✅ Tarjeta asociada:', card.id);

    // 4. Crear token final  
    const finalToken = await crearTokenFinal(client, card.id, cardData.security_code);
    console.log('✅ Token final creado:', finalToken.id);

    return {
      customerId: newCustomer.id,
      cardId: card.id,
      token: finalToken.id
    };
  } catch (error) {
    console.error('❌ Error en tokenización:', error);
    throw new Error(`Tokenización fallida: ${error.message}`);
  }
}