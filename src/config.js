import 'dotenv/config';
import dns from 'node:dns';

// Local only: some Windows/ISP DNS servers refuse the SRV lookup that Atlas needs.
if (process.env.NODE_ENV !== 'production') dns.setServers(['8.8.8.8', '1.1.1.1']);

const required = [
  'MONGODB_URI',
  'JWT_SECRET',
  'CLIENT_URL',
  'SERVER_URL',
  'SSL_STORE_ID',
  'SSL_STORE_PASSWORD',
];

// Fail at startup, not in the middle of a user's payment.
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing environment variable: ${name}`);
}

export const config = {
  port: process.env.PORT || 5000,
  isProduction: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  clientUrl: process.env.CLIENT_URL,
  serverUrl: process.env.SERVER_URL,
  sslStoreId: process.env.SSL_STORE_ID,
  sslStorePassword: process.env.SSL_STORE_PASSWORD,
};
