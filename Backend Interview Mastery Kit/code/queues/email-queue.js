// #region producer
import { Queue, Worker } from 'bullmq';

export function createEmailQueue(connection) {
  return new Queue('email', {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000, jitter: 0.5 },
      removeOnComplete: { age: 24 * 3600 }, // or Redis memory grows forever
      removeOnFail: false,                  // failed jobs stay: this is our dead-letter list
    },
  });
}

// jobId makes adding idempotent: a second add with the same id is ignored
export const queueOrderEmail = (queue, order) =>
  queue.add('order-confirmation', { orderId: order.id, to: order.email }, { jobId: `order-confirmation-${order.id}` });
// #endregion

// #region worker
// Runs in its own process, so it can be scaled and deployed apart from the API
export function startEmailWorker({ connection, store, sendEmail, concurrency = 3 }) {
  return new Worker('email', async (job) => {
    // Queues deliver "at least once". If we crashed after sending, the job comes again.
    const doneKey = `email-sent:${job.id}`;
    if (await store.get(doneKey)) return 'already sent';
    await sendEmail({ ...job.data, idempotencyKey: job.id }); // the provider can also remove duplicates
    await store.set(doneKey, true, 7 * 24 * 3600);
  }, {
    connection,
    concurrency,
    limiter: { max: 50, duration: 1000 }, // respect the provider: 50 emails per second
  });
}
// #endregion
