# 13. Bit Manipulation

Numbers are stored as bits, and some problems become very short when you work with them directly. This is a small topic, so learn the few tricks and move on.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | AND (`&`) | 1 only if both bits are 1. Used to check or clear bits. |
| 2 | OR (`\|`) | 1 if at least one bit is 1. Used to set bits. |
| 3 | XOR (`^`) | 1 if the bits are different. Equal values cancel each other. |
| 4 | NOT (`~`) | Flips all bits. `~n` is `-n - 1`. |
| 5 | Left shift (`<<`) | Moves bits to the left. Each step doubles the number. |
| 6 | Right shift (`>>`) | Moves bits to the right. Each step halves the number and rounds down. |
| 7 | Checking bits | `(n >> i) & 1` reads bit i. |
| 8 | Setting bits | `n \| (1 << i)` turns bit i on. |
| 9 | Clearing bits | `n & ~(1 << i)` turns bit i off. |
| 10 | XOR cancellation | `a ^ a` is 0 and `a ^ 0` is a, so pairs disappear. |
| 11 | Counting set bits | `n & (n - 1)` removes the lowest 1. |

---

## JavaScript templates

Understand these first, then write them from memory.

### The basic operations

```js
const getBit = (n, i) => (n >> i) & 1;
const setBit = (n, i) => n | (1 << i);
const clearBit = (n, i) => n & ~(1 << i);
const toggleBit = (n, i) => n ^ (1 << i);
const isPowerOfTwo = (n) => n > 0 && (n & (n - 1)) === 0;
```

### Counting ones and finding the single value

```js
function countOnes(n) {
  let count = 0;
  while (n !== 0) {
    n &= n - 1;   // removes the lowest 1
    count++;
  }
  return count;
}

const findSingle = (nums) => nums.reduce((acc, n) => acc ^ n, 0);
```

### Watch out

- JavaScript turns numbers into signed 32-bit integers for bit operations. `1 << 31` is negative.
- Use `>>> 0` at the end when the result must be positive, for example in Reverse Bits.
- Comparison runs before `&`, so write `(n & 1) === 0` with brackets.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Single Number](https://leetcode.com/problems/single-number/)
- [ ] [Number of 1 Bits](https://leetcode.com/problems/number-of-1-bits/)
- [ ] [Counting Bits](https://leetcode.com/problems/counting-bits/)
- [ ] [Missing Number](https://leetcode.com/problems/missing-number/)
- [ ] [Reverse Bits](https://leetcode.com/problems/reverse-bits/)

### 🟡 Medium

- [ ] [Sum of Two Integers](https://leetcode.com/problems/sum-of-two-integers/)
- [ ] [Bitwise AND of Numbers Range](https://leetcode.com/problems/bitwise-and-of-numbers-range/)
- [ ] [Single Number II](https://leetcode.com/problems/single-number-ii/)
- [ ] [Divide Two Integers](https://leetcode.com/problems/divide-two-integers/)
- [ ] [Gray Code](https://leetcode.com/problems/gray-code/)

### 🔴 Hard

- [ ] [Maximum XOR of Two Numbers in an Array](https://leetcode.com/problems/maximum-xor-of-two-numbers-in-an-array/)
- [ ] [Minimum One Bit Operations to Make Integers Zero](https://leetcode.com/problems/minimum-one-bit-operations-to-make-integers-zero/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Single Number | XOR everything. The pairs cancel. |
| Number of 1 Bits | Remove the lowest 1 until nothing is left. |
| Counting Bits | The count for i is the count for `i >> 1`, plus the last bit. |
| Missing Number | XOR all indexes and all values. What remains is missing. |
| Reverse Bits | Take bits from the right and push them into the result 32 times. Finish with `>>> 0`. |
| Sum of Two Integers | XOR adds without carrying. AND, shifted left, is the carry. Repeat until there is no carry. |
| Bitwise AND of Numbers Range | The answer is the common beginning of both numbers in binary. |
| Single Number II | Count each bit position. What is left after dividing by 3 belongs to the single number. |
| Divide Two Integers | Subtract the largest doubled divisor each time. Take care with signs and the 32-bit limit. |
| Gray Code | The i-th code is `i ^ (i >> 1)`. |
| Maximum XOR of Two Numbers in an Array | Build the answer from the highest bit down, with a set of prefixes or a binary trie. |
| Minimum One Bit Operations to Make Integers Zero | This is the reverse of Gray code: XOR n with all of its right shifts. |

</details>

---

← [Dynamic Programming](../12-dynamic-programming/12-dynamic-programming.md) | [Roadmap](../README.md)
