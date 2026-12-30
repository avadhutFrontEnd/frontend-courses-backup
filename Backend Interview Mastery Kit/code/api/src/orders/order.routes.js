// #region routes
import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../errors/AppError.js';
import { validate } from '../middleware/validate.js';
import { createPaymentService } from '../payments/payment.service.js';
import { idParams } from '../users/user.schemas.js';
import { sendSuccess } from '../utils/response.js';
import { exportOrdersCsv } from './order.export.js';
import { createOrder, getOrderForUser } from './order.service.js';

const orderBody = z.strictObject({
  items: z.array(z.strictObject({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(100),
  })).min(1).max(50)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, 'each product only once'),
});

export function createOrderRouter({ pool, gateway, authenticate, authorize }) {
  const router = Router();
  const pay = createPaymentService({ pool, gateway });
  router.use(authenticate);

  router.post('/', validate({ body: orderBody }), async (req, res) => {
    const order = await createOrder(pool, { userId: req.user.id, items: req.validated.body.items });
    sendSuccess(res, order, { status: 201 });
  });
  router.get('/export.csv', authorize('admin'), (req, res) => exportOrdersCsv(pool, res)); // before /:id
  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const order = await getOrderForUser(pool, { orderId: req.validated.params.id, userId: req.user.id });
    if (!order) throw new NotFoundError('Order');
    sendSuccess(res, order);
  });
  router.post('/:id/payments', validate({ params: idParams }), async (req, res) => {
    const idempotencyKey = req.get('idempotency-key');
    if (!idempotencyKey || idempotencyKey.length > 100) throw new BadRequestError('Idempotency-Key header is required');
    const payment = await pay({ userId: req.user.id, orderId: req.validated.params.id, idempotencyKey });
    sendSuccess(res, { id: payment.id, status: payment.status, amount: payment.amount },
      { status: payment.status === 'succeeded' ? 201 : 402 });
  });
  return router;
}
// #endregion
