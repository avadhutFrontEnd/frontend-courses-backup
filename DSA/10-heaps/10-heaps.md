# 10. Heaps

A heap always gives you the smallest or largest item quickly. Adding and removing take O(log n), and looking at the top takes O(1).

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Min heap | The smallest item is on top. |
| 2 | Max heap | The largest item is on top. |
| 3 | Heap insertion and deletion | Add at the end and move up. Remove the top, move the last item there, and move it down. |
| 4 | Top K elements | Keep a heap of size k, and remove the weakest item when it grows. |
| 5 | Kth largest / smallest | The top of a heap of size k is the answer. |
| 6 | Running median | Keep the smaller half and the larger half in two heaps. |
| 7 | Merging sorted data | Keep the first item of every list in the heap. |
| 8 | Two-heap pattern | A max heap for the lower half and a min heap for the upper half. |
| 9 | Priority queues | A queue in which the most important item leaves first. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Heap with a comparator

```js
class Heap {
  #items = [];
  #compare;

  constructor(compare = (a, b) => a - b) {   // min heap by default
    this.#compare = compare;
  }

  get size() { return this.#items.length; }
  peek() { return this.#items[0]; }

  push(value) {
    const items = this.#items;
    items.push(value);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.#compare(items[i], items[parent]) >= 0) break;
      [items[i], items[parent]] = [items[parent], items[i]];
      i = parent;
    }
  }

  pop() {
    const items = this.#items;
    if (items.length <= 1) return items.pop();
    const top = items[0];
    items[0] = items.pop();
    let i = 0;
    while (true) {
      let best = i;
      for (const child of [2 * i + 1, 2 * i + 2]) {
        if (child < items.length && this.#compare(items[child], items[best]) < 0) best = child;
      }
      if (best === i) return top;
      [items[i], items[best]] = [items[best], items[i]];
      i = best;
    }
  }
}

// const maxHeap = new Heap((a, b) => b - a);
// const byDistance = new Heap((a, b) => a.distance - b.distance);
```

### Kth largest with a heap of size k

```js
function kthLargest(nums, k) {
  const heap = new Heap();          // min heap
  for (const n of nums) {
    heap.push(n);
    if (heap.size > k) heap.pop();  // drop the smallest
  }
  return heap.peek();
}
```

### Watch out

- JavaScript has no built-in heap. Learn to write the class above, because an interviewer may ask for it.
- It sounds backwards, but the k largest items need a **min** heap, because you remove the smallest of them.
- If you need everything in order, sorting is simpler. A heap is better when k is small or the data keeps arriving.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Last Stone Weight](https://leetcode.com/problems/last-stone-weight/)
- [ ] [Kth Largest Element in a Stream](https://leetcode.com/problems/kth-largest-element-in-a-stream/)

### 🟡 Medium

- [ ] [Kth Largest Element in an Array](https://leetcode.com/problems/kth-largest-element-in-an-array/)
- [ ] [Top K Frequent Elements](https://leetcode.com/problems/top-k-frequent-elements/)
- [ ] [K Closest Points to Origin](https://leetcode.com/problems/k-closest-points-to-origin/)
- [ ] [Task Scheduler](https://leetcode.com/problems/task-scheduler/)
- [ ] [Reorganize String](https://leetcode.com/problems/reorganize-string/)
- [ ] [Find K Pairs with Smallest Sums](https://leetcode.com/problems/find-k-pairs-with-smallest-sums/)

### 🔴 Hard

- [ ] [Find Median from Data Stream](https://leetcode.com/problems/find-median-from-data-stream/)
- [ ] [Merge K Sorted Lists](https://leetcode.com/problems/merge-k-sorted-lists/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Last Stone Weight | Use a max heap. Take two stones and put the difference back. |
| Kth Largest Element in a Stream | Keep a min heap of size k. |
| Kth Largest Element in an Array | Use a heap of size k, or quickselect for O(n) on average. |
| Top K Frequent Elements | Count first. Then use a heap, or buckets by frequency for O(n). |
| K Closest Points to Origin | Compare squared distances. You don't need the square root. |
| Task Scheduler | The most frequent task decides the number of gaps. Either simulate with a heap or use the formula. |
| Reorganize String | Always place the most common letter that is not the previous one. |
| Find K Pairs with Smallest Sums | Start with the first partner for each number, and add only the next pair after a pop. |
| Find Median from Data Stream | Use two heaps whose sizes differ by at most one. |
| Merge K Sorted Lists | Keep one node per list in a min heap, or merge the lists in pairs. |

</details>

---

← [Trees and Tries](../09-trees-and-tries/09-trees-and-tries.md) | [Roadmap](../README.md) | [Graphs](../11-graphs/11-graphs.md) →
