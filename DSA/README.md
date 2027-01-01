# DSA Roadmap

13 topics in learning order, with 144 problems (140 different ones, because a few appear in two topics on purpose). All code is in JavaScript.

Work from top to bottom. Each topic uses ideas from the ones before it. Treat every topic as a milestone, not as something you must finish in a fixed number of days.

## The path

| Done | # | Topic | 🟢 Easy | 🟡 Medium | 🔴 Hard | Total |
| --- | --- | --- | --- | --- | --- | --- |
| ⬜ | 1 | [Arrays](01-arrays/01-arrays.md) | 4 | 6 | 2 | 12 |
| ⬜ | 2 | [Hashing](02-hashing/02-hashing.md) | 5 | 7 | 2 | 14 |
| ⬜ | 3 | [Strings](03-strings/03-strings.md) | 3 | 7 | 1 | 11 |
| ⬜ | 4 | [Sorting](04-sorting/04-sorting.md) | 3 | 7 | 2 | 12 |
| ⬜ | 5 | [Searching](05-searching/05-searching.md) | 3 | 7 | 2 | 12 |
| ⬜ | 6 | [Linked Lists](06-linked-lists/06-linked-lists.md) | 4 | 6 | 1 | 11 |
| ⬜ | 7 | [Stacks and Queues](07-stacks-and-queues/07-stacks-and-queues.md) | 3 | 6 | 2 | 11 |
| ⬜ | 8 | [Recursion and Backtracking](08-recursion-and-backtracking/08-recursion-and-backtracking.md) | 0 | 3 | 0 | 3 |
| ⬜ | 9 | [Trees and Tries](09-trees-and-tries/09-trees-and-tries.md) | 5 | 6 | 2 | 13 |
| ⬜ | 10 | [Heaps](10-heaps/10-heaps.md) | 2 | 6 | 2 | 10 |
| ⬜ | 11 | [Graphs](11-graphs/11-graphs.md) | 2 | 8 | 2 | 12 |
| ⬜ | 12 | [Dynamic Programming](12-dynamic-programming/12-dynamic-programming.md) | 3 | 7 | 1 | 11 |
| ⬜ | 13 | [Bit Manipulation](13-bit-manipulation/13-bit-manipulation.md) | 5 | 5 | 2 | 12 |
| | | **All** | **42** | **81** | **21** | **144** |

Change ⬜ to ✅ when you finish a topic.

## What is in each file

1. **Topics to learn**, each explained in one simple sentence.
2. **JavaScript templates** for the main patterns.
3. **Problems** as a checklist, from easy to hard.
4. **Hints**, hidden until you open them.

## How to solve a problem

1. Read it and repeat it in your own words. Check the limits of the input.
2. Work through a small example by hand.
3. Describe the brute-force solution and its running time.
4. Ask what work is repeated, and which pattern removes it.
5. Write the code, then test it with an empty input, one element, and duplicates.
6. Say the final time and space complexity out loud.

## Study rules

- Don't skip Easy problems just because you can solve Medium ones.
- For each pattern, understand at least one brute-force and one optimized approach.
- Try a problem on your own before you look at hints or solutions.
- Come back to difficult problems after 2 to 3 days.
- In JavaScript, practise `Map`, `Set`, arrays, sorting comparators, recursion, and writing a priority queue.

## Which pattern fits?

| If the question says… | Think of… |
| --- | --- |
| Sorted array, find a value | [Binary search](05-searching/05-searching.md) |
| Find a pair in a sorted array | [Two pointers](01-arrays/01-arrays.md) |
| Longest or shortest substring or subarray | [Sliding window](03-strings/03-strings.md) |
| Subarray with a given sum | [Prefix sum with a map](02-hashing/02-hashing.md) |
| Seen before, count, or group | [Map or Set](02-hashing/02-hashing.md) |
| Next greater or smaller element | [Monotonic stack](07-stacks-and-queues/07-stacks-and-queues.md) |
| Top k, or kth largest | [Heap](10-heaps/10-heaps.md) |
| All combinations or orders | [Backtracking](08-recursion-and-backtracking/08-recursion-and-backtracking.md) |
| Fewest steps, all steps cost the same | [BFS](11-graphs/11-graphs.md) |
| Tasks that depend on each other | [Topological sort](11-graphs/11-graphs.md) |
| Number of ways, or best value with choices | [Dynamic programming](12-dynamic-programming/12-dynamic-programming.md) |
| Smallest value that still works | [Binary search on the answer](05-searching/05-searching.md) |

## Big-O in one table

| Complexity | Name | Typical example | Largest n that is usually fine |
| --- | --- | --- | --- |
| O(1) | Constant | Read from a `Map` | Any |
| O(log n) | Logarithmic | Binary search | Any |
| O(n) | Linear | One loop | 10⁷ |
| O(n log n) | | Sorting | 10⁶ |
| O(n²) | Quadratic | Two nested loops | 5,000 |
| O(2ⁿ) | Exponential | All subsets | 20 |
| O(n!) | Factorial | All permutations | 10 |

The limits are rough guides. They help you guess the expected solution from the input size.
