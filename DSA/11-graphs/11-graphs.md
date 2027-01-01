# 11. Graphs

A graph is a set of things and the connections between them. A grid is also a graph, because each cell is connected to its neighbours. Most questions are BFS or DFS with a list of visited nodes.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Graph fundamentals | Nodes and edges, which can have a direction or a weight. |
| 2 | Graph representation | How you store the connections in memory. |
| 3 | Adjacency matrix | A table of all pairs. Fast lookup, but O(V²) memory. |
| 4 | Adjacency list | A list of neighbours for each node. The usual choice. |
| 5 | BFS | Explore in circles. Finds the shortest path when all edges cost the same. |
| 6 | DFS | Follow one path to the end, then go back. |
| 7 | Connected components | Groups of nodes that can reach each other. |
| 8 | Cycle detection | Find out whether a path leads back to itself. |
| 9 | Topological sorting | An order in which every requirement comes first. |
| 10 | Multi-source BFS | Start from several nodes at the same time. |
| 11 | Union Find / Disjoint Set | Join groups and quickly check whether two nodes are in the same one. |
| 12 | Shortest path algorithms | BFS without weights, Dijkstra with weights that are not negative, Bellman-Ford with negative ones. |
| 13 | Dijkstra's Algorithm | Always continue from the closest node that is not finished, using a heap. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Build an adjacency list

```js
function buildGraph(n, edges) {
  const graph = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    graph[a].push(b);
    graph[b].push(a);   // remove this line for a directed graph
  }
  return graph;
}
```

### BFS: shortest number of steps

```js
function shortestSteps(graph, start, goal) {
  const visited = new Set([start]);
  let level = [start];
  let steps = 0;
  while (level.length) {
    const next = [];
    for (const node of level) {
      if (node === goal) return steps;
      for (const neighbour of graph[node]) {
        if (visited.has(neighbour)) continue;
        visited.add(neighbour);   // mark it when you add it, not later
        next.push(neighbour);
      }
    }
    level = next;
    steps++;
  }
  return -1;
}
```

### DFS on a grid

```js
function countIslands(grid) {
  const rows = grid.length;
  const cols = grid[0].length;

  function sink(r, c) {
    if (r < 0 || c < 0 || r >= rows || c >= cols || grid[r][c] !== "1") return;
    grid[r][c] = "0";             // visited (this changes the input)
    sink(r + 1, c);
    sink(r - 1, c);
    sink(r, c + 1);
    sink(r, c - 1);
  }

  let islands = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "1") {
        islands++;
        sink(r, c);
      }
    }
  }
  return islands;
}
```

### Topological sort

```js
function topologicalOrder(n, edges) {   // [a, b] means a comes before b
  const graph = Array.from({ length: n }, () => []);
  const waitingFor = new Array(n).fill(0);
  for (const [a, b] of edges) {
    graph[a].push(b);
    waitingFor[b]++;
  }

  const order = [];
  for (let i = 0; i < n; i++) if (waitingFor[i] === 0) order.push(i);
  for (let i = 0; i < order.length; i++) {        // order is also the queue
    for (const next of graph[order[i]]) {
      if (--waitingFor[next] === 0) order.push(next);
    }
  }
  return order.length === n ? order : [];         // empty means there is a cycle
}
```

### Union Find

```js
class UnionFind {
  constructor(n) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.groups = n;
  }

  find(x) {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];   // shorten the path
      x = this.parent[x];
    }
    return x;
  }

  union(a, b) {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return false;                // already connected
    this.parent[rootA] = rootB;
    this.groups--;
    return true;
  }
}
```

### Dijkstra (uses the Heap from section 10)

```js
function dijkstra(graph, start) {   // graph[node] = [[neighbour, cost], ...]
  const distance = new Array(graph.length).fill(Infinity);
  distance[start] = 0;
  const heap = new Heap((a, b) => a[0] - b[0]);
  heap.push([0, start]);

  while (heap.size) {
    const [cost, node] = heap.pop();
    if (cost > distance[node]) continue;              // an old entry
    for (const [neighbour, weight] of graph[node]) {
      const next = cost + weight;
      if (next < distance[neighbour]) {
        distance[neighbour] = next;
        heap.push([next, neighbour]);
      }
    }
  }
  return distance;
}
```

### Watch out

- Mark a node as visited when you add it to the queue. If you wait until you remove it, the same node is added many times.
- "Shortest" with equal costs means BFS. DFS finds a path, but not always the shortest.
- Check whether node numbers start at 0 or 1. Many LeetCode graphs start at 1.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Flood Fill](https://leetcode.com/problems/flood-fill/)
- [ ] [Find if Path Exists in Graph](https://leetcode.com/problems/find-if-path-exists-in-graph/)

### 🟡 Medium

- [ ] [Number of Islands](https://leetcode.com/problems/number-of-islands/)
- [ ] [Clone Graph](https://leetcode.com/problems/clone-graph/)
- [ ] [Rotting Oranges](https://leetcode.com/problems/rotting-oranges/)
- [ ] [Course Schedule](https://leetcode.com/problems/course-schedule/)
- [ ] [Pacific Atlantic Water Flow](https://leetcode.com/problems/pacific-atlantic-water-flow/)
- [ ] [Number of Connected Components in an Undirected Graph](https://leetcode.com/problems/number-of-connected-components-in-an-undirected-graph/) *(LeetCode Premium)*
- [ ] [Redundant Connection](https://leetcode.com/problems/redundant-connection/)
- [ ] [Network Delay Time](https://leetcode.com/problems/network-delay-time/)

### 🔴 Hard

- [ ] [Word Ladder](https://leetcode.com/problems/word-ladder/)
- [ ] [Swim in Rising Water](https://leetcode.com/problems/swim-in-rising-water/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Flood Fill | Use DFS from the start. If the colour is already right, stop, or you loop forever. |
| Find if Path Exists in Graph | Use BFS, DFS, or Union Find. Try all three. |
| Number of Islands | Each new piece of land starts a DFS that marks the whole island. |
| Clone Graph | Map each node to its copy before you visit its neighbours. |
| Rotting Oranges | Start BFS from all rotten oranges at once. Each level is one minute. |
| Course Schedule | You can finish everything only if there is no cycle. Use a topological sort. |
| Pacific Atlantic Water Flow | Go backwards: start at each ocean and climb up. The answer is where both meet. |
| Number of Connected Components in an Undirected Graph | Start with n groups and subtract one for every successful union. |
| Redundant Connection | The first edge whose two ends are already connected closes the cycle. |
| Network Delay Time | Run Dijkstra. The answer is the largest of the shortest distances. |
| Word Ladder | Words are nodes, and one changed letter is an edge. Use BFS with patterns like `h*t`. |
| Swim in Rising Water | Use Dijkstra where the cost of a path is its highest cell, or binary search the time. |

</details>

---

← [Heaps](../10-heaps/10-heaps.md) | [Roadmap](../README.md) | [Dynamic Programming](../12-dynamic-programming/12-dynamic-programming.md) →
