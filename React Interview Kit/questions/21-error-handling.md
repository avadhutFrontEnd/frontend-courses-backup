# Error Handling

Same theme: what the user sees when something breaks, and how you find out about it.

Chapter: [10](../10-error-boundaries-handling-errors-gracefully.md)

---

## Discussion: What is an Error Boundary? (Must know)

**Ask:** What is an Error Boundary?

**Answer:**

An Error Boundary is a component that catches errors which occur while its children are rendering. It then shows a fallback in their place.

Without one, a single error during rendering removes the entire application from the page, and the user sees a blank screen. With a boundary, only the affected part is replaced, and the rest continues to work.

There is still no hook for this. I either write a class component with `getDerivedStateFromError`, or I use the package `react-error-boundary`, which is what I would choose in most projects.

---

## Discussion: What does it not catch? (Must know)

**Ask:** Which errors does an Error Boundary not catch?

**Answer:**

It only catches errors that happen while React is rendering or running lifecycle methods and Effects. Errors in an event handler are not caught, so I need a normal `try` and `catch` there. The same applies to errors in a `setTimeout` or in most asynchronous code, because React is no longer involved at that point.

It also does not catch errors in its own code or errors during server rendering.

There are two useful exceptions. If an error occurs inside a transition started with `useTransition`, or if a promise read with `use` is rejected, the error does reach the boundary.

---

## Discussion: Where do you put them? (Must know)

**Ask:** Where in the application would you place Error Boundaries?

**Answer:**

I would use several levels. One boundary at the top of the application is the last safety net, so the user never sees a blank page. Another one around the content of each route keeps the navigation usable when a single page fails.

In addition, I would protect parts that are more likely to fail or are independent of the rest, such as a chart or a third-party widget. If the chart fails, the other parts of the dashboard should remain visible.

Each fallback should explain what happened and offer a next step, such as trying again. The boundary should also be reset when the user moves to another page, because otherwise the error message stays on the screen.

---

## Coding: Send an async error to the boundary (Likely)

**Ask:** An API call in a click handler fails. How can you show the Error Boundary?

**Answer:**

```jsx
function useThrowToBoundary() {
  const [, setState] = useState(null);
  return useCallback((error) => {
    setState(() => { throw error; });   // thrown while React renders
  }, []);
}
```

An Error Boundary does not see an error in an event handler, because it does not happen during rendering. This hook uses a small trick. It passes an updater function to the state setter, and React runs that function while it is rendering. The error is then thrown during the render, and the nearest boundary catches it.

In a real project, I would use `react-error-boundary`, which offers the same thing as `showBoundary`.

I would only do this for errors after which the page cannot continue. For a failed save, a message next to the button is better.

---

## Discussion: Which errors do you show to the user? (Likely)

**Ask:** How do you decide what the user sees when something fails?

**Answer:**

I distinguish three kinds of errors. Some are expected, such as a wrong password or a product that is sold out. Here the user can do something, so I show a clear message close to the action.

Others are temporary, such as a lost connection. In that case, I explain the problem and offer a button to try again, and I keep everything the user has entered.

The third kind is a bug in our code. The user cannot fix it, so I show a general message and possibly an error ID that support can look up. I would never show a stack trace, because it does not help the user and can reveal internal details.

---

## Discussion: How do you find errors in production? (Must know)

**Ask:** How do you find out that users have errors in production?

**Answer:**

I would use an error tracking service such as Sentry. React 19 offers the options `onCaughtError` and `onUncaughtError` on `createRoot`, so I can report both kinds of render errors. Rejected promises that nobody handles are collected through the `unhandledrejection` event.

The production code is minified, so I would upload the source maps to the service to get readable stack traces, without making them public. Each report should contain the release and the page, because then we can see which deployment introduced a problem.

I would remove personal data before anything is sent. For alerts, I would react to a sudden increase in errors, because a message for every single one is soon ignored.

---

## Discussion: Users see a chunk load error after a deploy (Must know)

**Ask:** "Failed to fetch dynamically imported module". Why?

**Answer:**

This happens when a user still has the old version of the application open. The old page refers to files with old names, and the new deployment has removed them from the server. As soon as the user opens a lazy-loaded page, the download fails.

The best prevention is to keep the files of previous releases available for some time. In addition, I would catch the error in an Error Boundary and offer to reload the page. If the reload happens automatically, it must happen only once, because otherwise it could repeat forever.

Correct caching is also part of the solution. The files with a hash in their name can be cached for a very long time, but the browser should always check whether `index.html` is still current.
