# 1. Arrays

An array keeps values in order and lets you read any position in O(1). Most array questions are about replacing two nested loops with a single pass.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Array traversal | Visit every element once. This is the base of every other pattern. |
| 2 | In-place modification | Change the array itself and use O(1) extra space, often with a read index and a write index. |
| 3 | Two pointers | Move two indexes towards each other, or in the same direction, so you don't need a nested loop. |
| 4 | Sliding window | Keep a range that grows and shrinks, and update its result instead of recalculating it. |
| 5 | Prefix sums | Store running totals, so the sum of any range is one subtraction. |
| 6 | Kadane's Algorithm | At each element, either extend the current subarray or start a new one. |
| 7 | Matrix traversal | Walk through rows and columns with clear boundaries. |
| 8 | Intervals | Sort by start, then compare each interval with the previous one. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Two pointers on a sorted array

```js
function pairWithSum(sorted, target) {
  let left = 0;
  let right = sorted.length - 1;
  while (left < right) {
    const sum = sorted[left] + sorted[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;   // we need a bigger sum
    else right--;               // we need a smaller sum
  }
  return [];
}
```

### Sliding window of a fixed size

```js
function maxWindowSum(nums, k) {
  let sum = 0;
  let best = -Infinity;
  for (let right = 0; right < nums.length; right++) {
    sum += nums[right];                    // the new element enters
    if (right >= k) sum -= nums[right - k]; // the old element leaves
    if (right >= k - 1) best = Math.max(best, sum);
  }
  return best;
}
```

### Prefix sums

```js
function buildPrefix(nums) {
  const prefix = [0];
  for (const n of nums) prefix.push(prefix.at(-1) + n);
  return prefix;   // sum of nums[i..j] = prefix[j + 1] - prefix[i]
}
```

### Kadane's Algorithm

```js
function maxSubarray(nums) {
  let current = nums[0];
  let best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    current = Math.max(nums[i], current + nums[i]);   // start again or extend
    best = Math.max(best, current);
  }
  return best;
}
```

### Watch out

- `arr.sort()` sorts as text, so `[10, 9]` stays `[10, 9]`. For numbers, always write `arr.sort((a, b) => a - b)`.
- `shift()` and `unshift()` move every element, so they are O(n). Use an index instead.
- `new Array(3).fill([])` puts the same array in every slot. Use `Array.from({ length: 3 }, () => [])`.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Two Sum](https://leetcode.com/problems/two-sum/)
- [ ] [Best Time to Buy and Sell Stock](https://leetcode.com/problems/best-time-to-buy-and-sell-stock/)
- [ ] [Contains Duplicate](https://leetcode.com/problems/contains-duplicate/)
- [ ] [Maximum Subarray](https://leetcode.com/problems/maximum-subarray/)

### 🟡 Medium

- [ ] [Product of Array Except Self](https://leetcode.com/problems/product-of-array-except-self/)
- [ ] [3Sum](https://leetcode.com/problems/3sum/)
- [ ] [Container With Most Water](https://leetcode.com/problems/container-with-most-water/)
- [ ] [Subarray Sum Equals K](https://leetcode.com/problems/subarray-sum-equals-k/)
- [ ] [Set Matrix Zeroes](https://leetcode.com/problems/set-matrix-zeroes/)
- [ ] [Spiral Matrix](https://leetcode.com/problems/spiral-matrix/)

### 🔴 Hard

- [ ] [Trapping Rain Water](https://leetcode.com/problems/trapping-rain-water/)
- [ ] [First Missing Positive](https://leetcode.com/problems/first-missing-positive/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Two Sum | For each number, ask whether the number you still need has already been seen. A `Map` answers that in O(1). |
| Best Time to Buy and Sell Stock | Remember the lowest price so far, and check the profit of selling today. |
| Contains Duplicate | A `Set` tells you whether you have already seen a value. |
| Maximum Subarray | Use Kadane's Algorithm. A negative running sum never helps the next element. |
| Product of Array Except Self | The answer at an index is the product of everything on its left times everything on its right. Use two passes. |
| 3Sum | Sort first. Fix one number, then use two pointers for the other two. Skip equal neighbours to avoid duplicates. |
| Container With Most Water | Start with the widest container and move the shorter side. Moving the taller side can never help. |
| Subarray Sum Equals K | Combine prefix sums with a `Map` of how often each sum appeared. A sliding window fails because of negative numbers. |
| Set Matrix Zeroes | Use the first row and first column as markers, and remember separately whether they contained a zero. |
| Spiral Matrix | Keep four boundaries and move each one inwards after you finish that side. |
| Trapping Rain Water | The water above a bar depends on the smaller of the highest bars on its left and right. Two pointers do it in O(1) space. |
| First Missing Positive | The answer is between 1 and n + 1. Put each value v at index v - 1 by swapping. |

</details>

---

[Roadmap](../README.md) | [Hashing](../02-hashing/02-hashing.md) →
