# 6. Linked Lists

In a linked list, each node only knows the next one. The questions test whether you can change pointers without losing the rest of the list. Drawing it on paper helps a lot.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Linked list traversal | Follow `next` until you reach `null`. |
| 2 | Pointer manipulation | Save the next node before you change a pointer. |
| 3 | Reversing a linked list | Turn each pointer around, one node at a time. |
| 4 | Slow and fast pointers | One pointer moves one step, the other two. |
| 5 | Cycle detection | If there is a loop, the fast pointer meets the slow one. |
| 6 | Finding the middle | When the fast pointer reaches the end, the slow one is in the middle. |
| 7 | Dummy node technique | Put a fake node in front, so the first node is not a special case. |
| 8 | Merging linked lists | Always attach the smaller of the two first nodes. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Node class

```js
class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}
```

### Reverse a list

```js
function reverseList(head) {
  let previous = null;
  let current = head;
  while (current) {
    const next = current.next;   // save it first
    current.next = previous;
    previous = current;
    current = next;
  }
  return previous;               // the new first node
}
```

### Middle and cycle with slow and fast

```js
function middleNode(head) {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
  }
  return slow;                   // the second middle if the length is even
}

function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}
```

### Merge with a dummy node

```js
function mergeLists(a, b) {
  const dummy = new ListNode();
  let tail = dummy;
  while (a && b) {
    if (a.val <= b.val) { tail.next = a; a = a.next; }
    else { tail.next = b; b = b.next; }
    tail = tail.next;
  }
  tail.next = a ?? b;
  return dummy.next;
}
```

### Watch out

- Before you read `node.next.next`, check that `node.next` exists.
- Compare nodes with `===`, not their values. Two nodes can hold the same number.
- Always test an empty list, one node, and two nodes.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Reverse Linked List](https://leetcode.com/problems/reverse-linked-list/)
- [ ] [Merge Two Sorted Lists](https://leetcode.com/problems/merge-two-sorted-lists/)
- [ ] [Linked List Cycle](https://leetcode.com/problems/linked-list-cycle/)
- [ ] [Middle of the Linked List](https://leetcode.com/problems/middle-of-the-linked-list/)

### 🟡 Medium

- [ ] [Remove Nth Node From End of List](https://leetcode.com/problems/remove-nth-node-from-end-of-list/)
- [ ] [Reorder List](https://leetcode.com/problems/reorder-list/)
- [ ] [Add Two Numbers](https://leetcode.com/problems/add-two-numbers/)
- [ ] [Copy List with Random Pointer](https://leetcode.com/problems/copy-list-with-random-pointer/)
- [ ] [Swap Nodes in Pairs](https://leetcode.com/problems/swap-nodes-in-pairs/)
- [ ] [Sort List](https://leetcode.com/problems/sort-list/)

### 🔴 Hard

- [ ] [Reverse Nodes in K-Group](https://leetcode.com/problems/reverse-nodes-in-k-group/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Reverse Linked List | Keep three references: previous, current, and next. |
| Merge Two Sorted Lists | Use a dummy node and attach what is left at the end. |
| Linked List Cycle | Use slow and fast pointers for O(1) space. |
| Middle of the Linked List | Use slow and fast pointers. |
| Remove Nth Node From End of List | Keep two pointers n nodes apart. A dummy node covers removing the first one. |
| Reorder List | Find the middle, reverse the second half, then merge both halves in turns. |
| Add Two Numbers | Add digit by digit and carry. Continue while a list or a carry is left. |
| Copy List with Random Pointer | Map each old node to its copy, then connect the copies in a second pass. |
| Swap Nodes in Pairs | Use a dummy node and reconnect three pointers per pair. |
| Sort List | Merge sort fits well: split at the middle, sort both halves, and merge. |
| Reverse Nodes in K-Group | Check that k nodes exist, reverse them, and connect the group on both sides. |

</details>

---

← [Searching](../05-searching/05-searching.md) | [Roadmap](../README.md) | [Stacks and Queues](../07-stacks-and-queues/07-stacks-and-queues.md) →
