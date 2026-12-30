---
title: "Authentication & JWT in React"
source: https://www.geekyfrontend.in/learn/react-interview-kit/authentication-jwt-in-react
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Authentication & JWT in React

*3 min read · Updated 24 Mar 2026 Topic 38 of 62 Bookmark Mark done 8 · Topic 38 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/authentication-jwt-in-react](https://www.geekyfrontend.in/learn/react-interview-kit/authentication-jwt-in-react)

---

# 8.3 - Authentication & JWT in React

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How do you handle authentication in React?" | 🟡🔴 | ★★★★★ |
| "What is JWT?" | 🟡 | ★★★★☆ |
| "Where do you store tokens?" | 🟡🔴 | ★★★★☆ |
| "How do you protect API routes on the client?" | 🟡 | ★★★☆☆ |

---

## The JWT Authentication Flow

1. User submits login credentials (email + password)
2. Server validates credentials and returns a **JWT** (JSON Web Token)
3. The token is kept somewhere safe (see the table below)
4. The browser sends it with every API request, as a cookie or an `Authorization: Bearer <token>` header
5. Server validates the token on each request and returns data or 401

A JWT has three parts: header, payload, signature. The payload is only encoded, **not encrypted**. Anyone can read it, so never put secrets in it. The signature stops people from changing it.

### Where should the token live?

|  | localStorage | httpOnly cookie | In memory (a JS variable) |
| --- | --- | --- | --- |
| Can JavaScript read it? | Yes | No | Only your own module, but injected code can still act |
| Survives a refresh? | Yes | Yes | No |
| Sent automatically? | No, you add a header | Yes | No, you add a header |
| Main risk | XSS can steal the token | CSRF | Lost on refresh, so it needs a refresh token |

**What I would answer:** keep the session or refresh token in a `Secure`, `HttpOnly`, `SameSite` cookie. If the API needs a bearer token, keep a short-lived access token in memory. localStorage is simple and common in tutorials, but any XSS bug can copy the token and use it elsewhere.

Be careful with one claim: httpOnly does not make XSS harmless. Injected code can still send requests as the user while the page is open. It just can't take the token away.

### Option A: cookie session (simplest and safest for one web app)

The server sets the cookie. React never touches a token.

```jsx
async function login(email, password) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',      // send and accept cookies
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error('Wrong email or password');
  return res.json();             // the user, not a token
}
```

`credentials: 'include'` is only needed when the API is on a different origin. The server must then name the exact origin in its CORS headers, not `*`.

### Option B: access token in memory + refresh cookie

The access token lasts minutes. When it expires, the API returns 401, the client asks for a new one using the refresh cookie, and repeats the request once.

```jsx
let accessToken = null;
let refreshing = null;   // the refresh request in progress, shared by everyone

function refreshAccessToken() {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) throw new Error('Session expired');
      accessToken = (await res.json()).accessToken;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function fetchWithAuth(url, options = {}) {
  const send = () => {
    const headers = new Headers(options.headers);
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(url, { ...options, headers });
  };

  let res = await send();
  if (res.status === 401) {
    await refreshAccessToken();   // throws if the session is really over
    res = await send();           // retry once, not in a loop
  }
  return res;
}
```

**The part interviewers look for:** if five requests get a 401 together, they must share **one** refresh call. Many servers rotate refresh tokens, so a second refresh with the old token would log the user out.

### AuthContext pattern

`AuthProvider` and `useAuth` are built in [Chapter 18](18-protected-routes-authentication-flow.md). The provider asks `/api/auth/me` who is logged in, shows a loader until it knows, and exposes `user`, `login`, and `logout`.

### On logout

Clear the server session or refresh token, clear the in-memory token, and clear cached user data (`queryClient.clear()` with TanStack Query). Otherwise the next person on that computer may see old data.

---

## ✅ Key Takeaways

- JWT flow: login, receive token, store it, attach to every request, handle 401.
- Use **AuthContext + useAuth hook** for app-wide auth state.
- Prefer an **httpOnly cookie**. If you need a bearer token, keep a short-lived one **in memory**. localStorage is exposed to XSS.
- **Share one refresh request** when several calls get a 401 at once.
- On a **401**, refresh once and retry. If that fails, go to login.
- Show a **loading spinner** while checking the session on initial load.
- Client-side auth is **UX only**. Server must validate tokens independently.

---

## Learn More

- [Introduction to JWT jwt.io](https://jwt.io/introduction)
- [React Router — home & docs reactrouter.com](https://reactrouter.com)
- [JWT auth: access & refresh tokens YouTube](https://www.youtube.com/watch?v=AcYF18oGn6Y)
- [JWT authentication (React + Node) YouTube](https://www.youtube.com/watch?v=KgXT63wPMPc)
- [Storing a JWT in a cookie YouTube](https://www.youtube.com/watch?v=Avfa7RrPx_Q)
