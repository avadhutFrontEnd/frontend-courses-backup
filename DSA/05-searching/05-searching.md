# 5. Searching

Binary search removes half of the possibilities in each step. It works whenever you can ask a yes or no question whose answer changes only once.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Linear search | Check every item. O(n), and the only choice for unsorted data. |
| 2 | Binary search | Look at the middle and drop one half. O(log n). |
| 3 | Binary search on sorted arrays | The classic use: find an exact value. |
| 4 | Lower bound and upper bound | Find the first position that is at least x, or the first that is greater than x. |
| 5 | Rotated arrays | One half is always sorted. Decide which one, then whether the target is inside it. |
| 6 | Binary search on answer | Search the range of possible answers and test whether each one works. |
| 7 | Matrix search | Treat a sorted matrix as one long array, or start in a corner. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Exact match

```js
function binarySearch(nums, target) {
  let low = 0;
  let high = nums.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}
```

### Lower bound: first index where the value is at least the target

```js
function lowerBound(nums, target) {
  let low = 0;
  let high = nums.length;        // one past the end is a valid answer
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (nums[mid] < target) low = mid + 1;
    else high = mid;             // mid could still be the answer
  }
  return low;
}
```

### Binary search on the answer

```js
function smallestThatWorks(low, high, works) {
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (works(mid)) high = mid;  // try something smaller
    else low = mid + 1;
  }
  return low;
}
```

### Watch out

- Pair the loop with the updates. `low <= high` goes with `mid - 1`, and `low < high` goes with `high = mid`. Mixing them causes endless loops.
- Use `Math.floor`. JavaScript division gives decimals, and `nums[2.5]` is `undefined`.
- Test with one element, two elements, and a missing target.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Binary Search](https://leetcode.com/problems/binary-search/)
- [ ] [Search Insert Position](https://leetcode.com/problems/search-insert-position/)
- [ ] [First Bad Version](https://leetcode.com/problems/first-bad-version/)

### 🟡 Medium

- [ ] [Search in Rotated Sorted Array](https://leetcode.com/problems/search-in-rotated-sorted-array/)
- [ ] [Find Minimum in Rotated Sorted Array](https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/)
- [ ] [Search a 2D Matrix](https://leetcode.com/problems/search-a-2d-matrix/)
- [ ] [Koko Eating Bananas](https://leetcode.com/problems/koko-eating-bananas/)
- [ ] [Find First and Last Position of Element in Sorted Array](https://leetcode.com/problems/find-first-and-last-position-of-element-in-sorted-array/)
- [ ] [Find Peak Element](https://leetcode.com/problems/find-peak-element/)
- [ ] [Time Based Key-Value Store](https://leetcode.com/problems/time-based-key-value-store/)

### 🔴 Hard

- [ ] [Median of Two Sorted Arrays](https://leetcode.com/problems/median-of-two-sorted-arrays/)
- [ ] [Split Array Largest Sum](https://leetcode.com/problems/split-array-largest-sum/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Binary Search | Write it from memory until it feels automatic. |
| Search Insert Position | This is exactly the lower bound. |
| First Bad Version | The answers go from good to bad once. Find the first bad one. |
| Search in Rotated Sorted Array | Find the sorted half, then check whether the target lies inside its range. |
| Find Minimum in Rotated Sorted Array | Compare the middle with the right end. If it is bigger, the minimum is on the right. |
| Search a 2D Matrix | Treat it as one array: the row is `Math.floor(i / cols)` and the column is `i % cols`. |
| Koko Eating Bananas | Search the speed, not the piles. If one speed works, every faster one works too. |
| Find First and Last Position of Element in Sorted Array | Use the lower bound of the target, and the lower bound of the target plus one. |
| Find Peak Element | Move towards the larger neighbour. There is always a peak on that side. |
| Time Based Key-Value Store | The timestamps arrive in order, so binary search for the last one that is not too late. |
| Median of Two Sorted Arrays | Search for a cut in the smaller array, so that everything on the left is at most everything on the right. |
| Split Array Largest Sum | Search the largest allowed sum, and count greedily how many parts you need. |

</details>

---

← [Sorting](../04-sorting/04-sorting.md) | [Roadmap](../README.md) | [Linked Lists](../06-linked-lists/06-linked-lists.md) →
