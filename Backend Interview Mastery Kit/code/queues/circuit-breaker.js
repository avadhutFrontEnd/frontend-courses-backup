// #region circuitBreaker
export class CircuitBreaker {
  #state = 'closed'; // closed = normal, open = stop calling, half-open = try once
  #failures = 0;
  #openedAt = 0;

  constructor(action, { failureThreshold = 5, resetAfterMs = 10_000, now = Date.now } = {}) {
    Object.assign(this, { action, failureThreshold, resetAfterMs, now });
  }

  get state() { return this.#state; }

  async call(...args) {
    if (this.#state === 'open' && this.now() - this.#openedAt >= this.resetAfterMs) {
      this.#state = 'half-open'; // this request is the test. Others are refused until it finishes.
    } else if (this.#state !== 'closed') {
      throw new Error('Circuit is open'); // fail fast: do not wait for a timeout we expect
    }
    try {
      const result = await this.action(...args);
      this.#state = 'closed';
      this.#failures = 0;
      return result;
    } catch (error) {
      this.#failures++;
      if (this.#state === 'half-open' || this.#failures >= this.failureThreshold) {
        this.#state = 'open';
        this.#openedAt = this.now();
      }
      throw error;
    }
  }
}
// #endregion
