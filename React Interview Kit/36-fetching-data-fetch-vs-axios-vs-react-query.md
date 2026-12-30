---
title: "Fetching Data: fetch vs axios vs React Query"
source: https://www.geekyfrontend.in/learn/react-interview-kit/fetching-data-fetch-vs-axios-vs-react-query
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Fetching Data: fetch vs axios vs React Query

*6 min read · Updated 16 Jul 2026 Topic 36 of 62 Bookmark Mark done 8 · Topic 36 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/fetching-data-fetch-vs-axios-vs-react-query](https://www.geekyfrontend.in/learn/react-interview-kit/fetching-data-fetch-vs-axios-vs-react-query)

---

# 8.1 - Fetching Data: fetch vs axios vs React Query

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How do you make API calls in React?" | 🟢🟡 | ★★★★★ |
| "What is the difference between fetch and axios?" | 🟡 | ★★★★☆ |
| "What is React Query / TanStack Query?" | 🟡🔴 | ★★★★☆ |
| "Where should API calls go in a React component?" | 🟢 | ★★★★★ |

---

## Where to Make API Calls

API calls are side effects. They go inside `useEffect` (or in event handlers for user-triggered actions like form submission). Never put API calls directly in the component function body, because that runs on every render.

```jsx
// ✅ Inside useEffect for data that loads on mount
useEffect(() => {
  fetch('/api/users').then(r => r.json()).then(setUsers);
}, []);

// ✅ Inside an event handler for user-triggered actions
const handleSubmit = async () => {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
};

// ❌ Never in the component body directly
function UserList() {
  const data = fetch('/api/users');  // A new request on every render, and data is a Promise
}
```

---

## fetch vs axios

| Feature | fetch (native) | axios |
| --- | --- | --- |
| Built-in? | Yes, zero install | No, `npm install axios` |
| JSON parsing | Manual: `response.json()` | Automatic: `response.data` is already parsed |
| Error handling | Only rejects on network failure. 404/500 resolve normally. | Rejects on any non-2xx status |
| Request cancellation | AbortController | AbortController (`CancelToken` is deprecated) |
| Interceptors | None | Yes, for auth headers, logging, error transforms |
| Timeout | `AbortSignal.timeout(ms)` | Built-in `timeout` option |
| CSRF protection | Manual | Built-in |

### fetch requires more boilerplate

```jsx
// fetch: must check .ok, must call .json(), must handle errors manually
async function fetchUsers() {
  const response = await fetch('/api/users');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// axios: automatic parsing, automatic error on non-2xx
async function fetchUsers() {
  const { data } = await axios.get('/api/users');
  return data;
}
```

### axios interceptors (frequently asked)

Interceptors let you modify every request or response globally. The most common use case is attaching auth tokens.

```jsx
const api = axios.create({ baseURL: '/api' });   // your own instance, not the global axios

// Attach the access token to every outgoing request
api.interceptors.request.use(config => {
  const token = getAccessToken();   // kept in memory, see Chapter 38
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 (unauthorized) globally
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) redirectToLogin();
    return Promise.reject(error);   // callers still see the failure
  }
);
```

---

## AbortController: Cancelling Requests

When a component unmounts, or its inputs change, before the API call finishes, cancel the request. It saves bandwidth and stops an old response from replacing a newer one. React 18 removed the "state update on an unmounted component" warning, but the race condition is still a real bug.

```jsx
useEffect(() => {
  const controller = new AbortController();

  fetch('/api/users', { signal: controller.signal })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(data => setUsers(data))
    .catch(err => {
      if (err.name !== 'AbortError') {
        setError(err.message);
      }
    });

  return () => controller.abort();  // Cancel on unmount
}, []);
```

For a timeout, combine two signals. The error name tells you which one fired:

```jsx
useEffect(() => {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);

  fetch('/api/slow-endpoint', { signal })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(data => setData(data))
    .catch(err => {
      if (err.name === 'AbortError') return;                 // we left the page
      if (err.name === 'TimeoutError') setError('Request timed out');
      else setError(err.message);
    });

  return () => controller.abort();
}, []);
```

---

## React Query (TanStack Query): The Modern Approach

React Query is not a replacement for fetch or axios. It's a layer on top of them that manages the entire lifecycle of server data: loading, caching, background refetching, stale detection, error retry, pagination, and optimistic updates.

```jsx
import { useQuery } from '@tanstack/react-query';

function UserList() {
  const { data: users, isLoading, error, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: async ({ signal }) => {
      const res = await fetch('/api/users', { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);  // without this, a 500 looks like success
      return res.json();
    },
    staleTime: 5 * 60 * 1000,  // Consider data fresh for 5 minutes
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorMessage message={error.message} onRetry={refetch} />;

  return <ul>{users.map(u => <li key={u.id}>{u.name}</li>)}</ul>;
}
```

### Why React Query over manual useEffect + useState

| Manual approach | React Query |
| --- | --- |
| Write loading/error/data state yourself | Built-in `isLoading`, `isError`, `data` |
| No caching, refetches every mount | Automatic cache with configurable stale time |
| No background refetch | Refetches when window regains focus |
| No retry on failure | Auto-retry 3 times by default |
| Race conditions need manual `cancelled` flag | Handled automatically |
| The same request in two components runs twice | Requests with the same key are shared |
| Must manage AbortController cleanup yourself | Cancels for you if you pass on its `signal` |

![i36_01_8875e898.png](assets/i36_01_8875e898.png)

### Mutations (POST, PUT, DELETE)

```jsx
function CreateUser() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (newUser) => axios.post('/api/users', newUser),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });  // Refetch user list
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mutation.mutate(Object.fromEntries(new FormData(e.currentTarget)));
  };

  return (
    <form onSubmit={handleSubmit}>
      {mutation.isPending && <p>Creating...</p>}
      {mutation.isError && <p>Error: {mutation.error.message}</p>}
      <label>Name <input name="name" required /></label>
      <button disabled={mutation.isPending}>Create</button>
    </form>
  );
}
```

**Version note:** v5 renamed the mutation flag `isLoading` to `isPending`, and `cacheTime` to `gcTime`. Query keys, optimistic updates, and pagination are in [Chapter 68](68-tanstack-query-deep-dive.md).

---

## The Decision

| Situation | Recommendation |
| --- | --- |
| Small project, few API calls | fetch is enough |
| Need interceptors, timeout, cleaner syntax | axios |
| Multiple components consume the same data | React Query |
| Complex caching, pagination, real-time sync | React Query |
| Don't want to install anything | fetch |

---

## ⚡ Common Mistakes

**Mistake 1: Not checking** `response.ok` **with fetch.** fetch doesn't throw on 404 or 500. You must check `response.ok` manually or your "error" will silently look like success.

**Mistake 2: Not cleaning up API calls.** Without cleanup, a slow old response can overwrite a newer one.

**Mistake 3: Putting API responses in Redux.** Server data has its own lifecycle (loading, stale, refetch, retry). React Query or SWR handle this automatically. Doing it by hand in Redux means rebuilding caching and refetching yourself. In a Redux app, use RTK Query.

---

## 🗣️ Interview Answer

> "I choose my HTTP client based on the project. For simple needs, native fetch works fine since it's zero-dependency. For apps that need interceptors, automatic JSON parsing, and cleaner error handling, I use axios. For any app with significant data fetching, I use React Query on top of fetch or axios because it manages caching, background refetching, retry logic, and loading states automatically. It eliminates the repetitive useEffect + useState + AbortController boilerplate that every manual API call requires."

---

## ✅ Key Takeaways

- API calls go in **useEffect** (load on mount) or **event handlers** (user-triggered). Never in the component body.
- **fetch** is native and free. Must check `response.ok`, must call `.json()`, no interceptors.
- **axios** adds automatic JSON parsing, non-2xx error throwing, interceptors, timeout, and CSRF protection.
- **AbortController** cancels requests on unmount. Always clean up API calls.
- **React Query** manages the full server-data lifecycle: loading, caching, refetching, retry. Replaces manual useEffect boilerplate.
- Use **interceptors** (axios) for attaching auth tokens and handling 401s globally.
- Don't put server data in Redux. Use React Query or SWR instead.

---

## 📚 What to Read Next

| Article | Why |
| --- | --- |
| **8.2 - Loading, Error & Empty States** | Handle every state a data component goes through |
| **8.3 - Authentication & JWT Flow** | The most common interceptor use case |

---

> **Part of the React Interview Preparation Kit** — [Back to Course Roadmap →](00-course-roadmap.md)

---

## Learn More

- [TanStack Query (React Query) github.com](https://github.com/TanStack/query)
- [Axios (HTTP client) github.com](https://github.com/axios/axios)
- [Data fetching in React — every way YouTube](https://www.youtube.com/watch?v=RoYUlfbSChY)
- [Axios vs fetch — full comparison YouTube](https://www.youtube.com/watch?v=y2XhLTz7Mio)
- [Axios, fetch & React Query in practice YouTube](https://www.youtube.com/watch?v=GOpkIVbeQAg)
