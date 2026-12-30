# 02. JavaScript coding: strings

Strings cannot be changed in place in JavaScript. Every edit makes a new string. When you need many edits, work on an array of characters and `join` at the end.

---

## 1. Reverse a string without `reverse()`

<!-- code: js/strings.js#reverseString -->
```js
function reverseString(str) {
  let result = '';
  for (const char of str) result = char + result; // for...of walks code points, so simple emoji survive
  return result;
}

// Two pointers on an array of characters: the version to give for "in place"
function reverseStringTwoPointers(str) {
  const chars = [...str];
  let left = 0;
  let right = chars.length - 1;
  while (left < right) {
    [chars[left], chars[right]] = [chars[right], chars[left]];
    left++;
    right--;
  }
  return chars.join('');
}
```

**Complexity:** O(n) time, O(n) space.

**Follow-up:** *Why `for...of` or `[...str]` and not `str[i]`?* An emoji such as 😀 takes two positions in a string. Reversing by index splits it into two broken characters. `for...of` walks whole code points. Some emoji joined from several parts (family, flags) still need `Intl.Segmenter`.

## 2. Palindrome

**Example:** `"A man, a plan, a canal: Panama"` is a palindrome.

<!-- code: js/strings.js#isPalindrome -->
```js
function isPalindrome(str) {
  const s = str.toLowerCase().replace(/[^a-z0-9]/g, ''); // "A man, a plan..." style input
  let left = 0;
  let right = s.length - 1;
  while (left < right) {
    if (s[left++] !== s[right--]) return false;
  }
  return true;
}
```

**Complexity:** O(n) time. Two pointers stop at the first difference, which is better than reversing the whole string. The cleaned copy uses O(n) space. To avoid it, skip non-letters inside the loop.

**Follow-up:** *May I remove one character?* At the first mismatch, check if the rest is a palindrome after skipping the left character or the right one.

## 3. First non-repeating character

**Example:** `"swiss"` gives `"w"`

**Idea:** two passes. First count, then return the first character whose count is 1.

<!-- code: js/strings.js#firstNonRepeating -->
```js
function firstNonRepeating(str) {
  const counts = new Map();
  for (const char of str) counts.set(char, (counts.get(char) ?? 0) + 1);
  for (const char of str) if (counts.get(char) === 1) return char;
  return null;
}
```

**Complexity:** O(n) time. Space is O(k) for k different characters.

**Trap:** `str.indexOf(c) === str.lastIndexOf(c)` in a loop is short but O(n²).

## 4. Duplicate characters

<!-- code: js/strings.js#duplicateCharacters -->
```js
function duplicateCharacters(str) {
  const counts = new Map();
  for (const char of str) counts.set(char, (counts.get(char) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([char]) => char);
}
```

`"programming"` gives `['r', 'g', 'm']`. A `Map` remembers insertion order, so the result follows the order of first appearance.

## 5. Anagrams

**Example:** `"listen"` and `"silent"`

**Idea:** count the letters of the first word, then subtract with the second. If a letter is missing, stop.

<!-- code: js/strings.js#isAnagram -->
```js
function isAnagram(a, b) {
  if (a.length !== b.length) return false;
  const counts = new Map();
  for (const char of a) counts.set(char, (counts.get(char) ?? 0) + 1);
  for (const char of b) {
    const left = counts.get(char) ?? 0;
    if (left === 0) return false;
    counts.set(char, left - 1);
  }
  return true;
}

// Follow-up: group anagrams together
function groupAnagrams(words) {
  const groups = new Map();
  for (const word of words) {
    const key = [...word].sort().join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  return [...groups.values()];
}
```

**Complexity:** O(n). The short answer, sorting both and comparing, is O(n log n). Give the short one first, then improve it.

**Group anagrams:** sorted letters make a shared key, so `eat`, `tea` and `ate` all go under `aet`.

## 6. Longest substring without repeating characters

The most asked string question at this level. It tests the **sliding window** pattern.

**Example:** `"abcabcbb"` gives `"abc"`

**Idea:** keep a window with no repeats. Move `end` forward one step at a time. When the new character is already inside the window, move `start` to just after its earlier position.

<!-- code: js/strings.js#longestUniqueSubstring -->
```js
function longestUniqueSubstring(str) {
  const lastSeen = new Map();
  let start = 0;
  let bestStart = 0;
  let bestLength = 0;
  for (let end = 0; end < str.length; end++) {
    const char = str[end];
    if (lastSeen.has(char) && lastSeen.get(char) >= start) {
      start = lastSeen.get(char) + 1; // jump past the earlier copy
    }
    lastSeen.set(char, end);
    if (end - start + 1 > bestLength) {
      bestLength = end - start + 1;
      bestStart = start;
    }
  }
  return str.slice(bestStart, bestStart + bestLength);
}
```

**Dry run with `"abba"`**

| end | char | last seen | start | window |
|---|---|---|---|---|
| 0 | a | none | 0 | a |
| 1 | b | none | 0 | ab |
| 2 | b | 1, inside the window | 2 | b |
| 3 | a | 0, **before** the window | 2 | ba |

The last row is the famous bug. Without the check `lastSeen.get(char) >= start`, start would jump back to 1.

**Complexity:** O(n) time, because each pointer only moves forward.

## 7. Word and character count

<!-- code: js/strings.js#wordAndCharCount -->
```js
function wordAndCharCount(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const wordFrequency = {};
  for (const word of words) {
    wordFrequency[word] = Object.hasOwn(wordFrequency, word) ? wordFrequency[word] + 1 : 1;
  }
  const charFrequency = {};
  for (const char of text.replace(/\s/g, '')) charFrequency[char] = (charFrequency[char] ?? 0) + 1;
  return { wordCount: words.length, wordFrequency, charFrequency };
}
```

`text.split(' ')` fails with double spaces and punctuation. The pattern `[\p{L}\p{N}']+` with the `u` flag matches letters and digits from any language.

## 8. Compress a string

**Example:** `"aaaabbc"` gives `"a4b2c1"`

**Idea:** count while the next character is the same. When it changes, write the character and the count.

<!-- code: js/strings.js#compressString -->
```js
// "aaaabbc" -> "a4b2c1". Returns the original if compression does not make it shorter.
function compressString(str) {
  let result = '';
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    count++;
    if (str[i] !== str[i + 1]) { // the run ends here
      result += str[i] + count;
      count = 0;
    }
  }
  return result.length < str.length ? result : str;
}
```

**Complexity:** O(n). At the last character, `str[i + 1]` is `undefined`, which is different from any character, so the last run is written too. Forgetting the last run is the usual bug.

## 9. Longest common prefix

**Example:** `["flower", "flow", "flight"]` gives `"fl"`

**Idea:** start with the first word as the prefix. Shorten it until each word starts with it.

<!-- code: js/strings.js#longestCommonPrefix -->
```js
function longestCommonPrefix(words) {
  if (words.length === 0) return '';
  let prefix = words[0];
  for (const word of words) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1); // ends at '' at the latest
  }
  return prefix;
}
```

**Complexity:** O(total characters) for typical input. An empty string is a prefix of everything, so the loop always ends.

## 10. Your own `split()`

<!-- code: js/strings.js#customSplit -->
```js
function customSplit(str, separator, limit = Infinity) {
  if (separator === undefined) return [str].slice(0, limit);
  const parts = [];
  if (separator === '') {
    for (let i = 0; i < str.length && parts.length < limit; i++) parts.push(str[i]);
    return parts;
  }
  let start = 0;
  while (true) {
    const index = str.indexOf(separator, start);
    if (index === -1) break;
    parts.push(str.slice(start, index));
    start = index + separator.length;
  }
  parts.push(str.slice(start)); // what is left after the last separator
  return parts.slice(0, limit);
}
```

**Edge cases, checked against the real `split`:** `"".split(",")` is `[""]`, but `"".split("")` is `[]`. A separator at the start or end gives an empty string there. Naming these cases is worth more than the loop.

---

## Quick revision

- **Count letters:** palindrome variants, anagrams, first unique, duplicates.
- **Sliding window:** "longest" or "shortest" *substring* with a condition.
- **Two pointers:** reverse, palindrome.
- Building a string with `+=` in a loop is fine in V8 for interview sizes.
