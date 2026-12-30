# useEffect Cleanup and Subscriptions

Same theme: what the cleanup function prevents when you subscribe to something outside React.

Came up in **Round 1: Online Assessment** (concepts asked in that round).

---

## Discussion: What does `useEffect` cleanup prevent in subscriptions?

**Ask:** What does the cleanup function in `useEffect` prevent when you set up a subscription?

**Answer:**

The cleanup function prevents memory leaks and outdated updates. When an Effect subscribes to something outside React, such as a window event, a WebSocket, or a timer, that subscription keeps running until we stop it. React cannot stop it for us.

React calls the cleanup when the component unmounts, and also before the Effect runs again because a dependency changed.

```js
useEffect(() => {
  const onResize = () => setWidth(window.innerWidth);
  window.addEventListener("resize", onResize);

  return () => {
    window.removeEventListener("resize", onResize);
  };
}, []);
```

In this example, if we forgot to remove the listener, every mount would add another one. The old listeners would keep running and would hold the old component in memory. In the same way, a request that is not cancelled can finish late and replace newer data on the screen.

**One line for the interview:** Cleanup ends the old subscription, so an old Effect cannot affect the page after the component has moved on.

---

## Coding: Clean up a fetch

**Ask:** `userId` changes quickly. Make sure the old response can't win.

**Answer:**

```jsx
useEffect(() => {
  const controller = new AbortController();

  fetch(`/api/users/${userId}`, { signal: controller.signal })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(setUser)
    .catch((error) => {
      if (error.name !== "AbortError") setError(error);
    });

  return () => controller.abort();
}, [userId]);
```

I create an `AbortController` inside the Effect and pass its signal to `fetch`. When `userId` changes, React runs the cleanup first, which aborts the previous request. Only then does the new Effect start its own request. As a result, a slow response for the old user can never replace the data of the new user.

Aborting a request makes the promise reject with an `AbortError`. That is not a real failure, so I check for it and do not show an error message.

If the API I am using cannot be cancelled, I can use a flag instead. I declare `let ignore = false`, set it to `true` in the cleanup, and check it before updating the state.

---

## Discussion: Why does my Effect run twice in development?

**Ask:** My Effect runs twice when the page loads. Is that a bug?

**Answer:**

It is not a bug. In development, StrictMode deliberately runs every Effect, then its cleanup, and then the Effect once more. It does this to reveal a missing cleanup early. In production, the Effect runs only once on mount.

If running twice causes a visible problem, such as two open connections, then the cleanup is missing or incomplete. The right solution is to fix the cleanup. I would not use a ref to block the second run, because that only hides the real problem.

Some work does not belong to a component at all, for example starting an analytics library. I would do that once, outside React.
