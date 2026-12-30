import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from './arrays.js';
import * as S from './strings.js';
import * as V from './advanced.js';
import * as P from './patterns.js';
const eq = assert.deepEqual;
const users = [{ id: 1, name: 'A', department: 'IT' }, { id: 2, name: 'B', department: 'HR' }, { id: 3, name: 'C', department: 'IT' }, { id: 4, name: 'D', department: 'HR' }];

test('arrays', () => {
  eq(A.findDuplicates([1, 2, 2, 3, 3, 3]), [2, 3]);
  eq(A.removeDuplicates([1, '1', 1, NaN, NaN]), [1, '1', NaN]);
  eq(A.removeDuplicatesSorted([1, 1, 2, 3, 3]), [1, 2, 3]);
  eq(A.removeDuplicatesSorted([]), []);
  assert.equal(A.secondLargest([5, 5, 3, 1]), 3); assert.equal(A.secondLargest([5, 5]), undefined); assert.equal(A.secondLargest([-1, -2]), -2);
  for (const f of [A.missingNumber, A.missingNumberXor]) { assert.equal(f([1, 2, 4, 5]), 3); assert.equal(f([]), 1); assert.equal(f([1, 2]), 3); }
  eq(A.missingNumbers([1, 4], 5), [2, 3, 5]);
  eq(A.intersection([1, 1, 2, 3], [1, 3, 5]), [1, 3]);
  eq(A.intersectionWithCounts([1, 1, 2], [1, 1, 3, 1]), [1, 1]);
  const want = { IT: [users[0], users[2]], HR: [users[1], users[3]] };
  eq(A.groupBy(users, 'department'), want); eq(A.groupByReduce(users, 'department'), want);
  eq(A.groupBy([{ k: 'constructor' }], 'k').constructor, [{ k: 'constructor' }]);
  eq({ ...Object.groupBy(users, (u) => u.department) }, want);
  eq(A.flatten([1, [2, [3, [4]]]]), [1, 2, 3, 4]); eq(A.flatten([1, [2, [3]]], 1), [1, 2, [3]]); eq(A.flattenIterative([1, [2, [3, [4]], 5]]), [1, 2, 3, 4, 5]);
  let deep = [1]; for (let i = 0; i < 50000; i++) deep = [deep]; eq(A.flattenIterative(deep), [1]);
  assert.throws(() => A.flatten(deep), RangeError);
  eq(A.sortByMultiple([{ d: 'b', a: 1 }, { d: 'a', a: 1 }, { d: 'a', a: 2 }], [{ key: 'd' }, { key: 'a', order: 'desc' }]), [{ d: 'a', a: 2 }, { d: 'a', a: 1 }, { d: 'b', a: 1 }]);
  eq(Object.fromEntries(A.frequency(['a', 'b', 'a'])), { a: 2, b: 1 });
  eq(A.twoSum([2, 7, 11, 15], 9), [0, 1]); eq(A.twoSum([3, 3], 6), [0, 1]); eq(A.twoSum([3], 6), null); eq(A.twoSumSorted([1, 2, 4, 9], 11), [1, 3]);
  assert.equal(A.longestConsecutive([100, 4, 200, 1, 3, 2, 2]), 4); assert.equal(A.longestConsecutive([]), 0);
  const t = { a: { x: 1 }, l: [1] };
  eq(A.deepMerge(t, { a: { y: 2 }, l: [2] }), { a: { x: 1, y: 2 }, l: [2] }); eq(t, { a: { x: 1 }, l: [1] });
  A.deepMerge({}, JSON.parse('{"__proto__":{"admin":true}}')); assert.equal({}.admin, undefined);
  eq([1, 2, 3].myMap((x) => x * 2), [2, 4, 6]); eq([1, 2, 3].myFilter((x) => x > 1), [2, 3]);
  assert.equal([1, 2, 3].myReduce((a, b) => a + b), 6); assert.equal([].myReduce((a, b) => a + b, 9), 9); assert.throws(() => [].myReduce((a) => a), TypeError);
  assert.equal([1].myReduce((a, b) => String(a) + b, undefined), 'undefined1');
  assert.equal(A.mostFrequent([1, 2, 2, 3]), 2);
  eq(A.keyBy(users, 'id')[3], users[2]); eq(A.keyByEntries(users, 'id'), A.keyBy(users, 'id'));
});

test('strings', () => {
  for (const f of [S.reverseString, S.reverseStringTwoPointers]) { assert.equal(f('abc'), 'cba'); assert.equal(f('a😀b'), 'b😀a'); }
  assert.ok(S.isPalindrome('A man, a plan, a canal: Panama')); assert.ok(!S.isPalindrome('abca'));
  assert.equal(S.firstNonRepeating('swiss'), 'w'); assert.equal(S.firstNonRepeating('aa'), null);
  eq(S.duplicateCharacters('programming'), ['r', 'g', 'm']);
  assert.ok(S.isAnagram('listen', 'silent')); assert.ok(!S.isAnagram('aab', 'abb'));
  eq(S.groupAnagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat']), [['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']]);
  assert.equal(S.longestUniqueSubstring('abcabcbb'), 'abc'); assert.equal(S.longestUniqueSubstring('abba'), 'ab'); assert.equal(S.longestUniqueSubstring('pwwkew'), 'wke'); assert.equal(S.longestUniqueSubstring(''), '');
  eq(S.wordAndCharCount('Hi hi, Bob'), { wordCount: 3, wordFrequency: { hi: 2, bob: 1 }, charFrequency: { H: 1, i: 2, h: 1, ',': 1, B: 1, o: 1, b: 1 } });
  assert.equal(S.compressString('aaabbc'), 'aaabbc'); assert.equal(S.compressString('aaaabbc'), 'a4b2c1'); assert.equal(S.compressString('abc'), 'abc');
  assert.equal(S.longestCommonPrefix(['flower', 'flow', 'flight']), 'fl'); assert.equal(S.longestCommonPrefix(['a', 'b']), ''); assert.equal(S.longestCommonPrefix([]), '');
  for (const [s, sep, l] of [['a,b,c', ','], [',a,', ','], ['abc', ''], ['', ','], ['', ''], ['abc', undefined], ['a--b', '--'], ['a,b,c', ',', 2], ['aaa', 'aa']]) eq(S.customSplit(s, sep, l), s.split(sep, l), JSON.stringify([s, sep, l]));
});

test('debounce, throttle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = []; const d = V.debounce((x) => calls.push(x), 100);
  d(1); t.mock.timers.tick(50); d(2); t.mock.timers.tick(99); eq(calls, []); t.mock.timers.tick(1); eq(calls, [2]); d(3); d.cancel(); t.mock.timers.tick(500); eq(calls, [2]);
  const lead = []; const dl = V.debounceLeading((x) => lead.push(x), 100); dl(1); dl(2); t.mock.timers.tick(100); dl(3); eq(lead, [1, 3]);
  const th = []; const f = V.throttle((x) => th.push(x), 100);
  f(1); f(2); f(3); eq(th, [1]); t.mock.timers.tick(100); eq(th, [1, 3]); f(4); eq(th, [1, 3]); t.mock.timers.tick(100); eq(th, [1, 3, 4]); t.mock.timers.tick(100); f(5); eq(th, [1, 3, 4, 5]);
});

test('advanced', async () => {
  let n = 0; const m = V.memoize((a, b) => { n++; return a + b; }); m(1, 2); m(1, 2); assert.equal(n, 1);
  let k = 0; const ma = V.memoizeAsync(async (x) => { k++; if (k === 1) throw new Error('first'); return x; });
  const both = await Promise.allSettled([ma(1), ma(1)]); eq(both.map((r) => r.status), ['rejected', 'rejected']); assert.equal(k, 1); assert.equal(await ma(1), 1);
  const o = { a: [1, { b: 2 }], n: null, d: new Date(0), m: new Map([['k', { z: 1 }]]), s: new Set([1]), r: /x/g, [Symbol.for('q')]: 1 }; o.self = o;
  const c = V.deepClone(o); assert.notEqual(c, o); assert.equal(c.self, c); eq(c.a, o.a); assert.notEqual(c.a[1], o.a[1]); assert.notEqual(c.m.get('k'), o.m.get('k')); eq(c.d, o.d); assert.equal(c[Symbol.for('q')], 1); assert.equal(c.n, null);
  const w = (ms, v, bad) => new Promise((r, j) => setTimeout(() => (bad ? j(new Error(v)) : r(v)), ms));
  eq(await V.promiseAll([w(20, 'a'), w(5, 'b'), 3]), ['a', 'b', 3]); eq(await V.promiseAll([]), []); eq(await V.promiseAll(new Set([1])), [1]); await assert.rejects(V.promiseAll([w(20, 'a'), w(5, 'x', true)]), /x/);
  assert.equal(await V.promiseRace([w(20, 'a'), w(5, 'b')]), 'b'); await assert.rejects(V.promiseRace([w(20, 'a'), w(5, 'x', true)]), /x/);
  assert.equal(await V.promiseAny([w(20, 'a'), w(5, 'x', true)]), 'a'); await assert.rejects(V.promiseAny([w(9, '1', true), w(5, '2', true)]), (e) => e instanceof AggregateError && e.errors[0].message === '1'); await assert.rejects(V.promiseAny([]), AggregateError);
  eq((await V.promiseAllSettled([1, Promise.reject(2)])), [{ status: 'fulfilled', value: 1 }, { status: 'rejected', reason: 2 }]); eq(await V.promiseAllSettled([]), []);
  await V.sleep(1); await V.sleepWithSignal(1); await assert.rejects(V.sleepWithSignal(1000, AbortSignal.timeout(5)), { name: 'TimeoutError' });
  let tries = 0; assert.equal(await V.retry(async () => { if (++tries < 3) throw new Error('no'); return 'ok'; }, { baseDelay: 1 }), 'ok'); assert.equal(tries, 3);
  tries = 0; await assert.rejects(V.retry(async () => { tries++; throw new Error('no'); }, { retries: 3, baseDelay: 1 })); assert.equal(tries, 4);
  tries = 0; await assert.rejects(V.retry(async () => { tries++; throw new Error('no'); }, { shouldRetry: () => false })); assert.equal(tries, 1);
});

test('emitter, limiters, scheduler, lru, misc', async () => {
  const e = new V.MyEventEmitter(); const log = []; const l = (x) => log.push(x); e.on('a', l).once('a', (x) => log.push('once' + x)); assert.equal(e.emit('a', 1), true); e.emit('a', 2); e.off('a', l); assert.equal(e.emit('a', 3), false); eq(log, [1, 'once1', 2]);
  const only = () => log.push('x'); e.once('b', only); e.off('b', only); assert.equal(e.listenerCount('b'), 0); assert.throws(() => e.emit('error', new Error('boom')), /boom/);
  let now = 0; const s = new V.SlidingWindowLimiter(2, 1000, () => now); eq([s.allow('a'), s.allow('a'), s.allow('a'), s.allow('b')], [true, true, false, true]); now = 1000; assert.ok(s.allow('a'));
  now = 0; const b = new V.TokenBucket(2, 1, () => now); eq([b.allow('a'), b.allow('a'), b.allow('a')], [true, true, false]); now = 1000; eq([b.allow('a'), b.allow('a')], [true, false]);
  const sc = new V.TaskScheduler(2); let run = 0; let max = 0; const job = (v) => async () => { max = Math.max(max, ++run); await V.sleep(5); run--; return v; };
  eq(await Promise.all([1, 2, 3, 4, 5].map((v) => sc.add(job(v)))), [1, 2, 3, 4, 5]); assert.equal(max, 2); await assert.rejects(sc.add(() => { throw new Error('sync'); }), /sync/); assert.equal(await sc.add(job(9)), 9);
  for (const C of [V.LRUCache, V.LRUCacheList]) { const c = new C(2); c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3); eq([c.get('a'), c.get('b'), c.get('c')], [1, undefined, 3]); c.set('a', 9); c.set('d', 4); eq([c.get('a'), c.get('c')], [9, undefined]); }
  const add = V.curry((a, b, c) => a + b + c); eq([add(1)(2)(3), add(1, 2)(3), add(1)(2, 3)], [6, 6, 6]);
  assert.equal(V.pipe((x) => x + 1, (x) => x * 2)(3), 8); assert.equal(V.compose((x) => x + 1, (x) => x * 2)(3), 7);
  function Pt(x, y) { this.x = x; this.y = y; } const BP = Pt.myBind({}, 1); const p = new BP(2); eq([p.x, p.y, p instanceof Pt], [1, 2, true]); assert.equal((function (g) { return g + this.n; }).myBind({ n: 'z' }, 'hi ')(), 'hi z');
  const data = { a: { b: [{ c: 0 }] } }; assert.equal(V.getPath(data, 'a.b[0].c', 5), 0); assert.equal(V.getPath(data, 'a.x.c', 5), 5);
  eq(V.flattenObject({ a: { b: 1, c: { d: 2 } }, e: [3], f: {} }), { 'a.b': 1, 'a.c.d': 2, 'e.0': 3, f: {} });
  assert.equal(await V.promisify((a, cb) => cb(null, a + 1))(1), 2); await assert.rejects(V.promisify((cb) => cb(new Error('q')))(), /q/);
});

test('patterns', () => {
  assert.ok(P.isBalanced('{[()]}')); assert.ok(!P.isBalanced('(]')); assert.ok(!P.isBalanced('('));
  assert.equal(P.binarySearch([1, 3, 5, 7], 7), 3); assert.equal(P.binarySearch([1, 3], 2), -1);
  assert.equal(P.maxSubarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]), 6); assert.equal(P.maxSubarray([-3, -1]), -1); assert.equal(P.maxProfit([7, 1, 5, 3, 6, 4]), 5);
  eq(P.mergeIntervals([[8, 10], [1, 3], [2, 6]]), [[1, 6], [8, 10]]); eq(P.productExceptSelf([1, 2, 3, 4]), [24, 12, 8, 6]); eq(P.moveZeroes([0, 1, 0, 3]), [1, 3, 0, 0]);
  eq(P.topKFrequent(['a', 'b', 'a', 'c', 'c', 'c'], 2), ['c', 'a']); eq(P.chunk([1, 2, 3], 2), [[1, 2], [3]]);
  const list = { v: 1, next: { v: 2, next: { v: 3, next: null } } }; const r = P.reverseList(list); eq([r.v, r.next.v, r.next.next.v, r.next.next.next], [3, 2, 1, null]); assert.ok(!P.hasCycle(r)); r.next.next.next = r; assert.ok(P.hasCycle(r));
  const tree = P.buildTree([{ id: 2, parentId: 1 }, { id: 1, parentId: null }, { id: 3, parentId: 1 }, { id: 4, parentId: 2 }])[0]; eq(P.bfs(tree), [1, 2, 3, 4]); eq(P.dfs(tree), [1, 2, 4, 3]);
  eq(P.topologicalSort({ deploy: ['build', 'test'], build: ['install'], test: ['build'] }), ['install', 'build', 'test', 'deploy']); assert.throws(() => P.topologicalSort({ a: ['b'], b: ['a'] }), /Cycle/);
  assert.equal(P.numberOfIslands([[1, 1, 0], [0, 0, 0], [0, 1, 1]]), 2); eq([1, 2, 3, 4, 5].map(P.climbStairs), [1, 2, 3, 5, 8]);
});
