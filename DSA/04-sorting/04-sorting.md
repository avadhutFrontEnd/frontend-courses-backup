# 4. Sorting

You will rarely write a sort at work, but the ideas behind merge sort and quick sort solve many other problems. Sorting first also makes a hard question easy surprisingly often.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Bubble Sort | Swap neighbours until nothing changes. O(n²), only for learning. |
| 2 | Selection Sort | Find the smallest remaining item and put it next. O(n²). |
| 3 | Insertion Sort | Insert each item into the sorted part. O(n²), but fast when the data is almost sorted. |
| 4 | Merge Sort | Split in half, sort both halves, merge them. Always O(n log n), and stable. |
| 5 | Quick Sort | Split around a pivot. O(n log n) on average, O(n²) in the worst case. |
| 6 | Counting Sort | Count each value when the range is small. O(n + k). |
| 7 | Bucket Sort | Spread values into groups, then read the groups in order. |
| 8 | Custom comparators | Tell `sort` how to order two items. |
| 9 | Interval sorting | Sort by start or by end before you merge or select. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Merge sort

```js
function mergeSort(nums) {
  if (nums.length <= 1) return nums;
  const mid = Math.floor(nums.length / 2);
  const left = mergeSort(nums.slice(0, mid));
  const right = mergeSort(nums.slice(mid));

  const merged = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    merged.push(left[i] <= right[j] ? left[i++] : right[j++]);
  }
  return [...merged, ...left.slice(i), ...right.slice(j)];
}
```

### Quick sort

```js
function quickSort(nums, low = 0, high = nums.length - 1) {
  if (low >= high) return nums;
  const pivot = nums[low + Math.floor(Math.random() * (high - low + 1))];
  let i = low;
  let j = high;
  while (i <= j) {
    while (nums[i] < pivot) i++;
    while (nums[j] > pivot) j--;
    if (i <= j) {
      [nums[i], nums[j]] = [nums[j], nums[i]];
      i++;
      j--;
    }
  }
  quickSort(nums, low, j);
  quickSort(nums, i, high);
  return nums;
}
```

### Merge intervals

```js
function mergeIntervals(intervals) {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const result = [];
  for (const [start, end] of sorted) {
    const last = result.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else result.push([start, end]);
  }
  return result;
}
```

### Watch out

- A comparator returns a negative number, zero, or a positive number. Returning `true` or `false` is a bug.
- `sort` changes the original array. Use `toSorted` or copy first when the caller still needs it.
- `sort` in modern JavaScript is stable, so equal items keep their order.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Merge Sorted Array](https://leetcode.com/problems/merge-sorted-array/)
- [ ] [Sort Array By Parity](https://leetcode.com/problems/sort-array-by-parity/)
- [ ] [Squares of a Sorted Array](https://leetcode.com/problems/squares-of-a-sorted-array/)

### 🟡 Medium

- [ ] [Sort an Array](https://leetcode.com/problems/sort-an-array/)
- [ ] [Merge Intervals](https://leetcode.com/problems/merge-intervals/)
- [ ] [Insert Interval](https://leetcode.com/problems/insert-interval/)
- [ ] [Sort Colors](https://leetcode.com/problems/sort-colors/)
- [ ] [Largest Number](https://leetcode.com/problems/largest-number/)
- [ ] [Sort Characters By Frequency](https://leetcode.com/problems/sort-characters-by-frequency/)
- [ ] [H-Index](https://leetcode.com/problems/h-index/)

### 🔴 Hard

- [ ] [Count of Smaller Numbers After Self](https://leetcode.com/problems/count-of-smaller-numbers-after-self/)
- [ ] [Reverse Pairs](https://leetcode.com/problems/reverse-pairs/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Merge Sorted Array | Fill from the end, so you never overwrite a value you still need. |
| Sort Array By Parity | Keep a write index for even numbers and swap them to the front. |
| Squares of a Sorted Array | The largest square is at one of the two ends. Fill the result from the back. |
| Sort an Array | Write merge sort or quick sort yourself. Don't use the built-in one. |
| Merge Intervals | Sort by start, then extend the last interval or add a new one. |
| Insert Interval | Handle three groups: before, overlapping, and after. No sorting is needed. |
| Sort Colors | Use three pointers: the end of the zeros, the current item, and the start of the twos. |
| Largest Number | Compare `a + b` with `b + a` as text. Watch out for an input of only zeros. |
| Sort Characters By Frequency | Count first, then sort by count or use buckets. |
| H-Index | Sort from high to low and find how far the citations are at least the position. |
| Count of Smaller Numbers After Self | During merge sort, count how many items from the right side move in front of each left item. |
| Reverse Pairs | Use merge sort again, but count the pairs in a separate step before merging. |

</details>

---

← [Strings](../03-strings/03-strings.md) | [Roadmap](../README.md) | [Searching](../05-searching/05-searching.md) →
