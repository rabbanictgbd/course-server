import { Router } from 'express';
import { z } from 'zod';
import { ROLES, User } from '../models.js';
import { verifyToken, verifyAdmin } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';

const router = Router();
router.use(verifyToken, verifyAdmin); // every route below is admin only

router.get('/', async (req, res) => {
  const users = await User.find().select('name email role isBlocked createdAt').sort('-createdAt');
  res.json({ users });
});

const updateSchema = z.object({
  role: z.enum(ROLES).optional(),
  isBlocked: z.boolean().optional(),
});

router.patch('/:id', async (req, res) => {
  if (req.params.id === req.user.id) {
    throw new HttpError(400, 'You cannot change your own role or block yourself');
  }
  const changes = updateSchema.parse(req.body);
  const user = await User.findByIdAndUpdate(req.params.id, changes, { new: true });
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ message: 'User updated' });
});

export default router;
