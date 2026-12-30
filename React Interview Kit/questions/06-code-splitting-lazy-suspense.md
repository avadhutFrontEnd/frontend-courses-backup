# Code Splitting with React.lazy and Suspense

Same theme: load less JavaScript up front by splitting routes and heavy widgets.

Came up in **Round 1** (concepts) and **Round 2** (performance discussion).

---

## Discussion: React.lazy + Suspense for a heavy route

**Ask:** How would you code-split a heavy route with `React.lazy` and `Suspense`?

**Answer:**

I would load the route component with a dynamic import, so that its code goes into a separate file and not into the main bundle. `React.lazy` turns that import into a component, and `Suspense` shows a fallback while the file is being downloaded.

```jsx
const ReportsPage = React.lazy(() => import("./ReportsPage"));

function App() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Routes>
        <Route path="/reports" element={<ReportsPage />} />
      </Routes>
    </Suspense>
  );
}
```

I would begin at the route level, because that usually gives the largest reduction in the initial download. A user who opens the home page should not have to download the reports page.

After that, I would look for heavy components that only some screens need, such as charts, PDF viewers, or text editors. I would use a bundle analyzer to decide where a split is worthwhile, because splitting everything creates many small requests without a real benefit.

---

## Discussion: What if the chunk fails to load?

**Ask:** `Suspense` shows the loading state. What about failure?

**Answer:**

`Suspense` only handles the waiting state. If the download fails, `React.lazy` throws an error, and we need an Error Boundary to catch it. So the two should always be used together.

This failure is quite common in practice. It can happen on a weak network, and it can also happen right after a deployment, when an open tab asks for a file that no longer exists on the server.

In the fallback, I would show a short explanation and a button to reload the page, because a reload fetches the latest version of the application.

---

## Discussion: How do you hide the loading delay?

**Ask:** How can you make a lazy-loaded page feel fast?

**Answer:**

The best approach is to start the download before the user needs it. When the user hovers over or focuses a link, I can call `import("./ReportsPage")`. The browser downloads the file once, and by the time the user clicks, it is often ready.

I would also place `Suspense` around the page content and not around the whole application, so the navigation stays visible while the page loads. Content that is visible immediately should not be lazy-loaded at all, because that makes the largest element appear later.

There are two technical details to remember. The `lazy` call must be outside the component, because otherwise every render creates a new component and its state is lost. It also expects a default export. For a named export, I would write `import("./Chart").then((m) => ({ default: m.Chart }))`.
