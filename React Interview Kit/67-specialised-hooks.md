---
title: "Specialised Hooks: useSyncExternalStore, useId & More"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# Specialised Hooks: useSyncExternalStore, useId & More

# 11.5 - Specialised Hooks: useSyncExternalStore, useId & More

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "What is useId for? Can I use it as a key?" | 🟡 | ★★★☆☆ |
| "What is useSyncExternalStore?" | 🔴 | ★★★☆☆ |
| "What is a stale closure?" | 🟡🔴 | ★★★★★ |
| "What does useEffectEvent solve?" | 🔴 | ★★★☆☆ |
| "How does React know which useState is which?" | 🟡🔴 | ★★★★☆ |

---

## How Hooks Work Inside

React stores a component's hooks as a **list, in call order**. It doesn't know your variable names. On every render, the first `useState` call gets the first slot, the second call gets the second slot, and so on.

```text
First render:   useState('name') → slot 1   useState(0) → slot 2   useEffect → slot 3
Second render:  useState('name') → slot 1   useState(0) → slot 2   useEffect → slot 3
```

If an `if` skips the first hook, every later hook reads the wrong slot. That is the reason for the "top level only" rule.

---

## Stale Closures

Each render creates new functions, and each function remembers the values **from its own render**. A callback created in an old render still sees the old values.

```jsx
function Chat({ onSend }) {
  const [text, setText] = useState('');

  useEffect(() => {
    const id = setInterval(() => {
      console.log(text);   // always '' : this function is from the first render
    }, 1000);
    return () => clearInterval(id);
  }, []);                  // the lint rule warns about this

  return <input value={text} onChange={(e) => setText(e.target.value)} />;
}
```

**How to fix it, in order of preference:**

1. Add the value to the dependency array, if re-running is fine.
2. Use the updater form, `setCount(c => c + 1)`, if you only need the previous state.
3. Use `useEffectEvent`, if the Effect must not re-run but needs the latest value.
4. Before React 19.2, keep the latest value in a ref that you update in an Effect.

---

## useEffectEvent (React 19.2+)

```jsx
function useInterval(callback, delay) {
  const onTick = useEffectEvent(callback);   // always runs the latest callback

  useEffect(() => {
    if (delay === null) return;              // null means paused
    const id = setInterval(() => onTick(), delay);
    return () => clearInterval(id);
  }, [delay]);                               // a new callback does not restart the timer
}
```

Rules: call it only from Effects, don't pass it to other components, and don't list it as a dependency.

---

## useId

Makes an id that is unique on the page and the **same on server and client**. Use it to connect a label or an error message to an input.

```jsx
function TextField({ label, error, ...props }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={`${id}-error`} {...props} />
      <span id={`${id}-error`}>{error}</span>
    </div>
  );
}
```

**Not for list keys.** A key must come from your data. `useId` belongs to the component, not to the item.

---

## useSyncExternalStore

Reads data that lives **outside** React and can change by itself: a browser API or a store. State libraries like Redux and Zustand use it inside.

```jsx
function subscribe(callback) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function useOnlineStatus() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,   // value in the browser
    () => true                // value during server rendering
  );
}
```

**Why not `useState` + `useEffect`?**

- The store can change between the render and the Effect. You would miss that update.
- With concurrent rendering, two components could read different values in the same render. This is called **tearing**. This hook prevents it.
- It has a proper answer for server rendering.

**The trap:** `getSnapshot` must return the **same reference** when nothing changed. Returning a new object each time, like `() => ({ width: window.innerWidth })`, causes an infinite loop.

---

## The Rare Ones

| Hook | One line |
| --- | --- |
| `useImperativeHandle` | Give the parent a small custom API through a ref, like `{ focus, clear }` |
| `useInsertionEffect` | For CSS-in-JS libraries to inject styles. Not for app code |
| `useDebugValue` | Shows a label for a custom hook in React DevTools |

---

## 🗣️ Interview Answer

> "A stale closure happens when a function keeps using values from the render that created it. It usually shows up in intervals, listeners, and effects with missing dependencies. My first fix is the correct dependency array. If I only need the previous state, I use the updater function. If the effect shouldn't restart but needs the latest value, I use useEffectEvent, or a ref in older versions."

---

## ✅ Key Takeaways

- Hooks are matched by **call order**. That is why they can't be conditional.
- **Stale closure:** a function sees the values of the render that created it.
- `useEffectEvent` reads the latest values without re-running the Effect.
- `useId` is for accessibility ids, never for keys.
- `useSyncExternalStore` is the safe way to read outside data. Return a stable snapshot.

---

## Learn More

- [useSyncExternalStore react.dev](https://react.dev/reference/react/useSyncExternalStore)
- [useId react.dev](https://react.dev/reference/react/useId)
- [useEffectEvent react.dev](https://react.dev/reference/react/useEffectEvent)
- [Separating Events from Effects react.dev](https://react.dev/learn/separating-events-from-effects)
