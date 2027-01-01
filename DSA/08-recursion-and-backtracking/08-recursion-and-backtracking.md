# 8. Recursion and Backtracking

Recursion solves a problem by solving a smaller version of it. Backtracking adds one idea: make a choice, explore it, then undo it and try the next one.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Understanding recursion | A function that calls itself with a smaller input. |
| 2 | Base cases and recursive calls | The base case stops. The recursive call must move towards it. |
| 3 | Recursion tree | A drawing of all calls. It shows you the running time. |
| 4 | Backtracking | Choose, explore, undo. |
| 5 | Subsets | For every item, take it or leave it. There are 2ⁿ results. |
| 6 | Permutations | All orders. There are n! results. |
| 7 | Combinations | Selections in which the order does not matter. |
| 8 | Decision trees | Each level is one decision, and each leaf is one result. |
| 9 | Pruning unnecessary branches | Stop early when a branch can no longer work. |

---

## JavaScript templates

Understand these first, then write them from memory.

### The backtracking template (subsets)

```js
function subsets(nums) {
  const result = [];
  const path = [];

  function explore(start) {
    result.push([...path]);          // save a copy, not the array itself
    for (let i = start; i < nums.length; i++) {
      path.push(nums[i]);            // choose
      explore(i + 1);                // explore
      path.pop();                    // undo
    }
  }

  explore(0);
  return result;
}
```

### Permutations

```js
function permutations(nums) {
  const result = [];
  const path = [];
  const used = new Array(nums.length).fill(false);

  function explore() {
    if (path.length === nums.length) {
      result.push([...path]);
      return;
    }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(nums[i]);
      explore();
      path.pop();
      used[i] = false;
    }
  }

  explore();
  return result;
}
```

### Watch out

- Forgetting the copy is the most common bug. `result.push(path)` saves the same array many times, and it is empty at the end.
- JavaScript can go roughly ten thousand calls deep, then it throws "Maximum call stack size exceeded". For very deep input, use a loop with your own stack.
- Before you write code, answer three questions: what is one choice, when do I stop, and what must I undo?

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟡 Medium

- [ ] [Subsets](https://leetcode.com/problems/subsets/)
- [ ] [Permutations](https://leetcode.com/problems/permutations/)
- [ ] [Combination Sum](https://leetcode.com/problems/combination-sum/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Subsets | Every node of the decision tree is a result, not only the leaves. |
| Permutations | Track which items are already used. |
| Combination Sum | You may reuse a number, so continue from `i` and not from `i + 1`. Sort first, so you can stop early. |

</details>

---

← [Stacks and Queues](../07-stacks-and-queues/07-stacks-and-queues.md) | [Roadmap](../README.md) | [Trees and Tries](../09-trees-and-tries/09-trees-and-tries.md) →
