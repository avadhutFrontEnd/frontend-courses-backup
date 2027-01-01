# 7. Stacks and Queues

A stack gives back the newest item first. A queue gives back the oldest first. The monotonic stack is the pattern here that appears most often in interviews.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Stack operations (LIFO) | `push` and `pop` at the end of an array, both O(1). |
| 2 | Queue operations (FIFO) | Add at the end and take from the front. |
| 3 | Parentheses matching | Every closing bracket must match the latest open one. |
| 4 | Monotonic stack | Keep the stack sorted, so each item finds its next greater or smaller neighbour. |
| 5 | Expression evaluation | Keep numbers on a stack and apply each operator to the top two. |
| 6 | BFS queues | Process nodes level by level. |
| 7 | Min/max tracking | Store the current minimum together with each item. |
| 8 | Monotonic deque | Keep only useful candidates for the maximum of a moving window. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Monotonic stack: next greater element

```js
function nextGreater(nums) {
  const result = new Array(nums.length).fill(-1);
  const stack = [];   // indexes that are still waiting for an answer
  for (let i = 0; i < nums.length; i++) {
    while (stack.length && nums[stack.at(-1)] < nums[i]) {
      result[stack.pop()] = nums[i];
    }
    stack.push(i);
  }
  return result;
}
```

### Queue without slow shift()

```js
class Queue {
  #items = [];
  #head = 0;
  enqueue(value) { this.#items.push(value); }
  dequeue() {
    if (this.size === 0) return undefined;
    const value = this.#items[this.#head++];
    if (this.#head * 2 > this.#items.length) {   // remove the used half
      this.#items = this.#items.slice(this.#head);
      this.#head = 0;
    }
    return value;
  }
  get size() { return this.#items.length - this.#head; }
}
```

### Matching brackets

```js
function isBalanced(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of s) {
    if (!(ch in pairs)) stack.push(ch);
    else if (stack.pop() !== pairs[ch]) return false;
  }
  return stack.length === 0;
}
```

### Watch out

- Every index enters and leaves a monotonic stack at most once, so the total is O(n) even with a `while` inside a `for`.
- Store indexes, not values. You can always look up the value, but not the other way round.
- `array.shift()` is O(n). In a large BFS, use an index or the queue above.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Valid Parentheses](https://leetcode.com/problems/valid-parentheses/)
- [ ] [Implement Queue Using Stacks](https://leetcode.com/problems/implement-queue-using-stacks/)
- [ ] [Implement Stack Using Queues](https://leetcode.com/problems/implement-stack-using-queues/)

### 🟡 Medium

- [ ] [Min Stack](https://leetcode.com/problems/min-stack/)
- [ ] [Evaluate Reverse Polish Notation](https://leetcode.com/problems/evaluate-reverse-polish-notation/)
- [ ] [Daily Temperatures](https://leetcode.com/problems/daily-temperatures/)
- [ ] [Decode String](https://leetcode.com/problems/decode-string/)
- [ ] [Asteroid Collision](https://leetcode.com/problems/asteroid-collision/)
- [ ] [Car Fleet](https://leetcode.com/problems/car-fleet/)

### 🔴 Hard

- [ ] [Largest Rectangle in Histogram](https://leetcode.com/problems/largest-rectangle-in-histogram/)
- [ ] [Sliding Window Maximum](https://leetcode.com/problems/sliding-window-maximum/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Valid Parentheses | Push open brackets. The stack must be empty at the end. |
| Implement Queue Using Stacks | Use one stack for input and one for output. Move items only when the output is empty. |
| Implement Stack Using Queues | After adding an item, rotate the queue so that the new one is in front. |
| Min Stack | Save the minimum so far next to every item. |
| Evaluate Reverse Polish Notation | The second number you pop is the left one. Use `Math.trunc` for division. |
| Daily Temperatures | Use a monotonic stack of days that wait for a warmer one. |
| Decode String | At `[`, save the text and the number so far. At `]`, combine them. |
| Asteroid Collision | Only a right-moving asteroid on the stack and a left-moving new one can collide. |
| Car Fleet | Sort by position and start with the car closest to the target. Compare arrival times. |
| Largest Rectangle in Histogram | Use an increasing stack. When a bar is popped, you know how far it could stretch on both sides. |
| Sliding Window Maximum | Keep indexes in a deque from large to small. Remove those that left the window. |

</details>

---

← [Linked Lists](../06-linked-lists/06-linked-lists.md) | [Roadmap](../README.md) | [Recursion and Backtracking](../08-recursion-and-backtracking/08-recursion-and-backtracking.md) →
