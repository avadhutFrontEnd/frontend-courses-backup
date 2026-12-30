// #region jobQueue
// In-memory job queue: limited concurrency, retries with backoff, dead-letter list, no duplicate ids
import { EventEmitter } from 'node:events';

export class JobQueue extends EventEmitter {
  #handlers = new Map();
  #waiting = [];
  #active = 0;
  #knownIds = new Set();
  #retryTimers = new Set();
  deadLetters = [];

  constructor({ concurrency = 3, maxAttempts = 3, baseDelayMs = 100 } = {}) {
    super();
    Object.assign(this, { concurrency, maxAttempts, baseDelayMs });
  }

  process(type, handler) {
    this.#handlers.set(type, handler);
  }

  // The same id is accepted once, so a double click or a retry does not add a second job
  add(type, data, { id = crypto.randomUUID() } = {}) {
    if (this.#knownIds.has(id)) return false;
    this.#knownIds.add(id); // a real queue would forget old ids after a while
    this.#waiting.push({ id, type, data, attempts: 0 });
    this.#fill();
    return true;
  }

  #fill() {
    while (this.#active < this.concurrency && this.#waiting.length > 0) {
      this.#active++;
      this.#run(this.#waiting.shift());
    }
  }

  async #run(job) {
    job.attempts++;
    try {
      const handler = this.#handlers.get(job.type);
      if (!handler) throw new Error(`No handler for ${job.type}`);
      const result = await handler(job.data, job);
      this.emit('completed', job, result);
    } catch (error) {
      this.#retryOrBury(job, error);
    } finally {
      this.#active--;
      this.#fill();
      if (this.#active === 0 && this.#waiting.length === 0 && this.#retryTimers.size === 0) this.emit('idle');
    }
  }

  #retryOrBury(job, error) {
    if (job.attempts >= this.maxAttempts) {
      this.deadLetters.push({ job, error: error.message }); // keep it: a person can look and replay
      this.emit('dead', job, error);
      return;
    }
    const delay = this.baseDelayMs * 2 ** (job.attempts - 1);
    const timer = setTimeout(() => { // waiting for a retry does not use a concurrency slot
      this.#retryTimers.delete(timer);
      this.#waiting.push(job);
      this.#fill();
    }, delay);
    this.#retryTimers.add(timer);
  }
}
// #endregion
