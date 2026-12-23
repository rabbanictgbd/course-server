import { Router } from 'express';
import { Course, ENROLLMENT_STATUSES, Enrollment, Payment, User } from '../models.js';
import { verifyToken } from '../middleware/auth.js';

const router = Router();

async function countByStatus(match) {
  const rows = await Enrollment.aggregate([
    { $match: match },
    { $group: { _id: '$status', total: { $sum: 1 } } },
  ]);
  return ENROLLMENT_STATUSES.map((status) => ({
    label: status,
    value: rows.find((row) => row._id === status)?.total ?? 0,
  }));
}

async function sumPaid(match) {
  const [row] = await Payment.aggregate([
    { $match: { ...match, status: 'paid' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return row?.total ?? 0;
}

const card = (label, value) => ({ label, value });

// One builder per role. Each returns the same shape, so the client has one dashboard page.
const builders = {
  async admin() {
    const [users, courses, revenue, chart] = await Promise.all([
      User.countDocuments(),
      Course.countDocuments(),
      sumPaid({}),
      countByStatus({}),
    ]);
    return { cards: [card('Users', users), card('Courses', courses), card('Revenue (BDT)', revenue)], chart };
  },

  async instructor(user) {
    const courseIds = await Course.find({ instructor: user._id }).distinct('_id');
    const enrollmentIds = await Enrollment.find({ course: { $in: courseIds } }).distinct('_id');
    const [chart, earnings] = await Promise.all([
      countByStatus({ course: { $in: courseIds } }),
      sumPaid({ enrollment: { $in: enrollmentIds } }),
    ]);
    const waiting = chart.find((row) => row.label === 'Paid').value;
    return {
      cards: [card('My courses', courseIds.length), card('Waiting for approval', waiting), card('Earnings (BDT)', earnings)],
      chart,
    };
  },

  async student(user) {
    const [chart, spent] = await Promise.all([
      countByStatus({ student: user._id }),
      sumPaid({ student: user._id }),
    ]);
    const total = chart.reduce((sum, row) => sum + row.value, 0);
    return { cards: [card('My enrollments', total), card('Total spent (BDT)', spent)], chart };
  },
};

router.get('/', verifyToken, async (req, res) => {
  res.json(await builders[req.user.role](req.user));
});

export default router;
