# SSR, Next.js, and Server Components

Same theme: where does this code run, and what does the browser download?

Chapter: [65](../65-ssr-hydration-server-components-nextjs.md)

---

## Discussion: CSR vs SSR vs SSG vs ISR (Must know)

**Ask:** Explain them with an example for each.

**Answer:**

The difference is where and when the HTML is created.

With client-side rendering, the browser builds the page after loading the JavaScript. This is suitable for an internal dashboard, where search engines do not matter. With static generation, the HTML is created once during the build, which is ideal for documentation or a blog. Incremental regeneration works in the same way, but the page is renewed in the background after a certain time, so it fits product pages. With server-side rendering, the HTML is created for each request, which is useful when the content is personal or must be very fresh.

The decision is made for each page and not for the whole application. I would choose the most static option that still meets the requirements, because it is the fastest and the cheapest to run.

---

## Discussion: What is hydration? (Must know)

**Ask:** What is hydration?

**Answer:**

When a page is rendered on the server, the browser receives finished HTML and can show it immediately. At that moment, however, the buttons do not work yet, because no JavaScript is connected to them.

Hydration is the step in which React runs the components in the browser, compares the result with the existing HTML, and attaches the event handlers. After that, the page is interactive.

The gap between seeing the page and being able to use it can be noticeable on a slow phone. Sending less JavaScript makes it shorter, and that is one of the main reasons for Server Components.

---

## Discussion: Fix "Hydration failed" (Must know)

**Ask:** You see a hydration error. How do you find the cause?

**Answer:**

This error means that the first render in the browser produced something different from the HTML of the server. I would start with the error message, because React 19 shows exactly which part does not match.

Typical causes are dates formatted in a different time zone, random values, and code that checks for `window` or reads `localStorage` during rendering. Invalid HTML, such as a `div` inside a `p`, can also be the reason, because the browser corrects it. Sometimes it is only a browser extension that changed the page.

The usual fix is to render the same content on both sides first and to add the browser-specific value in an Effect. I would use `suppressHydrationWarning` only for a single value that is expected to differ, such as a timestamp, because it hides the warning and does not solve the cause.

---

## Discussion: Server Components vs SSR (Must know)

**Ask:** Are Server Components the same as server-side rendering?

**Answer:**

No, they are different ideas that work together. Server-side rendering creates the first HTML from the components, but the code of those components is still sent to the browser, where it is hydrated.

A Server Component runs only on the server. Its code is never sent to the browser and it is never hydrated. It can therefore read directly from a database, and a large library used inside it does not increase the bundle. In return, it cannot use state, Effects, or event handlers.

The name "Client Component" is a little misleading. In Next.js, these components are also rendered on the server for the first HTML. The name means that they additionally run in the browser.

---

## Discussion: When do you add `'use client'`? (Must know)

**Ask:** When do you need `'use client'`, and where do you put it?

**Answer:**

I add it when a component needs state, Effects, event handlers, or a browser API. All other components can remain Server Components.

The directive marks a boundary. The file and everything it imports become part of the code that is sent to the browser. For that reason, I place it as low in the tree as possible. If only the button on a page is interactive, only the button should be a Client Component.

If an interactive component has to contain server content, for example a modal that shows a cart, I pass that content as `children`. It is then still rendered on the server.

---

## Discussion: What can you pass from server to client? (Likely)

**Ask:** Which props can a Server Component pass to a Client Component?

**Answer:**

The props have to be sent over the network, so they must be serializable. This includes strings, numbers, plain objects, arrays, dates, promises, and JSX.

Normal functions and instances of my own classes cannot be passed. The exception is a Server Function, because React only sends a reference to it, and the function still runs on the server.

Security is also important here. Everything I pass is visible in the browser, even if it does not appear on the screen. If a component only needs the name, I would pass the name and not the complete user record from the database.

---

## Discussion: Are Server Actions safe? (Must know)

**Ask:** Are Server Actions safe?

**Answer:**

They are safe only if I treat them like a public API. Next.js creates an endpoint for each action, and anybody can call that endpoint with any values, even if the button is hidden in the interface.

Every action therefore needs three checks. It has to verify who the user is, validate the input, and make sure that this user is allowed to change this particular record.

Next.js does provide some protection, for example by comparing the origin of the request. The checks for the user and the data are still my responsibility.

---

## Discussion: Server Action or API route? (Likely)

**Ask:** When would you use a Server Action, and when an API route?

**Answer:**

I would use a Server Action when our own interface changes something, for example when the user renames a project. It works directly with forms, needs little code, and keeps the types between client and server.

I would write an API route when somebody else needs the endpoint. That could be a mobile app, a webhook from a payment provider, or another team. These need a stable address and a documented format.

I would use neither of them just to load data for a page. A Server Component can read from the database or call the service function directly.

---

## Discussion: How does caching work in Next.js? (Likely)

**Ask:** How does Next.js cache data?

**Answer:**

My first question would be which version the project uses, because the behaviour has changed several times. In version 14, `fetch` requests were cached by default, and many developers were surprised by outdated data. Since version 15, they are not cached unless I ask for it. Version 16 adds the `'use cache'` directive when `cacheComponents` is enabled, so I mark explicitly what should be cached.

After a change, I have to clear the affected data, either with `revalidatePath` for a page or by revalidating a tag that several pages share.

The most important rule is that data belonging to one user must never be placed in a shared cache, because another user could then see it.

---

## Discussion: One slow query delays the whole page (Must know)

**Ask:** One slow database query delays the entire page. What do you do?

**Answer:**

I would move the slow part into its own component and wrap it in `Suspense`. The server can then send the rest of the page immediately and add the slow part to the same response when it is ready. The user sees useful content much earlier.

The fallback should have about the same size as the final content, because otherwise the page jumps when it arrives. I would also check that independent queries are started together and not one after another.

Streaming improves how the page feels, but the query is still slow. I would look at the query itself afterwards, for example for a missing index.

---

## Discussion: Next.js or Vite + React? (Must know)

**Ask:** How do you decide between Next.js and a plain React application with Vite?

**Answer:**

I would choose Next.js when the pages are public and should be found by search engines, when the first load has to be fast, or when frontend and backend should live in one project.

I would choose Vite when the application is behind a login and there is already a separate backend. The result is a set of static files that can be hosted almost anywhere, and the setup is easy to understand.

Next.js brings real benefits, but it also adds a server to operate and caching rules to learn. If the project does not need those benefits, the additional complexity is not justified.
