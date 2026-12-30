# Concurrent React and React 19

Same theme: do you follow the platform, and can you say why a feature exists?

Chapters: [63](../63-concurrent-react-transitions-deferred-values.md), [64](../64-react-19-features.md), [28](../28-memoization-strategies-when-not-to-optimize.md)

---

## Discussion: What changed in React 18? (Must know)

**Ask:** What were the most important changes in React 18?

**Answer:**

The foundation is `createRoot`, which enables the new concurrent features. React can now pause a less important render and handle something urgent first.

For everyday work, automatic batching is the most noticeable change. Several state updates now cause one render even inside promises and timers, where each one used to cause its own.

React 18 also introduced `useTransition` and `useDeferredValue` for marking updates as less urgent, and it improved Suspense so that a server can send a page in parts. In development, StrictMode now runs Effects twice, which helps to find a missing cleanup.

---

## Discussion: What changed in React 19? (Must know)

**Ask:** What is new in React 19, and which change matters most to you?

**Answer:**

The biggest topic is Actions. I can pass an asynchronous function to a form or a transition, and React keeps track of the pending state, forwards errors, and resets the form. The hooks `useActionState`, `useFormStatus`, and `useOptimistic` build on this and replace a lot of code that we used to write by hand.

Several things have also become simpler. A component receives `ref` as a normal prop, so new code no longer needs `forwardRef`, and the new `use` API can read a promise or a context. Server Components are now stable.

Some old features were removed, including `propTypes` checks and `defaultProps` for function components. React Compiler is often mentioned together with React 19, but it is a separate package.

---

## Coding: Typing lags because the list is slow (Must know)

**Ask:** Keep the input fast. You can't make the list faster.

**Answer:**

```jsx
const Results = memo(function Results({ query }) {
  /* slow to render */
});

function SearchPage() {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  return (
    <>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      <Results query={deferredQuery} />
    </>
  );
}
```

`useDeferredValue` gives me a second version of the text that is allowed to lag behind. React first renders the input with the new text, so typing feels immediate. Then it renders the list in the background with the deferred value. If the user presses another key, React stops that background work and starts again with the latest text.

The `memo` around the list is essential. Without it, the list would also render during the first, urgent pass, and nothing would improve.

If the list is slow simply because it contains thousands of rows, I would virtualize it, because then most of that work is not needed at all.

---

## Discussion: useTransition vs debounce (Must know)

**Ask:** What is the difference between `useTransition` and debouncing?

**Answer:**

They solve different problems. Debouncing waits for a fixed time before anything happens, and its main benefit is that it reduces the number of API requests.

A transition does not wait. React starts immediately, but it treats the render as less important and interrupts it when the user types or clicks. On a fast device there is almost no delay, and on a slow device the page still stays responsive.

So if the problem is too many requests, I use debounce. If the problem is a slow render, I use a transition. A search page with a very long result list could need both.

---

## Discussion: What is an Action? (Must know)

**Ask:** What is an Action?

**Answer:**

An Action is a function that runs inside a transition, and it is usually asynchronous. The most common example is a function passed to the `action` prop of a form. React calls it with the form data when the user submits.

React then does several things for us. It knows whether the action is still running, it sends unexpected errors to the nearest Error Boundary, and it resets the form after success. Before that, we needed separate state variables for all of this.

Actions work in every React application and do not require a framework. A Server Function is a special case, because that function runs on the server although it is called from the browser.

---

## Coding: useActionState (Likely)

**Ask:** Show a server error in a form without `useState`.

**Answer:**

```jsx
function RenameForm({ rename }) {
  const [error, submit, isPending] = useActionState(async (_previous, formData) => {
    const result = await rename(formData.get('name'));
    return result.ok ? null : result.message;
  }, null);

  return (
    <form action={submit}>
      <input name="name" aria-label="Name" />
      <button disabled={isPending}>Save</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
```

`useActionState` receives the action and an initial value. It returns the latest result, a function for the form, and a flag that tells me whether the action is running. In this example, the result is either an error message or `null`.

The order of the arguments is a common source of mistakes. The action receives the previous state first and the form data second.

I return errors that I expect, such as a name that is already taken, because the user can correct them. Unexpected errors should be thrown, so that the Error Boundary handles them.

---

## Discussion: What does React Compiler do? (Must know)

**Ask:** What does React Compiler do, and what does it not do?

**Answer:**

React Compiler runs during the build and adds memoization to components automatically. In a project that uses it, I hardly need to write `useMemo`, `useCallback`, or `memo` myself.

It relies on the rules of React. If a component changes its props or has side effects while rendering, the compiler cannot optimise it safely, so it skips that component when it detects the problem.

It also has clear limits. It does not make a slow API faster, it does not reduce the bundle, and it does not make a list with ten thousand rows cheap to render. I would still learn the manual hooks, because many existing projects do not use the compiler.

---

## Discussion: What does Suspense do? (Must know)

**Ask:** How does Suspense work, and what are its limits?

**Answer:**

Suspense shows a fallback while a component inside it is not ready to render. This works for components loaded with `lazy`, for promises read with `use`, and for libraries that support it.

It does not detect a normal `fetch` inside `useEffect`, because at that point the component has already rendered successfully. This is a common misunderstanding.

Suspense only covers waiting. If loading fails, an Error Boundary has to handle it, so I use both together. I would also place several boundaries around independent parts of the page. With a single boundary at the top, the slowest part decides when the user sees anything.

---

## Discussion: What is `use`? (Likely)

**Ask:** What is `use`?

**Answer:**

`use` is an API that reads a promise or a context while a component is rendering. If the promise is not finished, the component suspends, and the nearest Suspense boundary shows its fallback. Unlike hooks, `use` can be called inside a condition or a loop.

There is one important mistake to avoid. The promise must not be created during the render of a client component. Each render would create a new promise, and the component would never finish loading.

The promise should come from outside, for example from a Server Component, a router loader, or a library that caches it.

---

## Discussion: Would you upgrade a project from 18 to 19? (Likely)

**Ask:** How would you upgrade a project from React 18 to 19?

**Answer:**

I would first upgrade to version 18.3. It works like 18.2 but shows warnings for everything that React 19 removes, so I can fix those problems while the application is still stable.

Then I would check whether our main libraries support React 19, especially the component library and the testing tools. This is often the part that takes the most time. After that, I would run the official codemods, the type check, and all tests, and I would go through the most important user flows by hand.

I would release the upgrade separately from other features. If something goes wrong, we then know the reason immediately and can easily go back.
