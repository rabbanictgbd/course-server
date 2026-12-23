import { config } from '../config.js';

const BASE = 'https://sandbox.sslcommerz.com';

// Step 1: ask SSLCommerz for a payment page and get its URL.
export async function createSession({ tranId, amount, user, courseTitle }) {
  const callback = `${config.serverUrl}/api/payments`;
  const body = new URLSearchParams({
    store_id: config.sslStoreId,
    store_passwd: config.sslStorePassword,
    total_amount: String(amount),
    currency: 'BDT',
    tran_id: tranId,
    success_url: `${callback}/success`,
    fail_url: `${callback}/fail`,
    cancel_url: `${callback}/cancel`,
    ipn_url: `${callback}/ipn`,
    product_name: courseTitle,
    product_category: 'Education',
    product_profile: 'non-physical-goods',
    shipping_method: 'NO',
    num_of_item: '1',
    cus_name: user.name,
    cus_email: user.email,
    // The gateway requires these fields; a course has no delivery address.
    cus_add1: 'Dhaka',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    cus_phone: '01700000000',
  });

  const res = await fetch(`${BASE}/gwprocess/v4/api.php`, { method: 'POST', body });
  const data = await res.json();
  if (data.status !== 'SUCCESS') throw new Error(`SSLCommerz: ${data.failedreason}`);
  return data.GatewayPageURL;
}

// Step 2: never trust the browser. Ask SSLCommerz directly whether the money arrived.
export async function validatePayment(valId) {
  const query = new URLSearchParams({
    val_id: valId,
    store_id: config.sslStoreId,
    store_passwd: config.sslStorePassword,
    format: 'json',
  });
  const res = await fetch(`${BASE}/validator/api/validationserverAPI.php?${query}`);
  return res.json();
}
