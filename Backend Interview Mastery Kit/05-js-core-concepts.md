# 05. JavaScript core concepts (added: not in your list)

Your list jumps from coding to Node.js, but interviewers almost always ask these first. For full detail, use topics 05 to 23 of the [Javascript Interview Kit](../Javascript%20Interview%20Kit/08-closures-in-depth.md).

**Say it** is what you say in the interview. The rest helps you understand it and survive the follow-up.

---

### 1. What is a closure?
**Say it:** A closure is a function together with the variables around it where it was created. The function can still use those variables after the outer function has returned.

```js
function counter() {
  let count = 0;
  return () => ++count;
}
const next = counter();
next(); // 1
next(); // 2, count is still alive and nobody else can touch it
```

**Used for:** private state, debounce, memoize, middleware factories such as `authorize('admin')`.
**Trap:** a closure keeps its variables in memory. A listener that is never removed can keep a large object alive.

### 2. `var`, `let` and `const`
**Say it:** `var` belongs to the function and is set to undefined before its line runs. `let` and `const` belong to the block and cannot be used before their line. `const` stops reassignment, but the object inside can still change.

**Classic question:** a `for` loop with `var` and `setTimeout` prints `3 3 3`, because all callbacks share one variable. With `let`, each round gets its own variable, so it prints `0 1 2`.

### 3. What is hoisting? What is the temporal dead zone?
**Say it:** Before code runs, JavaScript registers all declarations. Function declarations are ready to call. `var` exists as undefined. `let` and `const` are registered too, but reading them before their line throws a ReferenceError. That gap is the temporal dead zone.

### 4. How is `this` decided?
**Say it:** By how the function is called, not where it is written. Arrow functions are the exception: they take `this` from the code around them.

In order of priority: `new Foo()` gives the new object, `fn.call(obj)` or `bind` gives `obj`, `obj.fn()` gives `obj`, and a plain `fn()` gives `undefined` in strict mode.

**Trap:** `const f = user.getName; f()` loses `this`. The same happens when you pass `controller.create` to a router if `create` is a class method. Bind it, or use closures as this kit does.

### 5. How does prototypal inheritance work?
**Say it:** Each object has a hidden link to another object, its prototype. When a property is not found on the object, JavaScript looks at the prototype, then at its prototype, until it reaches null. Classes are a cleaner way to write the same thing.

**Follow-up:** `prototype` is a property of constructor functions. `__proto__` (better: `Object.getPrototypeOf`) is the link from an object to its prototype.

### 6. `==` or `===`?
**Say it:** `===` compares without converting types. `==` converts first, with rules that are hard to remember, like `[] == false` being true. I use `===`. The one accepted exception is `value == null`, which checks for null and undefined together.

### 7. `null` or `undefined`?
**Say it:** `undefined` means nothing was set: a missing property or argument. `null` is set on purpose to say "no value".
**Practical:** JSON drops `undefined` but keeps `null`. In a PATCH API, a missing field means "do not change", and `null` means "clear it".

### 8. Primitives and references
**Say it:** Numbers, strings and booleans are copied by value. Objects and arrays are held by reference, so two variables can point to the same object, and a change through one is visible through the other.

JavaScript always passes the value. For an object, that value is a reference. So a function can change your object, but it cannot make your variable point to a new one.

### 9. `??` or `||`?
**Say it:** `||` uses the fallback for every falsy value, including `0`, `''` and `false`. `??` uses it only for null and undefined. For `req.query.page ?? 1` and similar defaults, `??` is safer.

### 10. `Map` or object? `WeakMap`?
**Say it:** A Map accepts keys of any type, knows its size, keeps insertion order and has no inherited keys. I use an object for a fixed shape and a Map for a dictionary that grows. A WeakMap holds its keys weakly, so an entry disappears when nothing else uses the key. That suits extra data about objects without a memory leak.

### 11. What is a generator?
**Say it:** A function that can pause at `yield` and continue later. It gives values one at a time, so it can describe a huge or endless list without holding it in memory. Async generators do the same for data that arrives over time, for example pages from an API.

### 12. What is event delegation?
**Say it:** Events bubble up from the clicked element to its parents. So one listener on the list can handle clicks on all its items, including items added later. React works this way: it attaches listeners at the root.

### 13. Shallow or deep copy?
**Say it:** A shallow copy has a new outer object but shares the nested ones. A deep copy shares nothing. Spread is shallow. `structuredClone` is deep. In React and Redux I copy only the levels that change, because a new reference is how React sees a change.

### 14. Why is `0.1 + 0.2` not `0.3`?
**Say it:** Numbers are stored in binary with 64 bits, and 0.1 has no exact binary form, so there is a tiny error. For money I store whole cents, or use `numeric` in PostgreSQL. The `pg` library returns `numeric` as a string for this reason.
**Related:** integers are exact only up to `Number.MAX_SAFE_INTEGER`, about 9 quadrillion. `pg` also returns `bigint` as a string, including `count(*)`.

### 15. What is a pure function?
**Say it:** Its result depends only on its arguments, and it changes nothing outside. It is easy to test, safe to cache and safe to run twice.
