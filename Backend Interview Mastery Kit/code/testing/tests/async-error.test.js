// #region asyncError
import { expect, jest, test } from '@jest/globals';
import { retry } from '../../js/advanced.js';

const failing = async () => { throw new TypeError('bad input'); };

test('rejects with the right error', async () => {
  await expect(failing()).rejects.toThrow('bad input'); // the await is required
  await expect(failing()).rejects.toBeInstanceOf(TypeError);
});

test('the try/catch form needs expect.assertions', async () => {
  expect.assertions(1); // fails the test if nothing was thrown
  try {
    await failing();
  } catch (error) {
    expect(error.message).toBe('bad input');
  }
});

test('retry gives up after the last attempt', async () => {
  const fn = jest.fn().mockRejectedValue(new Error('down'));
  await expect(retry(fn, { retries: 2, baseDelay: 1 })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(3);
});
// #endregion
