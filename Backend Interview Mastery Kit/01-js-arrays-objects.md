# 01. JavaScript coding: arrays and objects

All 15 questions, each with the idea, tested code, complexity and the follow-ups interviewers ask.

**How to solve any array question out loud**
1. Repeat the problem with one small example.
2. Ask about edge cases: empty array, repeats, negative numbers, is the input sorted, may I change it?
3. Say the simple solution and its cost ("two loops, O(n²)").
4. Improve it. **If you search inside a loop, a `Set` or `Map` usually removes the inner loop.** If the input is sorted, think of two pointers.
5. Write the code, then trace your example through it.
6. Say time and space complexity without being asked.

**Complexity in one minute.** O(1): cost does not grow. O(log n): halves the work each step. O(n): one pass. O(n log n): sorting. O(n²): a loop inside a loop. Space means the extra memory you use, not the input. `Set.has` and `Map.get` are O(1) on average, but `array.includes`, `indexOf`, `shift` and `unshift` are O(n).

---

## 1. Find duplicate elements

**Example:** `[1, 2, 2, 3, 3, 3]` gives `[2, 3]`

**Idea:** keep a set of what you have seen. If an item is already there, it is a duplicate. A second set makes sure each duplicate is reported once, even if it appears three times.

<!-- code: js/arrays.js#findDuplicates -->
```js
function findDuplicates(arr) {
  const seen = new Set();
  const duplicates = new Set();
  for (const item of arr) {
    if (seen.has(item)) duplicates.add(item);
    else seen.add(item);
  }
  return [...duplicates];
}
```

**Complexity:** O(n) time, O(n) space. The simple version, `arr.filter((x, i) => arr.indexOf(x) !== i)`, is O(n²) and returns 3 twice.

**Follow-ups**
- *No extra memory?* Sort first, then compare neighbours: O(n log n) time.
- *Duplicate objects?* Two objects are never equal by reference, so build a set of keys, such as `user.id`.

## 2. Remove duplicates without `Set`

**Example:** `[1, 1, 2, 3, 3]` gives `[1, 2, 3]`

**Idea:** the question wants to see that you know what `Set` does for you. A `Map` does the same job. If a `Map` is not allowed either, sort first and use two pointers.

<!-- code: js/arrays.js#removeDuplicates -->
```js
// Hash map version: O(n) time, O(n) space
function removeDuplicates(arr) {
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
function removeDuplicatesSorted(arr) {
  if (arr.length === 0) return arr;
  let write = 1;
  for (let read = 1; read < arr.length; read++) {
    if (arr[read] !== arr[write - 1]) arr[write++] = arr[read];
  }
  arr.length = write;
  return arr;
}
```

**How the two pointers move:** `read` looks at every item. `write` marks where the next new value goes. In `[1, 1, 2]`, the second 1 equals the last value written, so only `read` moves. Then 2 is new, so it is written at index 1.

**Complexity:** Map version O(n) time and space. Sorted version O(n) time, O(1) space.

**Trap:** using a plain object as the map. Object keys are strings, so `1` and `"1"` become the same key and you lose a value.

## 3. Second-largest element

**Example:** `[5, 5, 3, 1]` gives `3`

**Ask first:** "If the largest value appears twice, is the second largest the same value or the next different one?" This code returns the next different one.

<!-- code: js/arrays.js#secondLargest -->
```js
function secondLargest(arr) {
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
```

**Complexity:** O(n) time, O(1) space. Sorting also works but costs O(n log n) for something one pass can do.

**Traps**
- Starting with `0` instead of `-Infinity` breaks on negative numbers.
- `arr.sort()` without a compare function sorts as text, so `[10, 9]` stays `[10, 9]`, because "10" comes before "9".

**Follow-up:** *k-th largest?* Keep a min-heap of size k: O(n log k). JavaScript has no built-in heap, so in an interview say that and use a sort.

## 4. Find the missing number

**Example:** `[1, 2, 4, 5]` gives `3`

**Idea:** the numbers 1 to n add up to `n * (n + 1) / 2`. Subtract what you have, and the rest is the missing number.

<!-- code: js/arrays.js#missingNumber -->
```js
// Array holds 1..n with exactly one number missing, so its length is n - 1
function missingNumber(arr) {
  const n = arr.length + 1;
  let missing = (n * (n + 1)) / 2;
  for (const value of arr) missing -= value;
  return missing;
}

// XOR version: a ^ a = 0, so every pair cancels and the missing number remains
function missingNumberXor(arr) {
  let xor = arr.length + 1;
  for (let i = 0; i < arr.length; i++) xor ^= (i + 1) ^ arr[i];
  return xor;
}

// Several numbers missing from 1..n
function missingNumbers(arr, n) {
  const present = new Set(arr);
  const missing = [];
  for (let i = 1; i <= n; i++) if (!present.has(i)) missing.push(i);
  return missing;
}
```

**Complexity:** O(n) time, O(1) space for the first two. The version for several missing numbers uses O(n) space.

**Follow-up:** *Why XOR?* A sum can get too large in languages with fixed-size integers. XOR never grows. In JavaScript, XOR works on 32-bit integers.

## 5. Intersection of two arrays

**Example:** `[1, 1, 2, 3]` and `[1, 3, 5]` give `[1, 3]`

**Ask first:** "Should repeated values appear once or as many times as they match?" Both versions are here.

<!-- code: js/arrays.js#intersection -->
```js
// Unique common values
function intersection(a, b) {
  const inB = new Set(b);
  return [...new Set(a)].filter((item) => inB.has(item));
}

// Keeps repeats: [1,1,2] and [1,1,3] -> [1,1]
function intersectionWithCounts(a, b) {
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
```

**Complexity:** O(n + m) time. `a.filter((x) => b.includes(x))` is O(n × m), and that difference is the point of the question.

**Good to know:** Node 22 and newer also have `new Set(a).intersection(new Set(b))`.

## 6. Group objects by a property

This is the example question from your list.

**Idea:** go through the items once. For each one, find its group. Create the group if it does not exist, then push.

<!-- code: js/arrays.js#groupBy -->
```js
function groupBy(items, key) {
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
const groupByReduce = (items, key) =>
  items.reduce((groups, item) => {
    (groups[item[key]] ??= []).push(item);
    return groups;
  }, {});
```

Call it with `groupBy(users, 'department')`, or with a function: `groupBy(users, (u) => u.name[0])`.

**Complexity:** O(n) time, O(n) space.

**Follow-ups**
- *Is there a built-in?* Yes, `Object.groupBy(users, (u) => u.department)`, in Node 21 and newer. `Map.groupBy` allows keys of any type.
- *Why `Object.hasOwn` and not `if (groups[group])`?* A group named `"constructor"` would find the inherited one from `Object.prototype`, and `push` would fail. The short reduce version has that weakness. Say so, and you sound senior.

## 7. Flatten a nested array

**Example:** `[1, [2, [3, [4]]]]` gives `[1, 2, 3, 4]`

**Idea:** for each item, if it is an array, flatten it first and add its items. Otherwise add the item.

<!-- code: js/arrays.js#flatten -->
```js
// Recursive, with a depth limit like Array.prototype.flat
function flatten(arr, depth = Infinity) {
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
function flattenIterative(arr) {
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
```

**Complexity:** O(n) time for the stack version, where n is the total number of items at all levels. The recursive version copies items up one level at a time, so it is O(n × depth).

**Follow-ups**
- *Built-in?* `arr.flat(Infinity)`.
- *What if it is nested 50,000 levels deep?* Recursion throws `RangeError: Maximum call stack size exceeded`. The stack version keeps its list on the heap, so it works.

## 8. Sort objects by several properties

**Example:** sort by department A to Z, then by age from high to low.

**Idea:** compare by the first rule. Only if the two are equal, go to the next rule.

<!-- code: js/arrays.js#sortByMultiple -->
```js
// rules: [{ key: 'department', order: 'asc' }, { key: 'age', order: 'desc' }]
function sortByMultiple(items, rules) {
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
```

For fixed fields, this short form is a common answer: `(a, b) => a.department.localeCompare(b.department) || b.age - a.age`. It works because `0` is falsy, so `||` moves to the next comparison.

**Complexity:** O(n log n) time.

**Traps**
- `sort()` changes the original array. Copy it, or use `toSorted()`.
- The compare function must return a negative number, zero or a positive number. Returning `true` or `false` gives wrong results.

## 9. Frequency of each element

**Example:** `['a', 'b', 'a']` gives `a: 2, b: 1`

<!-- code: js/arrays.js#frequency -->
```js
function frequency(arr) {
  const counts = new Map();
  for (const item of arr) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts; // Object.fromEntries(counts) if a plain object is wanted
}
```

**Complexity:** O(n) time, O(k) space, where k is the number of different values.

**Why learn it well:** this small loop is the first half of questions 14, anagrams, first non-repeating character and top K.

## 10. Two sum

**Example:** `[2, 7, 11, 15]` with target `9` gives indexes `[0, 1]`

**Idea:** for each number, the partner you need is `target - number`. Ask the map if you have already seen it.

<!-- code: js/arrays.js#twoSum -->
```js
// Returns the two indexes, or null
function twoSum(nums, target) {
  const indexByValue = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (indexByValue.has(need)) return [indexByValue.get(need), i];
    indexByValue.set(nums[i], i); // store after checking, so an item never pairs with itself
  }
  return null;
}

// Sorted input: two pointers, O(1) extra space
function twoSumSorted(nums, target) {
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
```

**Dry run:** at 2 we need 7, which is not in the map, so store `2 → 0`. At 7 we need 2, which is at index 0. Answer `[0, 1]`.

**Complexity:** O(n) time and space, against O(n²) for two loops. On sorted input, two pointers need no extra memory.

**Trap:** putting all numbers in the map first. With `[3]` and target 6, the number would pair with itself.

## 11. Longest consecutive sequence

**Example:** `[100, 4, 200, 1, 3, 2]` gives `4`, for 1, 2, 3, 4

**Idea:** put everything in a set. A number starts a sequence only if `n - 1` is missing. Count upward from those starting points only.

<!-- code: js/arrays.js#longestConsecutive -->
```js
function longestConsecutive(nums) {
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
```

**Complexity:** O(n) time, although there is a loop inside a loop. The inner loop runs only from the start of a sequence, so each number is visited at most twice. Expect to be asked this.

## 12. Merge two objects deeply

**Example:** `{ a: { x: 1 } }` and `{ a: { y: 2 } }` give `{ a: { x: 1, y: 2 } }`

**Idea:** spread (`{ ...a, ...b }`) replaces the whole nested object. For a deep merge, when both sides hold a plain object, merge those two in the same way.

<!-- code: js/arrays.js#deepMerge -->
```js
const isPlainObject = (v) =>
  v !== null && typeof v === 'object' &&
  (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

// Returns a new object. Values from source win; nested plain objects are merged.
function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue; // prototype pollution
    result[key] = isPlainObject(result[key]) && isPlainObject(source[key])
      ? deepMerge(result[key], source[key])
      : source[key]; // arrays, dates and primitives are replaced
  }
  return result;
}
```

**Ask first:** "What should happen to arrays: replace or join?" This version replaces them, which is what you want for config files.

**Security follow-up:** a body like `{"__proto__": {"admin": true}}` can change `Object.prototype` in a careless merge, and then every object has `admin`. This is called **prototype pollution**. The key check stops it.

**Complexity:** O(n) over all keys.

## 13. Custom `map`, `filter` and `reduce`

<!-- code: js/arrays.js#customArrayMethods -->
```js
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
```

**What interviewers check**
- The callback gets three arguments: item, index and the whole array.
- `map` returns the same length, `filter` returns fewer or equal, and neither changes the original.
- `reduce` without an initial value starts with the first item, and throws on an empty array.
- `thisArg` is supported with `.call`.

**Follow-up:** *Write map with reduce:* `arr.reduce((out, x, i) => { out.push(fn(x, i, arr)); return out; }, [])`. Avoid `[...out, x]` inside reduce, because it copies the array each time and becomes O(n²).

**In real code** do not add methods to `Array.prototype`. It can break other libraries.

## 14. Most frequent element

<!-- code: js/arrays.js#mostFrequent -->
```js
function mostFrequent(arr) {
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
```

**Complexity:** O(n) time and space, in a single pass. When two values tie, the one that reached the count first wins. Mention that and ask what they want.

**Follow-up:** *Top K frequent?* See `topKFrequent` in [04](04-js-common-patterns.md).

## 15. Array to object by key

**Example:** `[{ id: 1, name: 'A' }]` gives `{ 1: { id: 1, name: 'A' } }`

<!-- code: js/arrays.js#keyBy -->
```js
function keyBy(items, key) {
  const result = {};
  for (const item of items) result[item[key]] = item; // on a repeated key, the last one wins
  return result;
}

const keyByEntries = (items, key) =>
  Object.fromEntries(items.map((item) => [item[key], item]));
```

**Why it matters in real work:** it turns repeated `find` calls into O(1) lookups. If you load 1,000 orders and 1,000 users and join them in code with `find`, that is up to a million steps. Build this lookup first and it is 2,000. The same trick fixes the N+1 query problem.

---

## Quick revision

| Signal in the question | Reach for |
|---|---|
| "duplicate", "seen before", "exists in" | `Set` |
| "how many", "most", "group" | `Map` with counts or lists |
| "pair with sum" | `Map`, or two pointers if sorted |
| "sorted array" | Two pointers or binary search |
| "nested" | Recursion or a stack |
