import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Course, Enrollment, Payment } from '../models.js';
import { verifyToken, verifyStudent, requireRole } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { createSession } from '../services/sslcommerz.js';

const router = Router();
router.use(verifyToken);

// Each role sees a different set of enrollments.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.user.role === 'student') filter.student = req.user._id;
  if (req.user.role === 'instructor') {
    filter.course = { $in: await Course.find({ instructor: req.user._id }).distinct('_id') };
  }
  const enrollments = await Enrollment.find(filter)
    .sort('-updatedAt')
    .populate('student', 'name email');
  res.json({ enrollments });
});

router.post('/', verifyStudent, async (req, res) => {
  const { courseId } = z.object({ courseId: z.string() }).parse(req.body);
  const course = await Course.findById(courseId);
  if (!course) throw new HttpError(404, 'Course not found');
  if (course.seatsTaken >= course.seats) throw new HttpError(409, 'This course is full');

  let enrollment = await Enrollment.findOne({ student: req.user._id, course: course._id });
  if (enrollment && enrollment.status !== 'Cancelled') {
    throw new HttpError(409, 'You already have an enrollment for this course');
  }
  enrollment ??= new Enrollment({ student: req.user._id, course: course._id });
  enrollment.set({ courseTitle: course.title, price: course.price, status: 'Pending' });
  await enrollment.save();
  res.status(201).json({ enrollment });
});

router.post('/:id/pay', verifyStudent, async (req, res) => {
  const enrollment = await Enrollment.findOne({
    _id: req.params.id,
    student: req.user._id,
    status: 'Pending',
  });
  if (!enrollment) throw new HttpError(404, 'No pending enrollment found');
  const course = await Course.findById(enrollment.course);
  if (!course || course.seatsTaken >= course.seats) {
    throw new HttpError(409, 'This course is no longer available');
  }

  // The amount comes from our database, never from the browser.
  const payment = await Payment.create({
    enrollment: enrollment._id,
    student: req.user._id,
    courseTitle: enrollment.courseTitle,
    tranId: randomUUID().replaceAll('-', '').slice(0, 30),
    amount: enrollment.price,
  });
  const url = await createSession({
    tranId: payment.tranId,
    amount: payment.amount,
    user: req.user,
    courseTitle: enrollment.courseTitle,
  });
  res.json({ url });
});

// Who may move an enrollment from which status to which.
const TRANSITIONS = {
  student: { Pending: ['Cancelled'] },
  instructor: { Paid: ['Approved', 'Cancelled'], Approved: ['Completed'] },
};

router.patch('/:id/status', requireRole('student', 'instructor'), async (req, res) => {
  const { status } = z
    .object({ status: z.enum(['Approved', 'Completed', 'Cancelled']) })
    .parse(req.body);

  const enrollment = await Enrollment.findById(req.params.id);
  if (!enrollment) throw new HttpError(404, 'Enrollment not found');

  const isOwner =
    req.user.role === 'student'
      ? enrollment.student.equals(req.user._id)
      : await Course.exists({ _id: enrollment.course, instructor: req.user._id });
  if (!isOwner) throw new HttpError(404, 'Enrollment not found');

  const from = enrollment.status;
  if (!TRANSITIONS[req.user.role][from]?.includes(status)) {
    throw new HttpError(409, `You cannot change ${from} to ${status}`);
  }

  await mongoose.connection.transaction(async (session) => {
    // Matching on the old status stops two simultaneous requests both succeeding.
    const updated = await Enrollment.findOneAndUpdate(
      { _id: enrollment._id, status: from },
      { status },
      { session, new: true }
    );
    if (!updated) throw new HttpError(409, 'The status has already changed');

    // Rejecting a paid student frees the seat and marks the money for refund.
    if (from === 'Paid' && status === 'Cancelled') {
      await Course.updateOne({ _id: updated.course }, { $inc: { seatsTaken: -1 } }, { session });
      await Payment.updateOne(
        { enrollment: updated._id, status: 'paid' },
        { status: 'refund_due' },
        { session }
      );
    }
  });
  res.json({ message: `Enrollment ${status.toLowerCase()}` });
});

export default router;
