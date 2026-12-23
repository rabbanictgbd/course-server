import { Router } from 'express';
import { config } from '../config.js';
import { Payment } from '../models.js';
import { verifyToken, requireRole } from '../middleware/auth.js';
import { confirmPayment } from '../services/confirmPayment.js';

const router = Router();

router.get('/', verifyToken, requireRole('student', 'admin'), async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { student: req.user._id };
  const payments = await Payment.find(filter).sort('-createdAt').populate('student', 'name email');
  res.json({ payments });
});

// The four routes below are called by SSLCommerz, so they carry no JWT.
// They are safe because confirmPayment() checks every payment with SSLCommerz.
const backToClient = (res, result) => res.redirect(303, `${config.clientUrl}/payment/${result}`);

router.post('/success', async (req, res) => {
  const result = await confirmPayment(req.body?.tran_id, req.body?.val_id);
  backToClient(res, result);
});

// Server-to-server notice: confirms the payment even if the user closed the browser.
router.post('/ipn', async (req, res) => {
  await confirmPayment(req.body?.tran_id, req.body?.val_id);
  res.sendStatus(200);
});

async function markUnpaid(tranId, status) {
  // Only an unfinished attempt can change, so a paid record is never overwritten.
  if (typeof tranId === 'string') {
    await Payment.updateOne({ tranId, status: 'initiated' }, { status });
  }
}

router.post('/fail', async (req, res) => {
  await markUnpaid(req.body?.tran_id, 'failed');
  backToClient(res, 'failed');
});

router.post('/cancel', async (req, res) => {
  await markUnpaid(req.body?.tran_id, 'cancelled');
  backToClient(res, 'cancelled');
});

export default router;
