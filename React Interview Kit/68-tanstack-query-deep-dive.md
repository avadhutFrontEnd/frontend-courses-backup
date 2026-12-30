---
title: "TanStack Query Deep Dive"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# TanStack Query Deep Dive

# 11.6 - TanStack Query Deep Dive

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "Why use React Query instead of useEffect?" | 🟡 | ★★★★★ |
| "staleTime vs gcTime?" | 🟡🔴 | ★★★★★ |
| "How do query keys work?" | 🟡 | ★★★★☆ |
| "How do you do an optimistic update?" | 🔴 | ★★★★☆ |
| "How do you handle pagination and infinite scroll?" | 🟡🔴 | ★★★★☆ |

---

## The Main Idea

Server data is not your state. It is a **cached copy** of something on the server, and it can go out of date. TanStack Query (still often called React Query) manages that copy: loading, caching, sharing, refreshing, and retrying.

---

## Query Keys

The key is the name of the cache entry. **Everything the request depends on must be in the key.** When the key changes, the query fetches again.

```jsx
function useProducts(filters) {
  return useQuery({
    queryKey: ['products', filters],
    queryFn: async ({ signal }) => {
      const res = await fetch(`/api/products?${new URLSearchParams(filters)}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  });
}
```

- Two components with the same key share one request and one cache entry.
- Object key order doesn't matter: `{ a, b }` and `{ b, a }` are the same.
- Go from general to specific. Then `invalidateQueries({ queryKey: ['products'] })` matches every product query.

---

## staleTime vs gcTime

This is the question that shows whether someone has really used it.

| | `staleTime` | `gcTime` |
| --- | --- | --- |
| Question it answers | How long is the data **fresh**? | How long do we keep **unused** data in memory? |
| Default | 0 (stale right away) | 5 minutes |
| When the clock starts | When the data arrives | When the last component using it unmounts |
| What happens after | It may refetch on the next trigger | The entry is deleted |

**Stale doesn't mean deleted.** Stale data is still shown at once, while a refetch runs in the background.

Triggers for a refetch of stale data: a component mounts, the window gets focus again, or the network reconnects. If the app "refetches too much", set a sensible `staleTime` first, before turning triggers off.

(`gcTime` was called `cacheTime` before v5.)

---

## Which Loading Flag?

| Flag | Meaning |
| --- | --- |
| `isPending` | There is no data yet |
| `isFetching` | A request is running, including background ones |
| `isLoading` | First load: no data **and** a request is running |

Show a skeleton for `isPending`, and a small hint for `isFetching`. With `enabled: false` and no data, `isPending` is true but nothing is loading. `isLoading` is false there.

---

## Mutations and Refreshing

```jsx
const queryClient = useQueryClient();

const addProduct = useMutation({
  mutationFn: createProduct,
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
});
```

`invalidateQueries` marks the data as stale and refetches what is on screen. **Return** the promise, as above, so the mutation stays pending until the list is fresh.

Mutations are not retried by default. Good, because repeating a POST could create two orders.

---

## Optimistic Update With Rollback

```jsx
function useToggleTodo() {
  const queryClient = useQueryClient();
  const queryKey = ['todos'];

  return useMutation({
    mutationFn: updateTodo,

    onMutate: async (updated) => {
      await queryClient.cancelQueries({ queryKey });          // 1. stop refetches that could overwrite us
      const previous = queryClient.getQueryData(queryKey);    // 2. remember the old list
      queryClient.setQueryData(queryKey, (old) =>             // 3. show the change now
        old?.map((todo) => (todo.id === updated.id ? { ...todo, ...updated } : todo))
      );
      return { previous };
    },

    onError: (_error, _updated, context) => {
      queryClient.setQueryData(queryKey, context.previous);   // 4. put it back
    },

    onSettled: () => queryClient.invalidateQueries({ queryKey }), // 5. get the truth
  });
}
```

Say the five steps in the interview: **cancel, save, update, roll back, refetch.**

If the change only shows in one component, there is an easier way: render `mutation.variables` as a temporary row while `isPending`, and don't touch the cache.

---

## Pagination and Infinite Scroll

**Pages:** keep the old page visible while the next one loads.

```jsx
import { keepPreviousData, useQuery } from '@tanstack/react-query';

const { data, isPlaceholderData } = useQuery({
  queryKey: ['products', { page }],
  queryFn: () => getProducts(page),
  placeholderData: keepPreviousData,
});
// Disable "Next" while isPlaceholderData is true
```

**Infinite list:** each page tells you where the next one starts.

```jsx
const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
  queryKey: ['feed'],
  queryFn: ({ pageParam }) => getFeed({ cursor: pageParam }),
  initialPageParam: null,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,  // undefined = no more pages
});

const posts = data?.pages.flatMap((page) => page.items) ?? [];
```

---

## ⚡ Common Mistakes

**Mistake 1: Not throwing on a bad response.** `fetch` resolves on 404 and 500. Without `if (!res.ok) throw`, the query reports success.

**Mistake 2: Copying query data into `useState`.** Now you have two copies, and yours never refreshes. Use the data directly. The exception is an edit form, where a draft copy is the point.

**Mistake 3: Missing a value in the key.** If `queryFn` uses `userId` but the key doesn't, you show the wrong user's data.

**Mistake 4: Creating `QueryClient` inside a component.** Every render makes a new cache. Create it outside, or with `useState(() => new QueryClient())`. On a server, make one per request so users never share data.

**Mistake 5: Looking for `onSuccess` on `useQuery`.** v5 removed it. Calculate from `data` instead. Mutations still have it.

---

## 🗣️ Interview Answer

> "Server data is a cached copy, so it needs different tools from UI state. TanStack Query gives me caching by key, shared requests, retries, and background refresh. staleTime says how long data counts as fresh. gcTime says how long unused data stays in memory. After a mutation I invalidate the related keys. For things like a like button I update the cache first, keep the old value, and put it back if the request fails."

---

## ✅ Key Takeaways

- Put every input of the request in the **query key**.
- `staleTime` = freshness. `gcTime` = memory for unused data.
- `isPending` for the first load, `isFetching` for background work.
- Mutation → **invalidate**. Optimistic → **cancel, save, update, roll back, refetch**.
- Don't copy query data into state.

---

## Learn More

- [Important Defaults tanstack.com](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)
- [Optimistic Updates tanstack.com](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates)
- [Practical React Query tkdodo.eu](https://tkdodo.eu/blog/practical-react-query)
