# 12. Dynamic Programming

Dynamic programming is recursion that remembers its results. If the same smaller question appears again and again, solve it once and store the answer.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Recursion and overlapping subproblems | The same call happens many times. That is the sign for DP. |
| 2 | Optimal substructure | The best answer can be built from the best answers of smaller parts. |
| 3 | Memoization (Top-down DP) | Write the recursion and store each result. |
| 4 | Tabulation (Bottom-up DP) | Fill a table from the smallest case upwards. |
| 5 | Space optimization | Keep only the last row or the last values. |
| 6 | 1D DP | One changing value, such as an index or an amount. |
| 7 | 2D DP | Two changing values, such as positions in two strings. |
| 8 | Knapsack patterns | Take an item or skip it, with a limited capacity. |
| 9 | Subsequences | Choose items in order, and gaps are allowed. |
| 10 | State transitions | The formula that connects one state to smaller ones. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Three steps for one problem (climbing stairs)

```js
// 1. Plain recursion: correct, but O(2^n)
const climbSlow = (n) => (n <= 2 ? n : climbSlow(n - 1) + climbSlow(n - 2));

// 2. Memoization: every n is solved once, O(n)
function climbMemo(n, memo = new Map()) {
  if (n <= 2) return n;
  if (!memo.has(n)) memo.set(n, climbMemo(n - 1, memo) + climbMemo(n - 2, memo));
  return memo.get(n);
}

// 3. Bottom-up with two variables: O(n) time, O(1) space
function climb(n) {
  let previous = 1;
  let current = 1;
  for (let i = 2; i <= n; i++) [previous, current] = [current, previous + current];
  return current;
}
```

### Fewest coins (items can be reused)

```js
function fewestCoins(coins, amount) {
  const best = new Array(amount + 1).fill(Infinity);
  best[0] = 0;
  for (let value = 1; value <= amount; value++) {
    for (const coin of coins) {
      if (coin <= value) best[value] = Math.min(best[value], best[value - coin] + 1);
    }
  }
  return best[amount] === Infinity ? -1 : best[amount];
}
```

### 0/1 knapsack (each item once)

```js
function canReach(nums, target) {
  const reachable = new Array(target + 1).fill(false);
  reachable[0] = true;
  for (const n of nums) {
    for (let sum = target; sum >= n; sum--) {   // backwards, so n is used only once
      if (reachable[sum - n]) reachable[sum] = true;
    }
  }
  return reachable[target];
}
```

### 2D DP on two strings

```js
function lcsLength(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}
```

### Watch out

- Before you write code, say in one sentence what `dp[i]` means. If you can't, the solution is not clear yet.
- Follow the same order every time: recursion, memoization, table, less space.
- Don't use `if (memo[n])` to check for a stored result, because `0` and `false` are valid results. Use `has` or compare with `undefined`.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Climbing Stairs](https://leetcode.com/problems/climbing-stairs/)
- [ ] [Fibonacci Number](https://leetcode.com/problems/fibonacci-number/)
- [ ] [Min Cost Climbing Stairs](https://leetcode.com/problems/min-cost-climbing-stairs/)

### 🟡 Medium

- [ ] [House Robber](https://leetcode.com/problems/house-robber/)
- [ ] [House Robber II](https://leetcode.com/problems/house-robber-ii/)
- [ ] [Coin Change](https://leetcode.com/problems/coin-change/)
- [ ] [Unique Paths](https://leetcode.com/problems/unique-paths/)
- [ ] [Longest Increasing Subsequence](https://leetcode.com/problems/longest-increasing-subsequence/)
- [ ] [Longest Common Subsequence](https://leetcode.com/problems/longest-common-subsequence/)
- [ ] [Partition Equal Subset Sum](https://leetcode.com/problems/partition-equal-subset-sum/)

### 🔴 Hard

- [ ] [Burst Balloons](https://leetcode.com/problems/burst-balloons/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Climbing Stairs | You reach step n from n - 1 or n - 2. |
| Fibonacci Number | Solve it in all three ways to feel the difference. |
| Min Cost Climbing Stairs | The cost to reach a step is the cheaper of the two ways to get there. |
| House Robber | At each house, either skip it, or rob it and add the best result from two houses back. |
| House Robber II | The first and last house are neighbours. Solve it once without the first and once without the last. |
| Coin Change | For each amount, try every coin as the last one. |
| Unique Paths | You reach a cell only from above or from the left. |
| Longest Increasing Subsequence | O(n²): look at all smaller earlier values. O(n log n): keep the smallest ending for each length and use binary search. |
| Longest Common Subsequence | If the letters match, move in both strings. If not, take the better of skipping one. |
| Partition Equal Subset Sum | Can some numbers reach half of the total? An odd total is impossible. |
| Burst Balloons | Think about which balloon bursts last in a range, not first. |

</details>

---

← [Graphs](../11-graphs/11-graphs.md) | [Roadmap](../README.md) | [Bit Manipulation](../13-bit-manipulation/13-bit-manipulation.md) →
