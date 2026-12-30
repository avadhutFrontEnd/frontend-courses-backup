# 04. Common algorithm patterns

Your list covers arrays and strings. Medium-level rounds also use the patterns below. Learn the **pattern**, not each answer. For more practice, see the DSA chapters 55 to 71 in the [Frontend System Design Kit](../Frontend%20System%20Design%20Kit/60-two-pointer.md).

| If you see | Think of |
|---|---|
| Matching pairs, undo, nested things | Stack |
| Sorted input, "find" | Binary search |
| Best run of neighbours | Running total (Kadane) |
| Overlapping times | Sort by start, then merge |
| Parent and child rows | Map by id |
| Order with dependencies | Topological sort |
| Grid or network | BFS or DFS with a visited set |
| "How many ways" | Dynamic programming |

---

## 1. Balanced brackets (stack)

`"{[()]}"` is valid, `"(]"` is not. Push opening brackets. A closing bracket must match the last opened one.

<!-- code: js/patterns.js#validParentheses -->
```js
function isBalanced(str) {
  const closing = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const char of str) {
    if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (closing[char] && stack.pop() !== closing[char]) return false;
  }
  return stack.length === 0;
}
```

O(n) time and space. Do not forget the last check: `"("` leaves something on the stack.

## 2. Binary search

<!-- code: js/patterns.js#binarySearch -->
```js
function binarySearch(sorted, target) {
  let low = 0;
  let high = sorted.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (sorted[mid] === target) return mid;
    if (sorted[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}
```

O(log n). A million items need about 20 steps. The array must be sorted. This is also how a database index finds a row, only with a wider tree.

## 3. Maximum subarray (Kadane)

`[-2, 1, -3, 4, -1, 2, 1, -5, 4]` gives `6`, from `4, -1, 2, 1`.

<!-- code: js/patterns.js#maxSubarray -->
```js
// Kadane: at each item, either extend the previous run or start again
function maxSubarray(nums) {
  let current = nums[0];
  let best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    current = Math.max(nums[i], current + nums[i]);
    best = Math.max(best, current);
  }
  return best;
}
```

O(n) time, O(1) space. If the running sum is worse than the item alone, start again at the item.

## 4. Best time to buy and sell

<!-- code: js/patterns.js#maxProfit -->
```js
function maxProfit(prices) {
  let lowest = Infinity;
  let profit = 0;
  for (const price of prices) {
    lowest = Math.min(lowest, price);
    profit = Math.max(profit, price - lowest);
  }
  return profit;
}
```

One pass: remember the lowest price so far, and check today's profit against it.

## 5. Merge intervals

`[[1,3],[2,6],[8,10]]` gives `[[1,6],[8,10]]`. Common for calendars and bookings.

<!-- code: js/patterns.js#mergeIntervals -->
```js
function mergeIntervals(intervals) {
  const sorted = intervals.map((i) => [...i]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
    else merged.push(interval);
  }
  return merged;
}
```

O(n log n) because of the sort. Use `Math.max` for the end, since one interval may sit fully inside another.

## 6. Product of all other items, without division

<!-- code: js/patterns.js#productExceptSelf -->
```js
function productExceptSelf(nums) {
  const result = new Array(nums.length).fill(1);
  let left = 1;
  for (let i = 0; i < nums.length; i++) {
    result[i] = left;
    left *= nums[i];
  }
  let right = 1;
  for (let i = nums.length - 1; i >= 0; i--) {
    result[i] *= right;
    right *= nums[i];
  }
  return result;
}
```

First pass stores the product of everything to the left. The second pass multiplies by everything to the right. O(n) time.

## 7. Move zeroes to the end, in place

<!-- code: js/patterns.js#moveZeroes -->
```js
function moveZeroes(nums) {
  let write = 0;
  for (let read = 0; read < nums.length; read++) {
    if (nums[read] !== 0) {
      [nums[write], nums[read]] = [nums[read], nums[write]];
      write++;
    }
  }
  return nums;
}
```

## 8. Top K frequent

<!-- code: js/patterns.js#topK -->
```js
// Bucket by count: O(n), no sort
function topKFrequent(items, k) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  const buckets = [];
  for (const [item, count] of counts) (buckets[count] ??= []).push(item);
  const result = [];
  for (let count = buckets.length - 1; count > 0 && result.length < k; count--) {
    if (buckets[count]) result.push(...buckets[count]);
  }
  return result.slice(0, k);
}
```

An item can appear at most n times, so use the count as the index of a bucket. O(n), with no sort.

## 9. Chunk an array

<!-- code: js/patterns.js#chunk -->
```js
function chunk(arr, size) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size must be a positive integer');
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}
```

You will use this in real work for batch inserts and API limits.

## 10. Linked list: reverse, and find a cycle

<!-- code: js/patterns.js#linkedList -->
```js
function reverseList(head) {
  let previous = null;
  let current = head;
  while (current) {
    const next = current.next; // save it before we overwrite the link
    current.next = previous;
    previous = current;
    current = next;
  }
  return previous;
}

// Floyd: the fast pointer catches the slow one only if there is a loop
function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast?.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}
```

Reverse needs three pointers: previous, current and next. Save `next` before you change the link, or the rest of the list is lost.

## 11. Flat rows to a tree

Very common in full-stack interviews: comments, menus, folders, categories.

<!-- code: js/patterns.js#buildTree -->
```js
// Flat rows from a database (id, parentId) to a nested tree, in O(n)
function buildTree(rows) {
  const byId = new Map(rows.map((row) => [row.id, { ...row, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = byId.get(node.parentId);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}
```

O(n), because parents are found with a map. A nested `filter` for each node would be O(n²).

## 12. Tree traversal: BFS and DFS

<!-- code: js/patterns.js#treeTraversal -->
```js
function bfs(root) { // level by level, uses a queue
  const order = [];
  const queue = root ? [root] : [];
  for (let i = 0; i < queue.length; i++) { // an index avoids the slow queue.shift()
    order.push(queue[i].id);
    queue.push(...(queue[i].children ?? []));
  }
  return order;
}

function dfs(root, order = []) { // go deep first, uses the call stack
  if (!root) return order;
  order.push(root.id);
  for (const child of root.children ?? []) dfs(child, order);
  return order;
}
```

BFS uses a queue and finds the shortest path when all steps cost the same. DFS goes deep first and is shorter to write.

## 13. Topological sort

<!-- code: js/patterns.js#topologicalSort -->
```js
// "Which order can I run these jobs in?" deps: { deploy: ['build'], build: ['install'] }
function topologicalSort(deps) {
  const order = [];
  const state = new Map(); // undefined = new, 1 = in progress, 2 = done
  const visit = (node) => {
    if (state.get(node) === 2) return;
    if (state.get(node) === 1) throw new Error(`Cycle at ${node}`);
    state.set(node, 1);
    for (const dep of deps[node] ?? []) visit(dep);
    state.set(node, 2);
    order.push(node);
  };
  Object.keys(deps).forEach(visit);
  return order;
}
```

This is how build tools and migration runners choose an order. If a node is "in progress" when we reach it again, there is a cycle.

## 14. Number of islands (grid)

<!-- code: js/patterns.js#numberOfIslands -->
```js
function numberOfIslands(grid) {
  const seen = grid.map((row) => row.map(() => false));
  let count = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] !== 1 || seen[r][c]) continue;
      count++;
      const stack = [[r, c]];
      seen[r][c] = true;
      while (stack.length) {
        const [y, x] = stack.pop();
        for (const [ny, nx] of [[y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]]) {
          if (grid[ny]?.[nx] === 1 && !seen[ny][nx]) {
            seen[ny][nx] = true;
            stack.push([ny, nx]);
          }
        }
      }
    }
  }
  return count;
}
```

O(rows × columns). Each cell is visited once.

## 15. Climbing stairs (dynamic programming)

<!-- code: js/patterns.js#climbStairs -->
```js
function climbStairs(n) { // ways to climb n steps, taking 1 or 2 at a time
  let previous = 1;
  let current = 1;
  for (let i = 2; i <= n; i++) [previous, current] = [current, previous + current];
  return current;
}
```

To reach step n, you came from step n-1 or n-2, so `ways(n) = ways(n-1) + ways(n-2)`. We need only the last two values, so space is O(1). Plain recursion repeats the same work and is O(2ⁿ).
