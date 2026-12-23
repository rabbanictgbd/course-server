import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { config } from '../config.js';
import { User } from '../models.js';
import { verifyToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';

const router = Router();
const googleClient = new OAuth2Client(config.googleClientId);

const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it (protects against XSS theft)
  secure: config.isProduction, // HTTPS only in production
  sameSite: 'lax', // not sent with cross-site POSTs (protects against CSRF)
};

export const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });

function sendSession(res, user, status = 200) {
  if (user.isBlocked) throw new HttpError(403, 'Your account is blocked');
  const token = jwt.sign({ sub: user._id.toString() }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie('token', token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.status(status).json({ user: publicUser(user) });
}

const email = z.string().trim().toLowerCase().email();
const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email,
  password: z.string().min(8).max(72), // bcrypt ignores anything after 72 bytes
  role: z.enum(['student', 'instructor']).default('student'), // nobody can register as admin
});
const loginSchema = z.object({ email, password: z.string().min(1) });

router.post('/register', async (req, res) => {
  const { password, ...data } = registerSchema.parse(req.body);
  if (await User.exists({ email: data.email })) throw new HttpError(409, 'Email already registered');
  const user = await User.create({ ...data, passwordHash: await bcrypt.hash(password, 10) });
  sendSession(res, user, 201);
});

router.post('/login', async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email });
  const ok = user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  // Same message for both cases, so nobody can discover which emails exist.
  if (!ok) throw new HttpError(401, 'Wrong email or password');
  sendSession(res, user);
});

router.post('/google', async (req, res) => {
  const { credential } = z.object({ credential: z.string() }).parse(req.body);
  let profile;
  try {
    // Checks Google's signature and that the token was issued for OUR app.
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: config.googleClientId,
    });
    profile = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Google login failed');
  }
  if (!profile.email_verified) throw new HttpError(401, 'Google email is not verified');

  let user = await User.findOne({ email: profile.email.toLowerCase() });
  if (!user) {
    user = await User.create({ name: profile.name, email: profile.email, googleId: profile.sub });
  } else if (!user.googleId) {
    // We never verified the email at registration, so someone else may have set
    // that password. Google proves ownership, so remove the old password.
    user.googleId = profile.sub;
    user.passwordHash = undefined;
    await user.save();
  }
  sendSession(res, user);
});

router.post('/logout', (req, res) => {
  res.clearCookie('token', cookieOptions).json({ message: 'Logged out' });
});

router.get('/me', verifyToken, (req, res) => res.json({ user: publicUser(req.user) }));

export default router;
