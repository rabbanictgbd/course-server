import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { config } from './config.js';
import { errorHandler } from './middleware/error.js';
import auth from './routes/auth.js';
import users from './routes/users.js';
import courses from './routes/courses.js';
import reviews from './routes/reviews.js';
import enrollments from './routes/enrollments.js';
import payments from './routes/payments.js';
import dashboard from './routes/dashboard.js';

const app = express();
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false })); // SSLCommerz posts form data
app.use(cookieParser());

// No CORS setup: the browser calls the Next.js site, which forwards /api here.
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Reuse one database connection; on Vercel, connect when a request arrives.
let connection;
app.use(async (req, res, next) => {
  connection ??= mongoose.connect(config.mongoUri).catch((err) => {
    connection = undefined; // try again on the next request
    throw err;
  });
  await connection;
  next();
});

app.use('/api/auth', auth);
app.use('/api/users', users);
app.use('/api/courses', courses);
app.use('/api/reviews', reviews);
app.use('/api/enrollments', enrollments);
app.use('/api/payments', payments);
app.use('/api/dashboard', dashboard);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(errorHandler);

// Vercel runs the exported app itself; locally we start the server.
if (!process.env.VERCEL) {
  app.listen(config.port, () => console.log(`API running on port ${config.port}`));
}

export default app;