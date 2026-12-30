// #region worker
import { parentPort, workerData } from 'node:worker_threads';

function countPrimes(max) {
  let count = 0;
  for (let n = 2; n <= max; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) { prime = false; break; }
    }
    if (prime) count++;
  }
  return count;
}

if (workerData.max < 0) throw new RangeError('max must not be negative');
parentPort.postMessage(countPrimes(workerData.max));
// #endregion
