# Data Fetching

Same theme: loading data correctly when the network is slow, fails, or answers in the wrong order.

Chapters: [36](../36-fetching-data-fetch-vs-axios-vs-react-query.md), [37](../37-loading-error-empty-states.md), [68](../68-tanstack-query-deep-dive.md)

---

## Coding: Find all the bugs in this fetch (Must know)

**Ask:** Review this code.

**Answer:**

```jsx
useEffect(() => {
  fetch(`/api/users/${userId}`)
    .then((res) => res.json())
    .then((data) => setUser(data));
}, []);
```

The most visible bug is the empty dependency array. The Effect uses `userId`, but it never runs again when the user changes, so the page keeps showing the old user.

The second problem is error handling. `fetch` does not reject for a 404 or 500 response, so I have to check `res.ok` myself. There is also no `catch`, and the user sees no loading or error message.

The third problem appears once `userId` is added to the dependencies. If the user changes quickly, an old response can arrive last and replace the new data. The Effect needs a cleanup that aborts the previous request.

Finally, nothing is cached, so the same data is loaded again on every visit. In a real project, I would solve all of this with TanStack Query or with the data loading of the framework.

---

## Discussion: What is a race condition in fetching? (Must know)

**Ask:** The user clicks A, then B. The page shows A. Why?

**Answer:**

Both requests are running at the same time, and there is no guarantee that they finish in the order in which they started. In this case, the response for B arrived first and was displayed. Then the slower response for A arrived and replaced it.

The solution is to make sure that only the latest request can update the state. I can abort the previous request in the cleanup of the Effect, or I can set a flag and ignore its result.

Debouncing makes the problem less frequent, but it does not remove it. TanStack Query avoids it by design, because the results for A and B are stored under different keys.

---

## Discussion: Why TanStack Query over useEffect? (Must know)

**Ask:** Why would you use TanStack Query and not a `fetch` inside `useEffect`?

**Answer:**

Fetching in an Effect looks simple at first, but a complete solution needs much more. I have to handle loading, errors, cancelled requests, retries, caching, and refreshing. If two components need the same data, I also have to avoid sending the request twice.

TanStack Query provides all of this. I give each request a key, and every component that uses the same key shares one request and one cached result.

It does not replace `fetch`. I still write the function that makes the request, and the library decides when to call it. For a small application with a single simple request, I would not add a library.

---

## Discussion: staleTime vs gcTime (Must know)

**Ask:** What is the difference between `staleTime` and `gcTime`?

**Answer:**

`staleTime` defines how long the data is considered fresh. During that time, TanStack Query uses the cached data and does not send a new request. The default is zero, so data counts as outdated immediately.

`gcTime` defines how long data stays in memory after no component is using it any more. The default is five minutes. If the user returns within that time, the old data appears immediately.

Outdated data is not deleted. It is still shown, and a new request runs in the background. So when somebody says that the library sends too many requests, the usual solution is to set a suitable `staleTime`.

---

## Discussion: How does an optimistic update work? (Must know)

**Ask:** The user likes a post. How do you make it feel instant?

**Answer:**

I would update the screen before the server has answered, because a like almost always succeeds.

First, I cancel any running refetch for this data, so it cannot overwrite my change. Then I save the current value and write the new one into the cache, and the user sees the result immediately. If the request fails, I restore the saved value and show a short message. At the end, I refetch the data, so the screen matches the server in every case.

I would use this for small actions that are easy to undo, such as likes or changing the order of a list. I would not use it for a payment, because there the user must see only what has really been confirmed.

---

## Discussion: What are the UI states of a data screen? (Must know)

**Ask:** Which states does a screen that loads data need?

**Answer:**

There are at least four. While the first request is running, I show a skeleton or a loading indicator. If it fails, I show an understandable message and a button to try again. If it succeeds without results, I show an empty state. Otherwise, I show the data.

The empty state deserves some thought. "You have no orders yet" and "No orders match this filter" are different situations, and the user needs a different next step in each.

There is also a fifth state that is often forgotten: data is already visible, and a refresh is running in the background. If that refresh fails, I would keep the existing data on the screen and only show a small notice.

---

## Discussion: What is a request waterfall? (Must know)

**Ask:** The page makes three requests, one after another. How do you fix it?

**Answer:**

A waterfall means that requests run one after another although they could run at the same time. It often happens when a parent component loads its data first and only then renders a child, which starts its own request. In the Network tab, this looks like a staircase.

If the requests are independent, I would start them together, for example with `Promise.all` or in the route loader. The total time is then the time of the slowest request and not the sum of all three.

If one request really needs the result of another, I would ask whether the backend can offer a single endpoint that returns both.

---

## Discussion: Offset vs cursor pagination (Must know)

**Ask:** What is the difference between offset and cursor pagination?

**Answer:**

| | Offset (`?page=5`) | Cursor (`?after=abc`) |
| --- | --- | --- |
| Jump to any page | Yes | No |
| Speed on deep pages | Gets slower | Stays fast |
| New rows added while browsing | Items repeat or get skipped | Stable |
| Good for | Admin tables | Feeds and infinite scroll |

With offset pagination, the client asks for a page number. This is easy to build, and the user can jump directly to any page. The weakness is that the database has to skip all earlier rows, so deep pages become slow. If new rows are added while the user is browsing, some items appear twice or are missed.

With cursor pagination, the client sends a reference to the last item it received, and the server returns what comes after it. This stays fast and is not affected by new rows, but the user cannot jump to page 50.

I would use offset pagination for an admin table and cursor pagination for a feed or infinite scroll.

---

## Discussion: Polling, SSE, or WebSocket? (Likely)

**Ask:** The page needs live updates. Which one?

**Answer:**

It depends on how quickly the data must arrive and whether the client also has to send data.

If a delay of several seconds is acceptable, I would use polling. It is simple and works with every backend. If the server only needs to push updates to the browser, for example notifications or the progress of an upload, I would use Server-Sent Events. They run over normal HTTP, and the browser reconnects automatically.

If both sides send messages frequently, as in a chat or a shared editor, I would use a WebSocket. This is the most powerful option, but I then have to handle reconnecting and missed messages myself. I would always start with the simplest solution that meets the requirement.

---

## Discussion: How do you handle errors from an API? (Likely)

**Ask:** How does your frontend react to the different kinds of API errors?

**Answer:**

I handle them according to what the user can do next. For a 401, I try to refresh the session once and then send the user to the login page. For a 403, I explain that they do not have access, because logging in again would not help. For a 404, I show a page that says the item was not found.

Validation errors such as 422, and conflicts such as 409, belong next to the form field that caused them.

For a 429 or a server error, trying again later can help, so I retry reading requests with an increasing delay. I would not automatically retry a request that creates something, unless it has an idempotency key, because it could create the same order twice.

---

## Discussion: Prevent a double submit (Must know)

**Ask:** The user double-clicks "Pay". What do you do?

**Answer:**

In the browser, I disable the button as soon as the request starts and show that the payment is being processed. This prevents most accidental double clicks.

However, that is not enough for a payment. The network could fail after the server has received the request, and the user could then try again or use a second tab.

The reliable protection is on the server. The client creates a unique idempotency key for each payment attempt and sends it with the request. If the server receives the same key again, it returns the first result and does not charge the customer a second time.
