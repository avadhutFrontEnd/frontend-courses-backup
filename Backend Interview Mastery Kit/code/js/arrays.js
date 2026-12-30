// #region findDuplicates
export function findDuplicates(arr) {
  const seen = new Set();
  const duplicates = new Set();
  for (const item of arr) {
    if (seen.has(item)) duplicates.add(item);
    else seen.add(item);
  }
  return [...duplicates];
}
// #endregion

// #region removeDuplicates
// Hash map version: O(n) time, O(n) space
export function removeDuplicates(arr) {
  const seen = new Map(); // a Map keeps 1 and "1" apart; a plain object would not
  const result = [];
  for (const item of arr) {
    if (!seen.has(item)) {
      seen.set(item, true);
      result.push(item);
    }
  }
  return result;
}

// Sorted input: two pointers, O(n) time, O(1) extra space, changes the array in place
export function removeDuplicatesSorted(arr) {
  if (arr.length === 0) return arr;
  let write = 1;
  for (let read = 1; read < arr.length; read++) {
    if (arr[read] !== arr[write - 1]) arr[write++] = arr[read];
  }
  arr.length = write;
  return arr;
}
// #endregion

// #region secondLargest
export function secondLargest(arr) {
  let first = -Infinity;
  let second = -Infinity;
  for (const n of arr) {
    if (n > first) {
      second = first;
      first = n;
    } else if (n > second && n < first) { // n < first skips repeats of the maximum
      second = n;
    }
  }
  return second === -Infinity ? undefined : second;
}
// #endregion

// #region missingNumber
// Array holds 1..n with exactly one number missing, so its length is n - 1
export function missingNumber(arr) {
  const n = arr.length + 1;
  let missing = (n * (n + 1)) / 2;
  for (const value of arr) missing -= value;
  return missing;
}

// XOR version: a ^ a = 0, so every pair cancels and the missing number remains
export function missingNumberXor(arr) {
  let xor = arr.length + 1;
  for (let i = 0; i < arr.length; i++) xor ^= (i + 1) ^ arr[i];
  return xor;
}

// Several numbers missing from 1..n
export function missingNumbers(arr, n) {
  const present = new Set(arr);
  const missing = [];
  for (let i = 1; i <= n; i++) if (!present.has(i)) missing.push(i);
  return missing;
}
// #endregion

// #region intersection
// Unique common values
export function intersection(a, b) {
  const inB = new Set(b);
  return [...new Set(a)].filter((item) => inB.has(item));
}

// Keeps repeats: [1,1,2] and [1,1,3] -> [1,1]
export function intersectionWithCounts(a, b) {
  const counts = new Map();
  for (const item of a) counts.set(item, (counts.get(item) ?? 0) + 1);
  const result = [];
  for (const item of b) {
    const left = counts.get(item) ?? 0;
    if (left > 0) {
      result.push(item);
      counts.set(item, left - 1);
    }
  }
  return result;
}
// #endregion

// #region groupBy
export function groupBy(items, key) {
  const getKey = typeof key === 'function' ? key : (item) => item[key];
  const groups = {};
  for (const item of items) {
    const group = getKey(item);
    if (!Object.hasOwn(groups, group)) groups[group] = [];
    groups[group].push(item);
  }
  return groups;
}

// The same thing with reduce, which interviewers often ask for
export const groupByReduce = (items, key) =>
  items.reduce((groups, item) => {
    (groups[item[key]] ??= []).push(item);
    return groups;
  }, {});
// #endregion

// #region flatten
// Recursive, with a depth limit like Array.prototype.flat
export function flatten(arr, depth = Infinity) {
  const result = [];
  for (const item of arr) {
    if (Array.isArray(item) && depth > 0) {
      for (const inner of flatten(item, depth - 1)) result.push(inner);
    } else {
      result.push(item);
    }
  }
  return result;
}

// Iterative with a stack: survives nesting so deep that recursion would overflow
export function flattenIterative(arr) {
  const stack = [...arr];
  const result = [];
  while (stack.length > 0) {
    const item = stack.pop();
    if (Array.isArray(item)) {
      for (const inner of item) stack.push(inner);
    } else {
      result.push(item);
    }
  }
  return result.reverse(); // we took items from the end, so restore the order
}
// #endregion

// #region sortByMultiple
// rules: [{ key: 'department', order: 'asc' }, { key: 'age', order: 'desc' }]
export function sortByMultiple(items, rules) {
  return [...items].sort((a, b) => { // copy first: sort() changes the original array
    for (const { key, order = 'asc' } of rules) {
      const x = a[key];
      const y = b[key];
      const result = typeof x === 'string' && typeof y === 'string'
        ? x.localeCompare(y)
        : x < y ? -1 : x > y ? 1 : 0;
      if (result !== 0) return order === 'desc' ? -result : result;
    }
    return 0; // equal on every rule: sort is stable, so the original order stays
  });
}
// #endregion

// #region frequency
export function frequency(arr) {
  const counts = new Map();
  for (const item of arr) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts; // Object.fromEntries(counts) if a plain object is wanted
}
// #endregion

// #region twoSum
// Returns the two indexes, or null
export function twoSum(nums, target) {
  const indexByValue = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (indexByValue.has(need)) return [indexByValue.get(need), i];
    indexByValue.set(nums[i], i); // store after checking, so an item never pairs with itself
  }
  return null;
}

// Sorted input: two pointers, O(1) extra space
export function twoSumSorted(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  while (left < right) {
    const sum = nums[left] + nums[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;
    else right--;
  }
  return null;
}
// #endregion

// #region longestConsecutive
export function longestConsecutive(nums) {
  const set = new Set(nums);
  let best = 0;
  for (const n of set) {
    if (set.has(n - 1)) continue; // not the start of a sequence
    let length = 1;
    while (set.has(n + length)) length++;
    best = Math.max(best, length);
  }
  return best;
}
// #endregion

// #region deepMerge
const isPlainObject = (v) =>
  v !== null && typeof v === 'object' &&
  (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

// Returns a new object. Values from source win; nested plain objects are merged.
export function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue; // prototype pollution
    result[key] = isPlainObject(result[key]) && isPlainObject(source[key])
      ? deepMerge(result[key], source[key])
      : source[key]; // arrays, dates and primitives are replaced
  }
  return result;
}
// #endregion

// #region customArrayMethods
Array.prototype.myMap = function (callback, thisArg) {
  if (typeof callback !== 'function') throw new TypeError(`${callback} is not a function`);
  const result = new Array(this.length);
  for (let i = 0; i < this.length; i++) {
    if (i in this) result[i] = callback.call(thisArg, this[i], i, this); // skip holes
  }
  return result;
};

Array.prototype.myFilter = function (callback, thisArg) {
  if (typeof callback !== 'function') throw new TypeError(`${callback} is not a function`);
  const result = [];
  for (let i = 0; i < this.length; i++) {
    if (i in this && callback.call(thisArg, this[i], i, this)) result.push(this[i]);
  }
  return result;
};

Array.prototype.myReduce = function (callback, ...rest) {
  if (typeof callback !== 'function') throw new TypeError(`${callback} is not a function`);
  let i = 0;
  let acc;
  if (rest.length > 0) { // check that it was passed, because undefined is a valid initial value
    acc = rest[0];
  } else {
    while (i < this.length && !(i in this)) i++;
    if (i >= this.length) throw new TypeError('Reduce of empty array with no initial value');
    acc = this[i++];
  }
  for (; i < this.length; i++) {
    if (i in this) acc = callback(acc, this[i], i, this);
  }
  return acc;
};
// #endregion

// #region mostFrequent
export function mostFrequent(arr) {
  const counts = new Map();
  let best;
  let bestCount = 0;
  for (const item of arr) {
    const count = (counts.get(item) ?? 0) + 1;
    counts.set(item, count);
    if (count > bestCount) {
      best = item;
      bestCount = count;
    }
  }
  return best;
}
// #endregion

// #region keyBy
export function keyBy(items, key) {
  const result = {};
  for (const item of items) result[item[key]] = item; // on a repeated key, the last one wins
  return result;
}

export const keyByEntries = (items, key) =>
  Object.fromEntries(items.map((item) => [item[key], item]));
// #endregion
