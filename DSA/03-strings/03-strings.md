# 3. Strings

Most string questions are array questions with characters. In JavaScript, strings cannot be changed, so every edit creates a new string.

[← Roadmap](../README.md)

---

## Topics to learn

| # | Topic | In simple words |
| --- | --- | --- |
| 1 | Character frequency counting | Count letters with a `Map`, or with an array of 26 numbers. |
| 2 | Two pointers | Compare characters from both ends. |
| 3 | Sliding window | Find the longest or shortest part that follows a rule. |
| 4 | String parsing | Read character by character and handle each case in order. |
| 5 | Palindromes | Text that reads the same in both directions. Check from the ends, or expand from the middle. |
| 6 | Anagrams | Two words with exactly the same letter counts. |
| 7 | Substrings | A continuous part of a string. A subsequence may skip characters. |

---

## JavaScript templates

Understand these first, then write them from memory.

### Sliding window that grows and shrinks

```js
function longestUnique(s) {
  const lastSeen = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (lastSeen.has(ch)) left = Math.max(left, lastSeen.get(ch) + 1);
    lastSeen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}
```

### Expand around the middle

```js
function expand(s, left, right) {
  while (left >= 0 && right < s.length && s[left] === s[right]) {
    left--;
    right++;
  }
  return s.slice(left + 1, right);   // the longest palindrome from this middle
}
// call it with (i, i) for odd lengths and (i, i + 1) for even lengths
```

### Letter counts as an array

```js
function letterCounts(s) {
  const count = new Array(26).fill(0);
  for (const ch of s) count[ch.charCodeAt(0) - 97]++;   // 97 is "a"
  return count;
}
```

### Watch out

- `s[0] = "x"` does nothing. Use `const chars = [...s]`, change the array, and `join("")` at the end.
- `slice` copies characters, so using it inside a loop adds hidden work.
- Ask whether the input has only lowercase letters, or also spaces, capitals, and symbols.

---

## Problems

Solve them from top to bottom. Tick the box when you can solve one without help.

### 🟢 Easy

- [ ] [Valid Anagram](https://leetcode.com/problems/valid-anagram/)
- [ ] [Valid Palindrome](https://leetcode.com/problems/valid-palindrome/)
- [ ] [Longest Common Prefix](https://leetcode.com/problems/longest-common-prefix/)

### 🟡 Medium

- [ ] [Longest Substring Without Repeating Characters](https://leetcode.com/problems/longest-substring-without-repeating-characters/)
- [ ] [Group Anagrams](https://leetcode.com/problems/group-anagrams/) *(repeat from [Hashing](../02-hashing/02-hashing.md))*
- [ ] [Longest Repeating Character Replacement](https://leetcode.com/problems/longest-repeating-character-replacement/)
- [ ] [Longest Palindromic Substring](https://leetcode.com/problems/longest-palindromic-substring/)
- [ ] [Palindromic Substrings](https://leetcode.com/problems/palindromic-substrings/)
- [ ] [String to Integer (atoi)](https://leetcode.com/problems/string-to-integer-atoi/)
- [ ] [Edit Distance](https://leetcode.com/problems/edit-distance/)

### 🔴 Hard

- [ ] [Minimum Window Substring](https://leetcode.com/problems/minimum-window-substring/)

---

## Hints

Try each problem for 20 to 30 minutes before you open these.

<details>
<summary>Show hints</summary>

| Problem | Hint |
| --- | --- |
| Valid Anagram | Count letters up for one word and down for the other. Everything must end at zero. |
| Valid Palindrome | Use two pointers, and skip everything that is not a letter or digit. |
| Longest Common Prefix | Start with the first word and shorten it until every word begins with it. |
| Longest Substring Without Repeating Characters | Use a window. When a letter repeats, move the left side just past its last position. |
| Group Anagrams | Solve it again, this time with the letter counts as the key. |
| Longest Repeating Character Replacement | A window is valid when its length minus its most common letter is at most k. |
| Longest Palindromic Substring | Try every middle, both single letters and pairs, and expand. |
| Palindromic Substrings | Use the same expansion, but count every successful step. |
| String to Integer (atoi) | Go in order: spaces, sign, digits, stop. Limit the result to the 32-bit range. |
| Edit Distance | This is 2D dynamic programming: insert, delete, or replace. It is easier after section 12. |
| Minimum Window Substring | Grow the window until it contains everything, then shrink it while it is still valid. |

</details>

---

← [Hashing](../02-hashing/02-hashing.md) | [Roadmap](../README.md) | [Sorting](../04-sorting/04-sorting.md) →
