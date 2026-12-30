// #region concurrent
export async function loadConcurrently({ getUser, getOrders, getProducts }) {
  // All three start now. Total time is about the slowest one, not the sum.
  const [user, orders, products] = await Promise.all([getUser(), getOrders(), getProducts()]);
  return { user, orders, products };
}

// When a partial result is acceptable: one failure does not lose the other two
export async function loadWhatWeCan({ getUser, getOrders, getProducts }) {
  const [user, orders, products] = await Promise.allSettled([getUser(), getOrders(), getProducts()]);
  if (user.status === 'rejected') throw user.reason; // the page is useless without the user
  return {
    user: user.value,
    orders: orders.status === 'fulfilled' ? orders.value : [],
    products: products.status === 'fulfilled' ? products.value : [],
  };
}
// #endregion

// #region sequential
export async function loadSequentially({ getUser, getOrders, getProducts }) {
  const user = await getUser();
  const orders = await getOrders(user.id); // needs the user, so it must wait
  const products = await getProducts(orders);
  return { user, orders, products };
}

// The same idea for a list of any length
export async function runInOrder(tasks) {
  const results = [];
  for (const task of tasks) results.push(await task());
  return results;
}
// #endregion

// #region fetchWithRetry
export async function fetchWithRetry(apiFunction, retries = 3, delayMs = 200) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await apiFunction(); // the await matters: without it, catch never sees the rejection
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * 2 ** (attempt - 1)));
      }
    }
  }
  throw lastError;
}
// #endregion

// #region httpRetry
// What I would use for a real HTTP call: timeout, status check, and no retry on client errors
export async function fetchJson(url, { retries = 3, timeoutMs = 2000, baseDelay = 200 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let retryable = true;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) return await response.json();
      retryable = response.status >= 500 || response.status === 429;
      throw new Error(`HTTP ${response.status}`); // fetch does not reject on 404 or 500 by itself
    } catch (error) {
      if (!retryable || attempt >= retries) throw error;
      const delay = Math.random() * baseDelay * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
// #endregion

// #region mapWithLimit
export async function mapWithLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;

  async function runWorker() {
    while (next < items.length) {
      const index = next++; // safe without a lock: no await between the read and the write
      results[index] = await worker(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, runWorker);
  await Promise.all(workers);
  return results;
}
// Usage: const pages = await mapWithLimit(urls, 5, (url) => fetchJson(url));
// #endregion

// #region batches
// Simpler but slower: each batch waits for its slowest item
export async function mapInBatches(items, size, worker) {
  const results = [];
  for (let i = 0; i < items.length; i += size) {
    results.push(...await Promise.all(items.slice(i, i + size).map(worker)));
  }
  return results;
}
// #endregion
