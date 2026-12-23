import mongoose from 'mongoose';
import { Course, Enrollment, Payment } from '../models.js';
import { validatePayment } from './sslcommerz.js';

const isSettled = (payment) => ['paid', 'refund_due'].includes(payment.status);

// Returns 'paid', 'refund_due' or 'invalid'.
export async function confirmPayment(tranId, valId) {
  // These values come from outside: accept plain strings only, never objects like {$ne: null}.
  if (typeof tranId !== 'string' || typeof valId !== 'string') return 'invalid';
  const payment = await Payment.findOne({ tranId });
  if (!payment) return 'invalid';
  if (isSettled(payment)) return payment.status;

  const data = await validatePayment(valId);
  const genuine =
    ['VALID', 'VALIDATED'].includes(data.status) &&
    data.tran_id === tranId &&
    data.currency_type === 'BDT' &&
    Number(data.currency_amount) === payment.amount;
  if (!genuine) return 'invalid';

  // The success redirect and the IPN can arrive at the same moment. A transaction
  // makes all the writes happen together, and only once.
  let result;
  await mongoose.connection.transaction(async (session) => {
    const fresh = await Payment.findById(payment._id).session(session);
    if (isSettled(fresh)) {
      result = fresh.status;
      return;
    }

    const enrollment = await Enrollment.findOne({
      _id: fresh.enrollment,
      status: 'Pending',
    }).session(session);

    // Take a seat only if one is free. Checking and adding happen in one operation.
    const course =
      enrollment &&
      (await Course.findOneAndUpdate(
        { _id: enrollment.course, $expr: { $lt: ['$seatsTaken', '$seats'] } },
        { $inc: { seatsTaken: 1 } },
        { session, new: true }
      ));

    if (enrollment) {
      enrollment.status = course ? 'Paid' : 'Cancelled';
      await enrollment.save({ session });
    }
    fresh.status = course ? 'paid' : 'refund_due';
    fresh.valId = valId;
    fresh.paidAt = new Date();
    await fresh.save({ session });
    result = fresh.status;
  });
  return result;
}
