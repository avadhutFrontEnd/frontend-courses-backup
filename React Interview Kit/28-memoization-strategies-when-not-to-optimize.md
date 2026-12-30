---
title: "Memoization Strategies & When NOT to Optimize"
source: https://www.geekyfrontend.in/learn/react-interview-kit/memoization-strategies-when-not-to-optimize
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Memoization Strategies & When NOT to Optimize

*5 min read · Updated 24 Mar 2026 Topic 28 of 62 Bookmark Mark done 5 · Topic 28 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/memoization-strategies-when-not-to-optimize](https://www.geekyfrontend.in/learn/react-interview-kit/memoization-strategies-when-not-to-optimize)

---

# 5.4 - Memoization Strategies & When NOT to Optimize

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "When should you use React.memo / useMemo / useCallback?" | 🟡🔴 | ★★★★★ |
| "What is the cost of memoization?" | 🔴 | ★★★★☆ |
| "When is memoization harmful?" | 🔴 | ★★★☆☆ |

---

## The Cost of Memoization

Every memoization tool has a runtime cost. React.memo must shallow-compare all props on every render. useMemo must compare dependencies and store the cached value. useCallback must compare dependencies and store the function.

The prop comparison itself is cheap. The real costs are memory, harder-to-read code, and dependency arrays that can go wrong. If the props change on most renders, you pay for the comparison and still render. The optimization only pays off when the render is expensive enough that skipping it saves more time than the comparison costs.

---

## The Decision Flowchart

Before memoizing anything, ask these questions in order:

**Is the component actually slow?** Profile it with React DevTools. If the render takes under 1ms, don't touch it.

**Can you fix it by restructuring?** Moving state down or splitting components is free. Try that first.

**Is it re-rendering with the same props?** If props change on every render anyway, memoization is wasted because the component would re-render regardless.

**Is it a leaf component or does it have an expensive subtree?** Memoizing a component that renders 50 children is more valuable than memoizing one that renders a single `<p>` tag.

Only after answering all of these should you reach for React.memo, useMemo, or useCallback.

---

## When Memoization Actually Helps

Real scenarios where memoization provides measurable benefit:

1. **A component renders a large list or complex chart**, and its parent re-renders frequently due to unrelated state changes. Wrapping the expensive component in React.memo skips the re-render.
2. **A computation filters or sorts a large dataset**, and the source data doesn't change on every render. useMemo caches the result so sorting 10,000 items happens once, not on every keystroke in an unrelated input.
3. **A callback function is passed to a React.memo child or used as a useEffect dependency.** useCallback stabilizes the reference so the child doesn't re-render or the effect doesn't re-run unnecessarily.

---

## When Memoization Does NOT Help

Scenarios where developers add memoization without benefit:

```jsx
// ❌ Pointless: adding two numbers costs nothing
const total = useMemo(() => price + tax, [price, tax]);

// ❌ Pointless: no memoized child consumes this function
const handleClick = useCallback(() => setOpen(!open), [open]);

// ❌ Pointless: string concatenation is trivial
const fullName = useMemo(() => `${first} ${last}`, [first, last]);

// ❌ Pointless: React.memo on a component that always receives new props
const Child = React.memo(({ style }) => <div style={style} />);
// If parent creates a new style object every render, memo always re-renders
```

---

## The React Compiler

React Compiler (once called "React Forget") reached 1.0 in October 2025 and is stable. It is a build plugin that analyses your components and adds memoization automatically, often in finer pieces than you would by hand. It works with React 17 and later, and is most natural with 19.

**What changes when a project uses it:**

- New code rarely needs `useMemo`, `useCallback`, or `React.memo` for performance.
- Keep manual memoization where you need precise control, for example a value used as an Effect dependency.
- It only works on components that follow the Rules of React: pure renders, no mutation of props or state. It skips components it can't prove safe. The rules in `eslint-plugin-react-hooks` point these out.
- It does not fix slow code outside components, too much data, a long list, or a large bundle.

**Why you still learn the hooks:** many codebases don't have the compiler, and you need the same mental model to know why something re-rendered.

**Opting out:** the `"use no memo"` directive skips one component while you debug it. Treat it as temporary.

---

## ⚡ Common Mistakes

**Mistake 1: Memoizing everything "just in case."** This adds code complexity and runtime overhead without measurable benefit. Code becomes harder to read and maintain.

**Mistake 2: Memoizing the child but not the props.** React.memo is useless if you pass a new inline object or function on every render.

**Mistake 3: Treating memoization as a substitute for good architecture.** If a component re-renders 100 times per second, the fix is usually restructuring the component tree or the state model, not slapping React.memo on everything.

---

## 🗣️ Interview Answer

> "Memoization should be the last tool I reach for, not the first. React.memo, useMemo, and useCallback all have runtime costs. I profile with React DevTools first to find actual bottlenecks. If a component is slow, I try restructuring first: moving state down or splitting the component. If that doesn't help and the component receives the same props across renders, I add React.memo. I use useMemo for genuinely expensive computations on large datasets, and useCallback only when a function is passed to a React.memo child or used as a hook dependency. If the project uses React Compiler, it does most of this at build time, so I'd write plain code first and add manual memoization only where I need control."

---

## ✅ Key Takeaways

- Memoization has a **runtime cost** (comparing deps, storing values). It's not free.
- **Profile first.** Don't memoize components that render in under 1ms.
- **Restructure first.** Moving state down and splitting components is free and often more effective.
- React.memo only helps when the component **actually receives the same props** across renders.
- useMemo only helps when the computation is **genuinely expensive**.
- useCallback only helps when paired with **React.memo on the child** or as a **hook dependency**.
- **React Compiler** is stable and adds memoization at build time. It needs components that follow the Rules of React.

---

## Learn More

- [useMemo — “should you add it everywhere?” react.dev](https://react.dev/reference/react/useMemo)
- [memo — API reference react.dev](https://react.dev/reference/react/memo)
- [STOP using React.memo (when not to) YouTube](https://www.youtube.com/watch?v=N_4IjS8xOU4)
- [When NOT to use React.memo YouTube](https://www.youtube.com/watch?v=qGGu46ZoMqQ)
- [Mastering memoization (advanced) YouTube](https://www.youtube.com/watch?v=huBxeruVnAM)
