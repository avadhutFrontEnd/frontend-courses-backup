// #region main
import { Worker } from 'node:worker_threads';

export function countPrimesInWorker(max) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./prime.worker.js', import.meta.url), { workerData: { max } });
    worker.once('message', resolve);
    worker.once('error', reject); // an exception inside the worker
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker stopped with exit code ${code}`));
    });
  });
}
// #endregion
