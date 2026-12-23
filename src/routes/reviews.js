import { Router } from 'express';
import { Review } from '../models.js';
import { verifyToken, verifyStudent } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { reviewSchema } from './courses.js';

const router = Router();
router.use(verifyToken, verifyStudent);

// Filtering by both _id and student means you can only touch your own review.
router.patch('/:id', async (req, res) => {
  const data = reviewSchema.parse(req.body);
  const review = await Review.findOneAndUpdate(
    { _id: req.params.id, student: req.user._id },
    data,
    { new: true }
  );
  if (!review) throw new HttpError(404, 'Review not found');
  res.json({ review });
});

router.delete('/:id', async (req, res) => {
  const review = await Review.findOneAndDelete({ _id: req.params.id, student: req.user._id });
  if (!review) throw new HttpError(404, 'Review not found');
  res.json({ message: 'Review deleted' });
});

export default router;
