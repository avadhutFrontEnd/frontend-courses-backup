# 9. Trees and Tries

A tree question is usually one small question asked at every node: what do I need from my children, and what do I return to my parent? A trie is a tree of letters for fast prefix search.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Binary tree fundamentals | Each node has at most two children, `left` and `right`. |
| 2 | DFS | Go as deep as possible first, usually with recursion. |
| 3 | Preorder traversal | Node, left, right. Good for copying a tree. |
| 4 | Inorder traversal | Left, node, right. Gives sorted order in a binary search tree. |
| 5 | Postorder traversal | Left, right, node. Good when the parent needs results from its children. |
| 6 | BFS / level-order traversal | Visit level by level with a queue. |
| 7 | Tree height and depth | Height counts down to the deepest leaf. Depth counts up to the root. |
| 8 | Binary Search Trees | Everything on the left is smaller, and everything on the right is larger. |
| 9 | Lowest Common Ancestor | The deepest node that has both nodes below it, or is one of them. |
| 10 | Tree construction | Build a tree from its traversals. |
| 11 | Trie insertion | Follow the letters and create the missing nodes. |
| 12 | Prefix search | Follow the letters of the prefix. If you don't get stuck, it exists. |
| 13 | Word search using Trie | Walk through a grid and the trie at the same time, and stop when no word can match. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Tree node and DFS that returns a value

```js
class TreeNode {
  constructor(val = 0, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function maxDepth(node) {
  if (!node) return 0;
  return 1 + Math.max(maxDepth(node.left), maxDepth(node.right));
}
```

### Level order (BFS)

```js
function levelOrder(root) {
  const levels = [];
  let level = root ? [root] : [];
  while (level.length) {
    levels.push(level.map((node) => node.val));
    level = level.flatMap((node) => [node.left, node.right].filter(Boolean));
  }
  return levels;
}
```

### Check a binary search tree with limits

```js
function isValidBST(node, min = -Infinity, max = Infinity) {
  if (!node) return true;
  if (node.val <= min || node.val >= max) return false;
  return isValidBST(node.left, min, node.val) && isValidBST(node.right, node.val, max);
}
```

### Trie

```js
class Trie {
  root = { children: new Map(), isWord: false };

  insert(word) {
    let node = this.root;
    for (const ch of word) {
      if (!node.children.has(ch)) node.children.set(ch, { children: new Map(), isWord: false });
      node = node.children.get(ch);
    }
    node.isWord = true;
  }

  #find(text) {
    let node = this.root;
    for (const ch of text) {
      node = node.children.get(ch);
      if (!node) return null;
    }
    return node;
  }

  search(word) { return this.#find(word)?.isWord ?? false; }
  startsWith(prefix) { return this.#find(prefix) !== null; }
}
```

### Watch out

- Often the value you return is different from the answer you collect. In "diameter", you return the height but update the best path in an outer variable.
- For a binary search tree, comparing a node only with its direct children is not enough. Pass limits down.
- DFS uses memory for the height of the tree, BFS for its widest level.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Maximum Depth of Binary Tree](https://leetcode.com/problems/maximum-depth-of-binary-tree/)
- [ ] [Invert Binary Tree](https://leetcode.com/problems/invert-binary-tree/)
- [ ] [Same Tree](https://leetcode.com/problems/same-tree/)
- [ ] [Subtree of Another Tree](https://leetcode.com/problems/subtree-of-another-tree/)
- [ ] [Diameter of Binary Tree](https://leetcode.com/problems/diameter-of-binary-tree/)

### 🟡 Medium

- [ ] [Binary Tree Level Order Traversal](https://leetcode.com/problems/binary-tree-level-order-traversal/)
- [ ] [Validate Binary Search Tree](https://leetcode.com/problems/validate-binary-search-tree/)
- [ ] [Lowest Common Ancestor of a BST](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/)
- [ ] [Kth Smallest Element in a BST](https://leetcode.com/problems/kth-smallest-element-in-a-bst/)
- [ ] [Construct Binary Tree from Preorder and Inorder Traversal](https://leetcode.com/problems/construct-binary-tree-from-preorder-and-inorder-traversal/)
- [ ] [Implement Trie](https://leetcode.com/problems/implement-trie-prefix-tree/)

### 🔴 Hard

- [ ] [Binary Tree Maximum Path Sum](https://leetcode.com/problems/binary-tree-maximum-path-sum/)
- [ ] [Word Search II](https://leetcode.com/problems/word-search-ii/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Maximum Depth of Binary Tree | One plus the larger depth of the two children. |
| Invert Binary Tree | Swap the children at every node. |
| Same Tree | Both empty is equal. Only one empty is not. |
| Subtree of Another Tree | Use Same Tree at every node. |
| Diameter of Binary Tree | At each node, the path through it is left height plus right height. |
| Binary Tree Level Order Traversal | Process one complete level at a time. |
| Validate Binary Search Tree | Pass a minimum and a maximum down, or check that inorder is increasing. |
| Lowest Common Ancestor of a BST | Go left or right while both nodes are on the same side. Stop where they separate. |
| Kth Smallest Element in a BST | Inorder visits the values in sorted order. Stop at number k. |
| Construct Binary Tree from Preorder and Inorder Traversal | The first preorder value is the root. Its position in inorder splits left and right. Use a map for the positions. |
| Implement Trie | Mark the end of a word, so a prefix is not confused with a word. |
| Binary Tree Maximum Path Sum | Return the best single side, but update the answer with both sides. Ignore negative sides. |
| Word Search II | Put all words in a trie and search the grid once. Remove found words to save time. |

</details>

---

← [Recursion and Backtracking](../08-recursion-and-backtracking/08-recursion-and-backtracking.md) | [Roadmap](../README.md) | [Heaps](../10-heaps/10-heaps.md) →
