import { Router } from 'express';
import { z } from 'zod';
import { CATEGORIES, Course, Enrollment, Review } from '../models.js';
import { verifyToken, verifyInstructor, verifyStudent, requireRole } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';

const router = Router();

const courseSchema = z.object({
  title: z.string().trim().min(5).max(100),
  description: z.string().trim().min(20).max(2000),
  category: z.enum(CATEGORIES),
  price: z.coerce.number().int().min(10).max(100000), // the gateway's minimum is 10 BDT
  seats: z.coerce.number().int().min(1).max(1000),
});

const listSchema = z.object({
  search: z.string().trim().max(50).default(''),
  category: z.enum(['', ...CATEGORIES]).default(''),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(6),
});

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 }, // _id breaks ties so pages never overlap
  price_desc: { price: -1, _id: -1 },
};

// Stops characters such as ( or * from being treated as regex commands.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Public listing: search, filter, sort and pagination all happen in the database.
router.get('/', async (req, res) => {
  const { search, category, sort, page, limit } = listSchema.parse(req.query);
  const filter = {};
  if (search) filter.title = { $regex: escapeRegex(search), $options: 'i' };
  if (category) filter.category = category;

  const [courses, total] = await Promise.all([
    Course.find(filter)
      .sort(SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('instructor', 'name'),
    Course.countDocuments(filter),
  ]);
  res.json({ courses, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

// Must come before '/:id', otherwise "mine" would be read as an id.
router.get('/mine', verifyToken, requireRole('instructor', 'admin'), async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { instructor: req.user._id };
  const courses = await Course.find(filter).sort('-createdAt').populate('instructor', 'name');
  res.json({ courses });
});

router.get('/:id', async (req, res) => {
  const course = await Course.findById(req.params.id).populate('instructor', 'name');
  if (!course) throw new HttpError(404, 'Course not found');
  res.json({ course });
});

router.post('/', verifyToken, verifyInstructor, async (req, res) => {
  const data = courseSchema.parse(req.body);
  const course = await Course.create({ ...data, instructor: req.user._id });
  res.status(201).json({ course });
});

router.patch('/:id', verifyToken, verifyInstructor, async (req, res) => {
  const data = courseSchema.parse(req.body);
  // Ownership check: the filter only matches the instructor's own course.
  const course = await Course.findOne({ _id: req.params.id, instructor: req.user._id });
  if (!course) throw new HttpError(404, 'Course not found');
  if (data.seats < course.seatsTaken) {
    throw new HttpError(400, `${course.seatsTaken} seats are already taken`);
  }
  course.set(data);
  await course.save();
  res.json({ course });
});

router.delete('/:id', verifyToken, requireRole('instructor', 'admin'), async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role !== 'admin') filter.instructor = req.user._id;
  const course = await Course.findOne(filter);
  if (!course) throw new HttpError(404, 'Course not found');

  const hasStudents = await Enrollment.exists({
    course: course._id,
    status: { $in: ['Paid', 'Approved', 'Completed'] },
  });
  if (hasStudents) throw new HttpError(409, 'A course with paid students cannot be deleted');

  await Enrollment.updateMany({ course: course._id, status: 'Pending' }, { status: 'Cancelled' });
  await Review.deleteMany({ course: course._id });
  await course.deleteOne();
  res.json({ message: 'Course deleted' });
});

router.get('/:id/reviews', async (req, res) => {
  const reviews = await Review.find({ course: req.params.id })
    .sort('-createdAt')
    .populate('student', 'name');
  res.json({ reviews });
});

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(500),
});

router.post('/:id/reviews', verifyToken, verifyStudent, async (req, res) => {
  const data = reviewSchema.parse(req.body);
  const enrolled = await Enrollment.exists({
    course: req.params.id,
    student: req.user._id,
    status: { $in: ['Approved', 'Completed'] },
  });
  if (!enrolled) throw new HttpError(403, 'Only approved students can review this course');
  const review = await Review.create({ ...data, course: req.params.id, student: req.user._id });
  res.status(201).json({ review });
});

export default router;
