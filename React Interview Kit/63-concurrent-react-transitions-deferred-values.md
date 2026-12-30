---
title: "Concurrent React: Transitions & Deferred Values"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# Concurrent React: Transitions & Deferred Values

# 11.1 - Concurrent React: Transitions & Deferred Values

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "What changed in React 18?" | 🟡 | ★★★★★ |
| "What is concurrent rendering?" | 🟡🔴 | ★★★★☆ |
| "What is useTransition? When would you use it?" | 🟡🔴 | ★★★★☆ |
| "useTransition vs useDeferredValue?" | 🔴 | ★★★★☆ |
| "How is this different from debouncing?" | 🟡🔴 | ★★★★☆ |

---

## The Problem

A user types in a search box. Each key press updates the input **and** re-renders a list of thousands of rows. Before concurrent rendering, React had to finish the list before the browser could show the next letter. Typing felt stuck.

The input is urgent. The list is not. Concurrent React lets you say so.

---

## What Concurrent Rendering Means

React can **pause** a render, do something more urgent, and then continue or start again. It is still one thread. Nothing runs in parallel.

- **Urgent updates:** typing, clicking, dragging. The user expects an instant response.
- **Transitions:** showing search results, switching tabs, opening a page. A small delay is fine.

The commit is never interrupted, so the user never sees a half-updated screen.

This is only used for updates you mark as non-urgent (and for Suspense). A normal `setState` still renders in one go.

Because React may start a render and throw it away, **components must be pure**. A component that changes outside data while rendering will misbehave.

---

## useTransition

Use it when **you own the state update**.

```jsx
function Tabs() {
  const [tab, setTab] = useState('home');
  const [isPending, startTransition] = useTransition();

  const selectTab = (next) => {
    startTransition(() => {
      setTab(next);   // rendering the new tab can be interrupted
    });
  };

  return (
    <>
      <button onClick={() => selectTab('home')}>Home</button>
      <button onClick={() => selectTab('reports')}>Reports</button>
      <div style={{ opacity: isPending ? 0.6 : 1 }}>
        {tab === 'home' ? <Home /> : <SlowReports />}
      </div>
    </>
  );
}
```

If the user clicks Reports and then Home, React drops the Reports render and goes back to Home. `isPending` lets you show that something is on the way.

**Transitions also keep old content on screen.** If the new tab suspends (lazy code or data), React keeps showing the old tab instead of replacing it with a spinner.

---

## useDeferredValue

Use it when you **receive a value** and can't control the update, for example a prop.

```jsx
const SlowList = memo(function SlowList({ query }) {
  const rows = allRows.filter((row) => row.includes(query));
  return <ul>{rows.map((row) => <li key={row}>{row}</li>)}</ul>;
});

function Search() {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const isStale = query !== deferredQuery;

  return (
    <>
      <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search" />
      <div style={{ opacity: isStale ? 0.6 : 1 }}>
        <SlowList query={deferredQuery} />
      </div>
    </>
  );
}
```

React first renders with the new `query` and the **old** `deferredQuery`, so the input updates right away. Then it renders the list with the new value in the background. A new key press interrupts that and starts over.

**The `memo` matters.** Without it (or React Compiler), `SlowList` re-renders in the first urgent pass too, and nothing is saved.

---

## Which One Do I Use?

| | `useTransition` | `useDeferredValue` | Debounce |
| --- | --- | --- | --- |
| What you wrap | The state update | A value | A value or function |
| Delay | None fixed. As fast as the device allows | None fixed | Fixed, like 300ms |
| Cuts network requests? | No | No | **Yes** |
| Fixes a slow render? | Yes, keeps the UI responsive | Yes, keeps the UI responsive | Partly. The freeze still comes, just later |
| Tells you it's pending? | `isPending` | Compare the two values | No |

**Simple rule:** slow **rendering** → transition or deferred value. Too many **requests** → debounce. A search page can need both.

---

## Automatic Batching and flushSync

React 18 groups all state updates into one render, even inside `setTimeout`, promises, and native events. Before that, only React event handlers were batched.

If you must read the updated DOM right away, `flushSync` forces the update:

```jsx
import { flushSync } from 'react-dom';

const addMessage = (text) => {
  flushSync(() => setMessages((prev) => [...prev, text]));
  listRef.current.lastElementChild.scrollIntoView();   // the new row exists now
};
```

Use it rarely. It is slower because it skips batching.

---

## ⚡ Common Mistakes

**Mistake 1: Putting the input's own state in a transition.** `startTransition(() => setQuery(value))` makes typing lag. The text box update must stay urgent.

**Mistake 2: Doing the heavy work inside `startTransition`.** The function you pass runs immediately. Only the **re-render** it causes is low priority. A slow loop inside it still blocks.

**Mistake 3: Expecting it to make things faster.** The total work is the same or more. The page only stays responsive while it happens.

**Mistake 4: One huge component.** React pauses between components, not in the middle of one. If a single component takes 300ms, a transition can't help. Split it, or virtualize the list.

**Mistake 5: State updates after `await`.** In React 19, updates after an `await` inside a transition need another `startTransition` around them to count as part of it.

---

## 🗣️ Interview Answer

> "Concurrent rendering lets React pause a low-priority render when something urgent happens, like typing. I mark non-urgent work with useTransition when I own the state update, or useDeferredValue when I only receive the value. For example, in a search page the input stays urgent and the slow list renders in a transition. It doesn't make the work faster. It keeps the page responsive. It also doesn't reduce API calls, so for that I would still debounce."

---

## ✅ Key Takeaways

- React can pause and restart a low-priority render. The commit is never interrupted.
- **useTransition** wraps an update. **useDeferredValue** wraps a value and needs a memoized child.
- Transitions keep the old screen visible instead of flashing a Suspense fallback.
- Slow render → transition. Too many requests → debounce.
- React 18 batches updates everywhere. `flushSync` is the rare escape hatch.
- Components must be pure, because a render can run more than once.

---

## Learn More

- [useTransition react.dev](https://react.dev/reference/react/useTransition)
- [useDeferredValue react.dev](https://react.dev/reference/react/useDeferredValue)
- [React 18 release post react.dev](https://react.dev/blog/2022/03/29/react-v18)
