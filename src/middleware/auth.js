import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models.js';
import { HttpError } from './error.js';

// Authentication: "Who are you?"
export async function verifyToken(req, res, next) {
  const token = req.cookies.token;
  if (!token) throw new HttpError(401, 'Please log in');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again');
  }

  // Read the user from the database so a block or role change applies immediately.
  const user = await User.findById(payload.sub);
  if (!user) throw new HttpError(401, 'Account not found');
  if (user.isBlocked) throw new HttpError(403, 'Your account is blocked');

  req.user = user;
  next();
}

// Authorization: "Are you allowed to do this?" Always use after verifyToken.
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, 'You do not have permission to do this');
    }
    next();
  };

export const verifyAdmin = requireRole('admin');
export const verifyInstructor = requireRole('instructor');
export const verifyStudent = requireRole('student');
