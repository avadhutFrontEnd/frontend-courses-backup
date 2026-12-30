---
title: "SSR, Hydration, Server Components & Next.js"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# SSR, Hydration, Server Components & Next.js

# 11.3 - SSR, Hydration, Server Components & Next.js

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "CSR vs SSR vs SSG vs ISR?" | 🟡 | ★★★★★ |
| "What is hydration? What is a hydration error?" | 🟡🔴 | ★★★★★ |
| "What are React Server Components?" | 🟡🔴 | ★★★★★ |
| "Server Components vs SSR?" | 🔴 | ★★★★☆ |
| "When do you add 'use client'?" | 🟡🔴 | ★★★★☆ |
| "How do you fetch and cache data in Next.js?" | 🟡🔴 | ★★★★☆ |

---

## Where Can HTML Be Made?

| | When the HTML is made | Good for |
| --- | --- | --- |
| **CSR** | In the browser, after JavaScript loads | Dashboards and tools behind a login |
| **SSG** | At build time | Docs, blogs, marketing pages |
| **ISR** | At build time, then again in the background after some time | Product pages that change a few times a day |
| **SSR** | On each request | Pages with per-user or very fresh data that also need fast first content |
| **Streaming SSR** | On each request, sent in pieces | Pages where one part is slow |

These are choices **per page**, not per app. A shop can have static marketing pages, ISR product pages, and a client-rendered admin.

---

## Hydration

The server sends HTML, so the user sees content early. That HTML has no event handlers. When the JavaScript arrives, React runs the components in the browser, matches the result with the existing HTML, and attaches the handlers. That is **hydration**.

So a page can look ready before it reacts to clicks. Less client JavaScript makes that gap shorter.

### Hydration errors

The first client render must produce the **same output** as the server. If it doesn't, React warns, and it may throw away the server HTML up to the nearest Suspense boundary and render again on the client.

**Common causes:**

- `new Date()`, `Math.random()`, or a time zone or locale that differs from the server
- `typeof window !== 'undefined'` checks inside render
- Reading `localStorage` for the first render
- Invalid HTML, like a `<div>` inside a `<p>`. The browser moves the tags before React sees them
- A browser extension that edits the page

**Fixes:**

```jsx
// Show browser-only values after hydration
function LastVisit() {
  const [text, setText] = useState(null);   // same on server and first client render
  useEffect(() => {
    setText(localStorage.getItem('lastVisit'));
  }, []);
  return <p>{text ?? '—'}</p>;
}
```

- Use `useId` for ids, not a random number or a counter.
- Use `useSyncExternalStore` with a server snapshot for browser stores.
- `suppressHydrationWarning` is for one element with text that must differ, like a timestamp. It only hides the warning.

---

## React Server Components

A **Server Component** runs only on the server, or at build time. Its code is never sent to the browser. What the browser gets is the rendered result.

```tsx
// app/products/page.tsx - a Server Component (the default in the App Router)
export default async function ProductsPage() {
  const products = await db.product.findMany();   // direct database access

  return (
    <ul>
      {products.map((p) => (
        <li key={p.id}>
          {p.name} <AddToCart productId={p.id} />
        </li>
      ))}
    </ul>
  );
}
```

```tsx
// app/products/AddToCart.tsx - needs a click handler, so it runs on the client
'use client';
import { useState } from 'react';

export function AddToCart({ productId }: { productId: string }) {
  const [added, setAdded] = useState(false);
  return <button onClick={() => setAdded(true)}>{added ? 'Added' : 'Add to cart'}</button>;
}
```

| | Server Component | Client Component |
| --- | --- | --- |
| `async` / `await` in the component | Yes | No, use `use` or a library |
| Database, secrets, file system | Yes | **Never** |
| `useState`, `useEffect`, event handlers | No | Yes |
| Browser APIs | No | Yes, in Effects and handlers |
| JavaScript sent to the browser | None for its own code | Yes |

### Server Components are not the same as SSR

This is the most common follow-up.

- **SSR** makes the first HTML from your components. Their code still goes to the browser and hydrates.
- **Server Components** never go to the browser and never hydrate.
- They work together. In Next.js, Client Components are **also** rendered on the server for the first HTML. So "Client Component" doesn't mean "only runs in the browser".

### Rules for `'use client'`

- It marks a **boundary**. That file and everything it imports becomes client code. You don't need it in every file below.
- Put it as low in the tree as you can: on the button, not on the page.
- Props from server to client must be **serializable**. Plain data, dates, promises, and JSX are fine. Normal functions and class instances are not.
- A Client Component can't import a Server Component, but it can receive one as `children`.

```tsx
// Modal is a Client Component. Cart stays a Server Component.
<Modal>
  <Cart />
</Modal>
```

**Security:** every prop you pass to a Client Component is visible in the browser. Don't pass the whole `user` row when you need the name.

---

## Streaming With Suspense

Without streaming, one slow query delays the whole page. With Suspense, the server sends the fast parts first and the slow part later.

```tsx
export default function Page() {
  return (
    <>
      <ProductDetails />
      <Suspense fallback={<ReviewsSkeleton />}>
        <Reviews />   {/* slow query, arrives later in the same response */}
      </Suspense>
    </>
  );
}
```

Avoid waterfalls. If two requests don't depend on each other, start both: `const [user, orders] = await Promise.all([getUser(id), getOrders(id)])`.

---

## Server Functions (Server Actions)

A function marked `'use server'` runs on the server but can be called from the client. Next.js turns it into a POST endpoint.

```tsx
'use server';
import { revalidatePath } from 'next/cache';

export async function renameProject(projectId: string, formData: FormData) {
  const user = await requireUser();                       // 1. who is it?
  const name = NameSchema.parse(formData.get('name'));    // 2. is the input valid?
  await db.project.update({
    where: { id: projectId, ownerId: user.id },           // 3. is it theirs?
    data: { name },
  });
  revalidatePath('/projects');
}
```

**Treat it like a public API.** Anyone can call it with any arguments. Hiding the button is not protection.

**When I would still write an API route:** a mobile app or another service needs it, it's a webhook, or it needs normal HTTP caching.

---

## Next.js: What a Mid-Level Developer Should Know

| File in `app/` | Purpose |
| --- | --- |
| `page.tsx` | The page for a URL |
| `layout.tsx` | Shared UI. Stays mounted while you move between its pages |
| `loading.tsx` | Suspense fallback for the segment |
| `error.tsx` | Error boundary for the segment. Must be a Client Component |
| `not-found.tsx` | UI for `notFound()` |
| `route.ts` | API endpoint |
| `proxy.ts` | Runs before a request. Called `middleware.ts` before Next.js 16 |

**`params` and `searchParams` are promises** since Next.js 15: `const { id } = await params;`

### Caching

This changed a lot between versions, so say which version you mean.

- **Next.js 14:** `fetch` was cached by default. This surprised many people.
- **Next.js 15 and later:** `fetch` is not cached by default. You opt in with `cache: 'force-cache'` or `next: { revalidate: 60 }`.
- **Next.js 16:** with `cacheComponents` turned on, you mark what to cache with the `'use cache'` directive, and set how long with `cacheLife`.

After a change, clear old data with `revalidatePath` or tags. **Never cache per-user data in a shared cache.**

### Auth

Check the session close to the data: in the page, the Server Function, and the API route. A check in `proxy.ts` is fine for a quick redirect, but it must not be the only one. A layout is also a bad place, because it doesn't re-run on every navigation.

---

## ⚡ Common Mistakes

**Mistake 1: `'use client'` at the top of the page.** The whole tree becomes client code and you lose the benefit.

**Mistake 2: Calling your own API route from a Server Component.** You are already on the server. Call the function or the database directly.

**Mistake 3: A secret in a `NEXT_PUBLIC_` variable.** Those are written into the browser bundle. Add `import 'server-only'` to files that must never reach the client.

**Mistake 4: Fixing a hydration error with `suppressHydrationWarning`.** Find the value that differs.

---

## 🗣️ Interview Answer

> "Server Components run only on the server, so their code never reaches the browser and they can read the database directly. Client Components are for state, effects, and event handlers. That's different from SSR, which makes the first HTML but still ships and hydrates the component code. In practice I keep pages as Server Components and add 'use client' only on small interactive parts. I wrap slow sections in Suspense so the rest of the page streams first. And I treat every Server Function like a public endpoint: check the user, validate the input, check ownership."

---

## ✅ Key Takeaways

- Choose CSR, SSG, ISR, or SSR **per page**.
- **Hydration** attaches React to server HTML. Server and first client render must match.
- **Server Components** ship no JavaScript of their own. SSR and Server Components are different things.
- `'use client'` is a boundary. Keep it low. Props across it must be serializable and are public.
- **Server Functions are public endpoints.** Authenticate, validate, authorize.
- Next.js caching defaults depend on the version.

---

## Learn More

- [Server Components react.dev](https://react.dev/reference/rsc/server-components)
- ['use client' react.dev](https://react.dev/reference/rsc/use-client)
- [hydrateRoot react.dev](https://react.dev/reference/react-dom/client/hydrateRoot)
- [Next.js docs nextjs.org](https://nextjs.org/docs/app)
