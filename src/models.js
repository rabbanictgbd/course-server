import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });

export const ROLES = ['student', 'instructor', 'admin'];
export const CATEGORIES = ['Web Development', 'Programming', 'Design', 'Data', 'Language'];
export const ENROLLMENT_STATUSES = ['Pending', 'Paid', 'Approved', 'Completed', 'Cancelled'];

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: String, // empty for Google-only accounts
    googleId: String,
    role: { type: String, enum: ROLES, default: 'student' },
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const courseSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    price: { type: Number, required: true },
    seats: { type: Number, required: true },
    seatsTaken: { type: Number, default: 0 },
    instructor: ref('User'),
  },
  { timestamps: true }
);

const enrollmentSchema = new Schema(
  {
    student: ref('User'),
    course: ref('Course'),
    courseTitle: { type: String, required: true }, // history survives if a course is deleted
    price: { type: Number, required: true },
    status: { type: String, enum: ENROLLMENT_STATUSES, default: 'Pending' },
  },
  { timestamps: true }
);
// Business rule: a student can have only one enrollment per course.
enrollmentSchema.index({ student: 1, course: 1 }, { unique: true });

// One document per payment attempt, so a retry never overwrites an older attempt.
const paymentSchema = new Schema(
  {
    enrollment: ref('Enrollment'),
    student: ref('User'),
    courseTitle: { type: String, required: true },
    tranId: { type: String, required: true, unique: true },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['initiated', 'paid', 'failed', 'cancelled', 'refund_due'],
      default: 'initiated',
    },
    valId: String,
    paidAt: Date,
  },
  { timestamps: true }
);

const reviewSchema = new Schema(
  {
    course: ref('Course'),
    student: ref('User'),
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
  },
  { timestamps: true }
);
reviewSchema.index({ course: 1, student: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Course = model('Course', courseSchema);
export const Enrollment = model('Enrollment', enrollmentSchema);
export const Payment = model('Payment', paymentSchema);
export const Review = model('Review', reviewSchema);
