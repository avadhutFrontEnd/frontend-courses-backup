# JavaScript for React Developers

Same theme: most "React bugs" are JavaScript. Every React round starts or ends here.

More practice: [Javascript Interview Kit](../../Javascript%20Interview%20Kit/01-tricky-javascript-questions.md)

---

## Discussion: What is a closure? Where does React use it? (Must know)

**Ask:** What is a closure? Where does React use it?

**Answer:**

A closure means that a function remembers the variables from the place where it was created, even when it is called later from somewhere else.

React uses this all the time. Every render calls the component function again, with its own props and state. Each event handler and each Effect created in that render remembers exactly those values.

This also explains a common bug. If a timer was created in the first render, its callback still sees the state of the first render, even after the state has changed several times. We call this a stale closure. The solution is to use the updater form of the setter or to list the correct dependencies.

---

## Coding: What is the order? (Must know)

**Ask:** In which order are these letters logged?

**Answer:**

```js
console.log("A");
setTimeout(() => console.log("B"), 0);
Promise.resolve().then(() => console.log("C"));
queueMicrotask(() => console.log("D"));
(async () => {
  console.log("E");
  await null;
  console.log("F");
})();
console.log("G");
```

The output is `A E G C D F B`.

JavaScript first runs all the synchronous code. That gives us A, then E, and then G. The E is part of this, because an async function runs normally until it reaches its first `await`.

Next, all microtasks are processed in the order in which they were added. The promise callback logs C, `queueMicrotask` logs D, and the code after the `await` logs F.

Only then does the event loop take the next regular task, which is the timer, and it logs B. Even a delay of zero milliseconds does not change this order.

---

## Discussion: == vs === vs Object.is (Must know)

**Ask:** What is the difference between `==`, `===`, and `Object.is`?

**Answer:**

The `==` operator converts the values to the same type before comparing them, so `"1" == 1` is true. This leads to surprising results, so I use `===`, which compares without a conversion.

`Object.is` behaves almost like `===`, with two exceptions. It considers `NaN` equal to `NaN`, and it treats `0` and `-0` as different. React uses `Object.is` to compare state and dependencies.

For objects and arrays, all three compare the reference and not the content. Two objects with the same content are therefore different, and this explains many unnecessary renders in React.

---

## Discussion: Shallow copy vs deep copy (Must know)

**Ask:** What is the difference between a shallow copy and a deep copy?

**Answer:**

A shallow copy, for example `{ ...user }`, creates a new object but copies only the first level. Nested objects are still shared, so changing `copy.address.city` also changes the original.

A deep copy duplicates all levels. The modern way is `structuredClone`, although it cannot copy functions. The older approach with `JSON.parse` and `JSON.stringify` loses `undefined` values and turns dates into strings.

For React state, I normally avoid deep copies. I copy only the levels that I change, because then the unchanged parts keep their reference and memoized components do not have to render.

---

## Discussion: Promise.all, allSettled, race, any (Must know)

**Ask:** What are the differences between `Promise.all`, `allSettled`, `race`, and `any`?

**Answer:**

| | Result |
| --- | --- |
| `all` | All values. Fails at the first error |
| `allSettled` | Every result, good or bad. Never fails |
| `race` | The first to finish, good or bad |
| `any` | The first success. Fails only if all fail |

I use `Promise.all` when I need all results to continue. If one request fails, the whole call is rejected immediately, although the other requests keep running in the background.

I use `Promise.allSettled` when the results are independent. In a dashboard, for example, one failed widget should not prevent the others from being displayed.

`Promise.race` returns whatever finishes first, including an error, so it is sometimes used for a timeout. `Promise.any` waits for the first success and is useful when several servers can provide the same data.

---

## Discussion: How does `this` work? (Likely)

**Ask:** How is the value of `this` determined?

**Answer:**

For a normal function, `this` depends on how the function is called and not on where it was written. If I call `user.getName()`, `this` is `user`. If I store the method in a variable and call it alone, the connection is lost, and in strict mode `this` is `undefined`.

An arrow function has no `this` of its own. It takes the value from the surrounding code, and this never changes.

This was the reason why handlers in class components had to be bound in the constructor or written as arrow functions. In function components, we do not use `this`, so the problem no longer exists.

---

## Coding: Write debounce (Must know)

**Ask:** Implement a `debounce` function with a way to cancel it.

```js
function debounce(fn, delay) {
  let timer;
  function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  }
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}
```

**Answer:**

Every call clears the previous timer and starts a new one, so the function runs only when no further call arrives within the delay. The timer is stored in the closure, which means that each debounced function has its own.

Inside the timer, I use an arrow function and `apply`, so the original function receives the correct `this` and the latest arguments.

The `cancel` method is important in React. I would call it when a component unmounts, because otherwise the function could still run after the user has left the page. The related throttle function is in [01-debounce-and-throttle.md](01-debounce-and-throttle.md).

---

## Coding: Group items by a key (Must know)

**Ask:** Write a function that groups a list of items by a key.

```js
const groupBy = (items, getKey) =>
  items.reduce((groups, item) => {
    const key = getKey(item);
    (groups[key] ??= []).push(item);
    return groups;
  }, {});
```

**Answer:**

The function goes through the list once and collects the items in an object. For each item, it calculates the key, creates an empty array if this key is new, and adds the item. It therefore needs only one pass through the data.

I pass a function for the key and not just a property name, because I can then also group by a calculated value, such as the month of a date.

Modern environments already offer `Object.groupBy`, and I would use that if the supported browsers allow it. In an interview, I would mention it and still show that I can write it myself.

---

## Coding: Run at most N promises at a time (Likely)

**Ask:** Upload 100 files, but only 3 at once.

**Answer:**

```js
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;

  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
```

If I started all 100 uploads with `Promise.all`, the browser and the server would be overloaded. This function starts a fixed number of workers instead. Each worker takes the next item, waits until it is finished, and then takes another one until none are left.

The results are stored under the original index, so their order matches the input even if a later item finishes earlier.

The counter `next` is shared by all workers. This is safe, because JavaScript runs only one piece of code at a time, and there is no `await` between reading and increasing the counter. If one item fails, the whole call is rejected, so I would ask whether errors should be collected instead.

---

## Coding: Flatten a nested array (Likely)

**Ask:** Flatten a nested array of any depth.

```js
const flatten = (list) =>
  list.reduce((out, item) => out.concat(Array.isArray(item) ? flatten(item) : [item]), []);
```

**Answer:**

The function goes through the list and checks every item. If the item is an array, it calls itself for that array and adds the result. If not, it adds the item directly. This recursion works for any depth.

In real code, I would simply write `list.flat(Infinity)`. The interviewer usually wants to see that I understand recursion.

If they ask about the limits, I would mention that extremely deep nesting could exceed the call stack. In addition, `concat` creates a new array in every step, so adding to one existing array would be faster for large lists.

---

## Discussion: `||` vs `??` (Must know)

**Ask:** When does it matter whether you use `||` or `??`?

**Answer:**

The `||` operator uses the fallback for every falsy value. This includes `0`, an empty string, and `false`, which are often perfectly valid. The `??` operator uses the fallback only for `null` and `undefined`.

For example, if the user has set a quantity of 0, `quantity || 1` wrongly turns it into 1, while `quantity ?? 1` keeps the 0. For default values, I therefore almost always use `??`.

There is a similar trap in JSX. The expression `{items.length && <List />}` shows a `0` on the page when the list is empty, because React renders numbers. I would write `items.length > 0 && <List />`.

---

## Discussion: Map vs object, Set vs array (Likely)

**Ask:** When would you use a `Map` or a `Set` over an object or an array?

**Answer:**

I choose a `Map` when entries are added and removed frequently, or when the keys are not strings. It also has a `size` property and always keeps the order of insertion. For a fixed structure, such as a user with a name and an email, a normal object is better.

A `Set` contains each value only once and can check very quickly whether a value exists. It is ideal for the selected IDs in a table, while `includes` on a large array has to search through the elements.

In React state, I must not change them directly, because the reference would stay the same. I create a new one first, for example `new Set(selected)`.

---

## Discussion: What causes memory leaks? (Likely)

**Ask:** What causes memory leaks in a frontend application, and how do you find them?

**Answer:**

A memory leak occurs when data is no longer needed but something still refers to it, so the browser cannot free the memory. In React, the usual reasons are event listeners, timers, WebSockets, and observers that were never cleaned up. A global cache without a limit is another cause.

To find a leak, I use the Memory tab in Chrome. I take a snapshot, open and close the suspicious page several times, and take another one. If the number of objects or detached DOM nodes keeps growing, the tool shows me what is still holding them.

In most cases, the fix is a correct cleanup function in the Effect.
