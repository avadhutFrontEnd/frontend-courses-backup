// #region reverseString
export function reverseString(str) {
  let result = '';
  for (const char of str) result = char + result; // for...of walks code points, so simple emoji survive
  return result;
}

// Two pointers on an array of characters: the version to give for "in place"
export function reverseStringTwoPointers(str) {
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
// #endregion

// #region isPalindrome
export function isPalindrome(str) {
  const s = str.toLowerCase().replace(/[^a-z0-9]/g, ''); // "A man, a plan..." style input
  let left = 0;
  let right = s.length - 1;
  while (left < right) {
    if (s[left++] !== s[right--]) return false;
  }
  return true;
}
// #endregion

// #region firstNonRepeating
export function firstNonRepeating(str) {
  const counts = new Map();
  for (const char of str) counts.set(char, (counts.get(char) ?? 0) + 1);
  for (const char of str) if (counts.get(char) === 1) return char;
  return null;
}
// #endregion

// #region duplicateCharacters
export function duplicateCharacters(str) {
  const counts = new Map();
  for (const char of str) counts.set(char, (counts.get(char) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([char]) => char);
}
// #endregion

// #region isAnagram
export function isAnagram(a, b) {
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
export function groupAnagrams(words) {
  const groups = new Map();
  for (const word of words) {
    const key = [...word].sort().join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  return [...groups.values()];
}
// #endregion

// #region longestUniqueSubstring
export function longestUniqueSubstring(str) {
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
// #endregion

// #region wordAndCharCount
export function wordAndCharCount(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const wordFrequency = {};
  for (const word of words) {
    wordFrequency[word] = Object.hasOwn(wordFrequency, word) ? wordFrequency[word] + 1 : 1;
  }
  const charFrequency = {};
  for (const char of text.replace(/\s/g, '')) charFrequency[char] = (charFrequency[char] ?? 0) + 1;
  return { wordCount: words.length, wordFrequency, charFrequency };
}
// #endregion

// #region compressString
// "aaaabbc" -> "a4b2c1". Returns the original if compression does not make it shorter.
export function compressString(str) {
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
// #endregion

// #region longestCommonPrefix
export function longestCommonPrefix(words) {
  if (words.length === 0) return '';
  let prefix = words[0];
  for (const word of words) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1); // ends at '' at the latest
  }
  return prefix;
}
// #endregion

// #region customSplit
export function customSplit(str, separator, limit = Infinity) {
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
// #endregion
