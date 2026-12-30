# Memoization and Re-renders

Same theme: referential equality, `useMemo`, `React.memo`, and why children re-render.

Came up in **Round 1** (coding + concepts) and **Round 2** (when `useMemo` is worth it).

---

## Coding: Fix the laggy React component

**Ask:** A component is noticeably laggy because an array prop is recreated every render. Find it and fix it.

**Answer:**

```jsx
// before: new array every render defeats memoization
<Chart data={[...points]} />

// after: recompute only when points change
const data = React.useMemo(() => [...points], [points]);
<Chart data={data} />
```

The problem is that `[...points]` creates a new array on every render, even when the data inside it has not changed. If `Chart` is wrapped in `React.memo`, React compares the old and new props by reference. A new array is always a different reference, so the check fails and the chart renders again every time.

Wrapping the copy in `useMemo` fixes this, because React returns the same array until `points` changes. The chart then only renders when it has new data.

I would also point out the simpler solution. If `Chart` does not modify the array, there is no reason to copy it at all, and we can pass `points` directly.

---

## Discussion: What does `React.memo` shallow-compare, and where does it fail?

**Ask:** What does `memo` compare, and when does it not help?

**Answer:**

`React.memo` compares each prop with its previous value using `Object.is`. Primitive values such as strings and numbers are compared by value, but objects, arrays, and functions are compared by reference. If every prop is the same, React skips rendering that component.

It fails when the parent passes something newly created on each render, such as an inline object, an inline array, or an arrow function. The content may look identical, but the reference is new. The `children` prop causes the same problem, because JSX creates a new element each time.

It is also important to know that `memo` only checks props. The component still renders when its own state changes or when a context it reads changes.

---

## Discussion: How would you find why a parent re-renders children needlessly?

**Ask:** How do you track down needless child re-renders?

**Answer:**

I would start with the React DevTools Profiler and record the interaction that feels slow. The Profiler shows which components rendered, how long each one took, and why it rendered, for example because its parent rendered or because a particular prop changed.

If a prop is reported as changed but the data looks the same, it is usually a new object or function being created on every render. In that case I would make the reference stable.

However, I would first check whether the structure can be improved. Moving state closer to the component that uses it, or splitting a large component, often removes the problem without any memoization. If an expensive child still renders unnecessarily, I would wrap it in `memo`. Then I would record again to confirm that the change really helped.

---

## Discussion: When does `useMemo` actually earn its cost?

**Ask:** When is `useMemo` worth it, and when is it waste?

**Answer:**

```js
// bad: memoizing a cheap computation adds overhead for nothing
const label = useMemo(() => user.name.toUpperCase(), [user.name]);

// good: stabilizing a prop passed to a memoized heavy child
const sorted = useMemo(
  () => [...rows].sort(comparator), // e.g. 10k rows
  [rows, comparator]
);
```

`useMemo` is a cache, and a cache is not free. React has to store the value and compare the dependencies on every render. So it is only worth using when it saves more work than it adds.

I see two situations where it does. The first is when the calculation is genuinely expensive, such as sorting ten thousand rows. The second is when I need a stable reference, either because I am passing the value to a memoized child or because an Effect depends on it.

For something small, like converting a name to uppercase, the calculation is already faster than anything we could save. In that case `useMemo` only makes the code harder to read.

This was a **Round 2** question, and the interviewer cared about the reasoning more than the name of the hook.

---

## Discussion: Does React Compiler make this unnecessary?

**Ask:** Do we still need `useMemo` and `useCallback`?

**Answer:**

In a project that uses React Compiler, we rarely need to write them by hand, because the compiler adds the memoization automatically during the build. It can even do this in places where we would not have bothered.

I would still want to understand these hooks, for two reasons. Many existing projects do not use the compiler yet, and we also need the knowledge to read older code and to understand why something renders.

The compiler also does not make slow work disappear. A list with ten thousand rows is still ten thousand rows, and it needs virtualization.
