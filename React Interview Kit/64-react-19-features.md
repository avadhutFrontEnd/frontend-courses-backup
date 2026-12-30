---
title: "React 19: Actions, use, and What Changed"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# React 19: Actions, use, and What Changed

# 11.2 - React 19: Actions, use, and What Changed

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "What's new in React 19?" | 🟡🔴 | ★★★★★ |
| "What are Actions?" | 🟡🔴 | ★★★★☆ |
| "What does useActionState do?" | 🟡🔴 | ★★★★☆ |
| "What is an optimistic update? How does useOptimistic help?" | 🟡🔴 | ★★★★☆ |
| "What is the use() API?" | 🔴 | ★★★☆☆ |
| "What would you check before upgrading from 18 to 19?" | 🔴 | ★★★☆☆ |

---

## The Short List

| Feature | What it solves |
| --- | --- |
| **Actions** | Pending state, errors, and form reset for async work |
| `useActionState` | Result and pending flag of an action |
| `useFormStatus` | A submit button can know its form is sending |
| `useOptimistic` | Show the result before the server confirms |
| `use` | Read a promise or context during render |
| `ref` as a prop | No more `forwardRef` in new code |
| `<Context value>` | No more `.Provider` |
| Document metadata | Render `<title>` and `<meta>` from any component |
| React Compiler (separate package) | Automatic memoization |

Added in later 19.x releases: `<Activity>` and `useEffectEvent` (19.2), and `<ViewTransition>` and Fragment refs (19.3).

---

## Actions

An **Action** is a function you run inside a transition, usually async. React tracks the pending state for you and sends thrown errors to the nearest Error Boundary.

You can pass one straight to a form. React calls it with the `FormData`, and resets an uncontrolled form when it succeeds.

```jsx
<form action={async (formData) => {
  await saveName(formData.get('name'));
}}>
  <input name="name" />
  <button>Save</button>
</form>
```

This works in client-only apps too. It doesn't need Next.js or a server function.

---

## useActionState

It gives you the last result of the action and a pending flag. Good for forms that show server errors.

```jsx
function SignupForm({ createAccount }) {
  const [state, formAction, isPending] = useActionState(
    async (previousState, formData) => {
      const email = formData.get('email');
      const result = await createAccount(email);
      if (!result.ok) return { error: result.message, email };
      return { error: null, email: '', done: true };
    },
    { error: null, email: '' }
  );

  if (state.done) return <p>Check your inbox.</p>;

  return (
    <form action={formAction}>
      <label>Email <input name="email" type="email" defaultValue={state.email} /></label>
      {state.error && <p role="alert">{state.error}</p>}
      <button disabled={isPending}>{isPending ? 'Saving…' : 'Sign up'}</button>
    </form>
  );
}
```

Notes that come up in follow-ups:

- The first argument is the **previous state**. The form data is second. People often mix these up.
- **Return** expected errors like "email already used". **Throw** unexpected ones, so the Error Boundary shows.
- The form resets after the action, so return the typed values and put them in `defaultValue` if you want to keep them.
- Calls run one after another, in order.

---

## useFormStatus

A component **inside** a form can read whether that form is submitting. Useful for a shared submit button.

```jsx
import { useFormStatus } from 'react-dom';

function SubmitButton({ children }) {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? 'Saving…' : children}</button>;
}
```

It must be rendered inside the `<form>`. Calling it in the same component that returns the form always gives `pending: false`.

---

## useOptimistic

An optimistic update shows the expected result right away, then corrects itself if the server says no.

```jsx
function LikeButton({ liked, saveLike }) {
  const [optimisticLiked, setOptimisticLiked] = useOptimistic(liked);

  const handleClick = () => {
    startTransition(async () => {
      setOptimisticLiked(!liked);      // shows immediately
      await saveLike(!liked);          // the parent updates `liked` when this succeeds
    });
  };

  return (
    <button onClick={handleClick} aria-pressed={optimisticLiked}>
      {optimisticLiked ? 'Liked' : 'Like'}
    </button>
  );
}
```

The optimistic value only lasts while the action runs. When it ends, React shows the real `liked` value again. If the save failed, `liked` never changed, so the button goes back by itself.

**Good for:** likes, adding a comment, reordering. **Bad for:** payments, or anything the user must know really happened.

---

## use

`use` reads a promise or a context during render. Unlike hooks, you can call it inside an `if` or a loop.

```jsx
function UserName({ userPromise }) {
  const user = use(userPromise);   // suspends until it resolves
  return <h1>{user.name}</h1>;
}

<ErrorBoundary fallback={<p>Could not load.</p>}>
  <Suspense fallback={<p>Loading…</p>}>
    <UserName userPromise={userPromise} />
  </Suspense>
</ErrorBoundary>
```

**The trap:** don't create the promise during render in a Client Component. `use(fetchUser(id))` makes a new promise each time, so it never settles. Pass one in from a Server Component, a router loader, or a caching library.

---

## Newer Pieces: Activity and View Transitions

**`<Activity>`** hides part of the UI but keeps its state. Good for tabs where the user returns to a half-filled form.

```jsx
<Activity mode={tab === 'edit' ? 'visible' : 'hidden'}>
  <EditForm />
</Activity>
```

While hidden, its Effects are cleaned up and updates run at low priority. With `{tab === 'edit' && <EditForm />}`, the state would be lost. With only CSS, the Effects would keep running.

**`<ViewTransition>`** animates elements when they enter, leave, or move, using the browser's View Transition API. It reacts to updates inside a transition or Suspense, not to a plain `setState`.

---

## Upgrading From 18 to 19

What I would check:

1. Upgrade to **18.3** first. It behaves like 18.2 and warns about things React 19 removes.
2. Check that libraries support React 19, especially UI kits and anything that touches React internals.
3. Run the official codemods.
4. Look for removed APIs:

| Removed in 19 | Use instead |
| --- | --- |
| `ReactDOM.render`, `hydrate` | `createRoot`, `hydrateRoot` |
| `propTypes` (ignored) | TypeScript |
| `defaultProps` on function components | Default parameters |
| String refs, legacy context | `useRef` or callback refs, `createContext` |
| `findDOMNode` | A ref on the element |
| `act` from `react-dom/test-utils` | `act` from `react` |

`forwardRef` and `Context.Provider` still work, so those can wait.

---

## 🗣️ Interview Answer

> "The main theme of React 19 is Actions. You pass an async function to a form or a transition, and React handles the pending state, errors, and form reset. useActionState gives you the result and pending flag, useFormStatus lets a button know its form is sending, and useOptimistic shows the expected result early and goes back if it fails. There is also use, for reading a promise or context in render, and ref is now a normal prop, so new code doesn't need forwardRef. React Compiler is separate, but it is the other big change, because it removes most manual memoization."

---

## ✅ Key Takeaways

- **Actions** handle pending, errors, and reset. They work without a framework.
- `useActionState(action, initial)` returns `[state, action, isPending]`. The action receives `(previousState, formData)`.
- `useFormStatus` works only **inside** the form.
- `useOptimistic` goes back to the real value when the action ends.
- `use` can be called conditionally. Never create its promise during a client render.
- `<Activity>` hides UI, keeps state, and stops Effects.

---

## Learn More

- [React 19 release post react.dev](https://react.dev/blog/2024/12/05/react-19)
- [React 19 upgrade guide react.dev](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)
- [React 19.3 release post react.dev](https://react.dev/blog/2026/09/09/react-19-3)
- [useActionState react.dev](https://react.dev/reference/react/useActionState)
- [Activity react.dev](https://react.dev/reference/react/Activity)
