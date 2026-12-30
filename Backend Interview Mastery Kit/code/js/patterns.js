// #region validParentheses
export function isBalanced(str) {
  const closing = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const char of str) {
    if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (closing[char] && stack.pop() !== closing[char]) return false;
  }
  return stack.length === 0;
}
// #endregion

// #region binarySearch
export function binarySearch(sorted, target) {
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
// #endregion

// #region maxSubarray
// Kadane: at each item, either extend the previous run or start again
export function maxSubarray(nums) {
  let current = nums[0];
  let best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    current = Math.max(nums[i], current + nums[i]);
    best = Math.max(best, current);
  }
  return best;
}
// #endregion

// #region maxProfit
export function maxProfit(prices) {
  let lowest = Infinity;
  let profit = 0;
  for (const price of prices) {
    lowest = Math.min(lowest, price);
    profit = Math.max(profit, price - lowest);
  }
  return profit;
}
// #endregion

// #region mergeIntervals
export function mergeIntervals(intervals) {
  const sorted = intervals.map((i) => [...i]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
    else merged.push(interval);
  }
  return merged;
}
// #endregion

// #region productExceptSelf
export function productExceptSelf(nums) {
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
// #endregion

// #region moveZeroes
export function moveZeroes(nums) {
  let write = 0;
  for (let read = 0; read < nums.length; read++) {
    if (nums[read] !== 0) {
      [nums[write], nums[read]] = [nums[read], nums[write]];
      write++;
    }
  }
  return nums;
}
// #endregion

// #region topK
// Bucket by count: O(n), no sort
export function topKFrequent(items, k) {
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
// #endregion

// #region chunk
export function chunk(arr, size) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size must be a positive integer');
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}
// #endregion

// #region linkedList
export function reverseList(head) {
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
export function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast?.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}
// #endregion

// #region buildTree
// Flat rows from a database (id, parentId) to a nested tree, in O(n)
export function buildTree(rows) {
  const byId = new Map(rows.map((row) => [row.id, { ...row, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    const parent = byId.get(node.parentId);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}
// #endregion

// #region treeTraversal
export function bfs(root) { // level by level, uses a queue
  const order = [];
  const queue = root ? [root] : [];
  for (let i = 0; i < queue.length; i++) { // an index avoids the slow queue.shift()
    order.push(queue[i].id);
    queue.push(...(queue[i].children ?? []));
  }
  return order;
}

export function dfs(root, order = []) { // go deep first, uses the call stack
  if (!root) return order;
  order.push(root.id);
  for (const child of root.children ?? []) dfs(child, order);
  return order;
}
// #endregion

// #region topologicalSort
// "Which order can I run these jobs in?" deps: { deploy: ['build'], build: ['install'] }
export function topologicalSort(deps) {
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
// #endregion

// #region numberOfIslands
export function numberOfIslands(grid) {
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
// #endregion

// #region climbStairs
export function climbStairs(n) { // ways to climb n steps, taking 1 or 2 at a time
  let previous = 1;
  let current = 1;
  for (let i = 2; i <= n; i++) [previous, current] = [current, previous + current];
  return current;
}
// #endregion
