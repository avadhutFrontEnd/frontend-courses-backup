# 2. Hashing

Hashing trades memory for speed. A `Map` or `Set` finds a value in O(1) on average, so a search inside a loop disappears.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | HashMap and HashSet | A `Map` stores key and value pairs. A `Set` stores only unique values. |
| 2 | Frequency counting | Count how often each value appears. |
| 3 | Duplicate detection | Check whether a value is already in the set before you add it. |
| 4 | Value-to-index mapping | Remember where you last saw a value. |
| 5 | Grouping | Give related items the same key and collect them in one list. |
| 6 | Prefix sum + HashMap | Find a subarray by looking for an earlier prefix sum that gives the right difference. |
| 7 | Caching previously seen values | Store a result, or a state you have already visited, so you don't repeat work. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Frequency counting

```js
function countItems(items) {
  const count = new Map();
  for (const item of items) count.set(item, (count.get(item) ?? 0) + 1);
  return count;
}
```

### Grouping by a shared key

```js
function groupByKey(items, getKey) {
  const groups = new Map();
  for (const item of items) {
    const key = getKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()];
}
```

### Prefix sum with a map

```js
function countSubarrays(nums, k) {
  const seen = new Map([[0, 1]]);   // the empty prefix
  let sum = 0;
  let total = 0;
  for (const n of nums) {
    sum += n;
    total += seen.get(sum - k) ?? 0;
    seen.set(sum, (seen.get(sum) ?? 0) + 1);
  }
  return total;
}
```

### Watch out

- Use a `Map` and not a plain object when keys are numbers or come from input. Object keys always become strings.
- A `Map` compares arrays and objects by reference. For a pair, build a text key such as `${row},${col}`.
- Write `count.get(x) ?? 0`, because a missing key returns `undefined`.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Contains Duplicate](https://leetcode.com/problems/contains-duplicate/) *(repeat from [Arrays](../01-arrays/01-arrays.md))*
- [ ] [Happy Number](https://leetcode.com/problems/happy-number/)
- [ ] [Ransom Note](https://leetcode.com/problems/ransom-note/)
- [ ] [Isomorphic Strings](https://leetcode.com/problems/isomorphic-strings/)
- [ ] [Two Sum](https://leetcode.com/problems/two-sum/) *(repeat from [Arrays](../01-arrays/01-arrays.md))*

### 🟡 Medium

- [ ] [Group Anagrams](https://leetcode.com/problems/group-anagrams/)
- [ ] [Longest Consecutive Sequence](https://leetcode.com/problems/longest-consecutive-sequence/)
- [ ] [Subarray Sum Equals K](https://leetcode.com/problems/subarray-sum-equals-k/) *(repeat from [Arrays](../01-arrays/01-arrays.md))*
- [ ] [Encode and Decode Strings](https://leetcode.com/problems/encode-and-decode-strings/) *(LeetCode Premium)*
- [ ] [Insert Delete GetRandom O(1)](https://leetcode.com/problems/insert-delete-getrandom-o1/)
- [ ] [Valid Sudoku](https://leetcode.com/problems/valid-sudoku/)
- [ ] [Contiguous Array](https://leetcode.com/problems/contiguous-array/)

### 🔴 Hard

- [ ] [Max Points on a Line](https://leetcode.com/problems/max-points-on-a-line/)
- [ ] [Longest Duplicate Substring](https://leetcode.com/problems/longest-duplicate-substring/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Contains Duplicate | Compare the size of a `Set` with the length of the array, or stop at the first repeat. |
| Happy Number | The numbers either reach 1 or repeat. Store the ones you have seen to detect the loop. |
| Ransom Note | Count the letters in the magazine and subtract the ones you use. |
| Isomorphic Strings | You need a mapping in both directions, otherwise two letters could map to the same one. |
| Two Sum | Solve it again without notes. Store value to index. |
| Group Anagrams | Anagrams have the same sorted letters, or the same 26 letter counts. Use that as the key. |
| Longest Consecutive Sequence | Put everything in a `Set`. Start counting only from numbers whose predecessor is missing. |
| Subarray Sum Equals K | Look for the earlier prefix sum `sum - k`. Don't forget to start with sum 0 seen once. |
| Encode and Decode Strings | Write the length before each string, such as `5#hello`, so any character is allowed inside. |
| Insert Delete GetRandom O(1) | Combine an array with a map of positions. To delete, swap with the last element and pop. |
| Valid Sudoku | Keep one set for each row, column, and box. The box index is `Math.floor(r / 3) * 3 + Math.floor(c / 3)`. |
| Contiguous Array | Count 0 as -1. The same running sum at two positions means a balanced part between them. |
| Max Points on a Line | For each point, count the slopes to all others. Store a slope as a reduced fraction, not as a decimal. |
| Longest Duplicate Substring | Binary search the length, and check each length with a rolling hash. |

</details>

---

← [Arrays](../01-arrays/01-arrays.md) | [Roadmap](../README.md) | [Strings](../03-strings/03-strings.md) →
