# Hooks Deep Dive

Same theme: closures, dependencies, and picking the right hook.

Chapters: [5](../05-component-lifecycle-useeffect-mastery.md), [9](../09-refs-useref-beyond-dom-access.md), [16](../16-uselayouteffect-vs-useeffect.md), [67](../67-specialised-hooks.md). Cleanup is in [05-useeffect-cleanup.md](05-useeffect-cleanup.md).

---

## Discussion: Rules of Hooks, and why (Must know)

**Ask:** Why can't I call a hook inside an `if`?

**Answer:**

React does not know the names of my state variables. It stores the hooks of a component in a list and matches them by the order in which they are called. The first `useState` always gets the first entry, the second gets the second entry, and so on.

If a condition skips one hook during a render, every hook after it receives the wrong entry. An early `return` above a hook causes the same problem.

That is why hooks must be called at the top level of a component or a custom hook. If I need a condition, I put it inside the hook, or I move that part into its own component. The `use` API is an exception, because React allows it inside conditions.

---

## Coding: Fix the stuck timer (Must know)

**Ask:** This counter stops at 1. Why?

**Answer:**

```jsx
// before
useEffect(() => {
  const id = setInterval(() => setSeconds(seconds + 1), 1000);
  return () => clearInterval(id);
}, []);

// after
useEffect(() => {
  const id = setInterval(() => setSeconds((s) => s + 1), 1000);
  return () => clearInterval(id);
}, []);
```

This is a stale closure. The Effect runs only once, so the interval callback was created during the first render, and in that render `seconds` was 0. Every second, the callback calculates 0 + 1 and sets the state to 1 again.

The fix is to pass an updater function. React then gives me the current value, so the callback no longer needs to read `seconds` from the old render, and the dependency array is correct as it is.

Adding `seconds` to the dependencies would also work, but the interval would be removed and created again every second, which is unnecessary.

---

## Discussion: How does the dependency array work? (Must know)

**Ask:** No array, empty array, and values. What is the difference?

**Answer:**

Without an array, the Effect runs after every render. With an empty array, it runs only after the first render. With values in the array, it runs after the first render and again whenever one of those values has changed. React compares them with `Object.is`.

I do not think of the array as a way to choose when the Effect should run. It is a list of all the values from the component that the Effect uses. If I leave one out, the Effect works with outdated data.

So if an Effect runs too often, I would change the code inside it and not remove a dependency from the list.

---

## Coding: Find the infinite loop (Must know)

**Ask:** Why does this never stop?

**Answer:**

```jsx
function Results({ query }) {
  const [items, setItems] = useState([]);
  const options = { query, limit: 10 };

  useEffect(() => {
    search(options).then(setItems);
  }, [options]);

  return <p>{items.length} results</p>;
}
```

The `options` object is created again on every render, so its reference is always new. The Effect therefore runs after every render. When the search finishes, it sets the state, which causes another render, which creates another object, and the loop continues.

The best solution is to create the object inside the Effect and to use `query` as the dependency. A string is compared by its value, so the Effect only runs when the text really changes. `useMemo` would also work, but it is more code for the same result.

I would also add a cleanup, because a slow response for an old search could otherwise replace the current results.

---

## Discussion: When do you NOT need an Effect? (Must know)

**Ask:** You see an Effect in a code review. What do you check first?

**Answer:**

I first check whether the Effect synchronises with something outside React, such as a network connection, a browser API, or a third-party library. If it does not, it is probably unnecessary.

A value that can be calculated from props or state should be calculated during the render. Something that happens because of a click belongs in the event handler. If state has to be reset when an item changes, a `key` is the better tool.

A clear warning sign is a chain of Effects in which each one sets state that triggers the next. This causes several renders and is difficult to follow. I would move that logic into one event handler or a reducer.

---

## Discussion: useRef vs useState (Must know)

**Ask:** When do you use a ref and not state?

**Answer:**

The difference is that changing state causes a render, while changing `ref.current` does not. Both keep their value between renders.

My rule is simple. If the value is shown on the screen, it must be state, because otherwise the user would not see the change. If it is only needed by handlers or Effects, a ref is enough. Typical examples are a DOM node, a timer ID, or an `AbortController`.

A ref should not be read or written during rendering, because React does not track it and the result could be inconsistent.

---

## Discussion: useEffect vs useLayoutEffect (Must know)

**Ask:** What is the difference?

**Answer:**

Both run after React has updated the DOM. The difference is whether the browser has already painted the screen. `useLayoutEffect` runs before the paint and blocks it, while `useEffect` normally runs after it.

I need `useLayoutEffect` when I have to measure an element and change its position before the user sees it. A tooltip is the standard example. With `useEffect`, it would appear in the wrong place for a moment and then jump.

In every other case I use `useEffect`, because blocking the paint makes the page feel slower.

---

## Discussion: useMemo vs useCallback vs React.memo (Must know)

**Ask:** How do these three fit together?

**Answer:**

They solve one problem together. `React.memo` tells React to skip a component when its props have not changed. For that to work, the props must keep the same reference between renders. `useMemo` does this for a value, and `useCallback` does it for a function.

This means that `useCallback` alone does not improve anything. The function is still created on every render. It only helps when it is passed to a memoized child or used in a dependency array.

With React Compiler, most of this happens automatically. There is more detail in [02-memoization-and-rerenders.md](02-memoization-and-rerenders.md).

---

## Discussion: Can an Effect be async? (Must know)

**Ask:** Why not `useEffect(async () => {...})`?

**Answer:**

React expects an Effect to return either nothing or a cleanup function. An `async` function always returns a promise, so React would receive a promise where it expects the cleanup, and it could never clean up properly.

The usual solution is to declare an `async` function inside the Effect and call it immediately. The Effect itself stays a normal function and can still return a cleanup.

I would also handle errors with `try` and `catch`, and I would cancel the request in the cleanup, because otherwise an old response could still update the screen.

---

## Discussion: What is a custom hook? Do two components share its state? (Must know)

**Ask:** Two components call `useCart()`. Do they share data?

**Answer:**

No, they do not share data. A custom hook is a function whose name starts with `use` and that calls other hooks. It lets components reuse the same logic, but every component that calls it gets its own separate state.

So if two components both call `useCart()`, and the hook uses `useState` inside, there are two independent carts.

If they need the same data, the hook has to read it from a shared place, such as a context, a store like Zustand, or the cache of a query library. The hook is then only a convenient way to access it.

---

## Discussion: useId (Likely)

**Ask:** What is `useId` for? Can it be a list key?

**Answer:**

`useId` creates a unique ID that is the same on the server and on the client. I would use it to connect elements for accessibility, for example a label with its input through `htmlFor`, or an error message with its field through `aria-describedby`.

A random number or a counter could give different values on the server and in the browser, which would cause a hydration error.

It should not be used for list keys. A key has to identify a particular item in the data, and `useId` only identifies the component that calls it.

---

## Discussion: useSyncExternalStore (Bonus)

**Ask:** Why does this hook exist?

**Answer:**

This hook reads data that lives outside React and can change at any time, such as the browser's online status or a Redux store. I give it a function to subscribe to changes and a function that returns the current value.

It was added because React can now pause a render in the middle. If the external data changed during that pause, two components could show different values on the same screen. This hook prevents that.

The function that returns the value must give back the same reference when nothing has changed. If it creates a new object each time, React believes the data is always changing, and the component ends up in an endless loop. In daily work, we mostly use this hook indirectly through state libraries.

---

## Discussion: useEffectEvent (Bonus)

**Ask:** An Effect must use the latest theme, but not reconnect when the theme changes. How?

**Answer:**

I would move the part that needs the theme into `useEffectEvent`. The function it returns always sees the latest props and state, but it is not a dependency of the Effect. The connection therefore depends only on the room, and a change of theme does not cause a reconnect.

This hook is available from React 19.2. In older versions, the common solution is to store the latest value in a ref and read the ref inside the callback.

I would not use it just to silence the linter. If the Effect really should react to a value, that value belongs in the dependency array.
