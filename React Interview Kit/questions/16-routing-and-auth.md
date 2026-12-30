# Routing and Auth

Same theme: who can see which page, and what happens when the session ends.

Chapters: [17](../17-react-router-complete-guide.md), [18](../18-protected-routes-authentication-flow.md), [38](../38-authentication-jwt-in-react.md), [70](../70-frontend-security-in-react.md)

---

## Discussion: How does client-side routing work? (Must know)

**Ask:** What happens when you click a link in a single-page application?

**Answer:**

The `Link` component prevents the normal page load and changes the URL through the browser's History API. The router notices the new URL and renders the component that belongs to it. The page is not reloaded, so the state of the application is kept and the change feels fast. A normal `<a>` link to an internal page would load the whole application again.

A frequent follow-up is why a page works when I click to it but returns a 404 after a refresh. On a refresh, the browser asks the server for `/users/42`, and no such file exists there. The server has to be configured to return `index.html` for unknown paths, so that the router can take over.

---

## Discussion: How do you protect a route? (Must know)

**Ask:** How do you make sure that only logged-in users can open a page?

**Answer:**

I would create a layout route that checks the current user. If there is a user, it renders the `Outlet`. If not, it redirects to the login page and passes on the current location, so the user can return there after logging in.

I also have to handle the time in which the session is still being checked. During that time I show a loading indicator, because otherwise a logged-in user would briefly see the login page after every refresh.

This only improves the user experience. All frontend code can be read and changed by the user, so the API has to check the session and the permissions on every request.

---

## Discussion: Authentication vs authorization (Must know)

**Ask:** What is the difference between authentication and authorization?

**Answer:**

Authentication answers the question of who the user is, for example by checking a password. If it fails, the server returns 401. Authorization answers the question of what this user is allowed to do. If it fails, the server returns 403.

In the frontend, I prefer to check permissions such as `canEditInvoice` and not role names. If the company later decides that another role may also edit invoices, only the backend rule changes, and I do not have to search through the whole interface.

---

## Discussion: Session cookie vs JWT (Must know)

**Ask:** How do session cookies and JWTs differ, and which would you choose?

**Answer:**

| | Session cookie | JWT |
| --- | --- | --- |
| What the client has | A random id | Signed data |
| Server lookup per request | Yes | No |
| Log out right now | Easy, delete the session | Hard, it is valid until it expires |
| Good for | One web app | Several services, mobile apps |

With a session, the browser only stores a random ID, and the server keeps the actual data. The server has to look up the session on each request, but it can end a session at any moment by deleting it.

A JWT contains the user data itself and is signed by the server. Any service with the right key can check it without a database. The disadvantage is that a token remains valid until it expires, so it is difficult to log somebody out immediately.

For one web application, I would choose a session, because it is simpler and safer to control. Tokens make more sense when several services or a mobile app are involved. I would also mention that a JWT can be stored in a cookie, so the format and the place of storage are two separate decisions.

---

## Discussion: Where do you store a token? (Must know)

**Ask:** Where would you store an access token in the browser?

**Answer:**

My first choice is a cookie with the `HttpOnly`, `Secure`, and `SameSite` attributes. JavaScript cannot read it, so a script injected by an attacker cannot steal the token.

If the API expects the token in a header, I would keep a short-lived access token in memory and a refresh token in an `HttpOnly` cookie. After a page reload, the application uses the refresh token to get a new access token.

I would avoid `localStorage`, because every script on the page can read it. The cookie solution has its own risk, which is CSRF, because the browser sends cookies automatically. `SameSite` covers most of it, and a CSRF token can be added where it is needed.

---

## Discussion: Five requests get 401 at the same time (Must know)

**Ask:** The access token expired. What should happen?

**Answer:**

The application should refresh the token only once, and all five requests should wait for that result.

I would keep the promise of the running refresh in a variable. The first request that receives a 401 starts the refresh, and the others find the existing promise and wait for it. When the new token arrives, each request is sent once more. If it fails again, I do not repeat it, because that could create an endless loop.

If the refresh itself fails, I clear the user data and redirect to the login page one time.

This is more than an optimisation. Many servers accept each refresh token only once, so a second parallel refresh could be treated as an attack and log the user out. The code is in [chapter 38](../38-authentication-jwt-in-react.md).

---

## Discussion: Log out in every tab (Likely)

**Ask:** A user logs out in one tab. What should happen in the others?

**Answer:**

The other tabs should also show the login page, because otherwise private data stays visible on the screen.

I would use a `BroadcastChannel` to send a message to all tabs of the application. Each tab then clears its cached user data and redirects to the login page. The `storage` event is an older way to achieve the same thing.

The message only updates the interface. What really ends the session is the server deleting it. Even if a tab misses the message, its next request receives a 401 and the user is logged out there as well.

---

## Discussion: OAuth login with Google (Likely)

**Ask:** What happens when I click "Sign in with Google"?

**Answer:**

The application redirects the user to Google with our client ID, the address to return to, and a random value called `state`. The user logs in at Google and agrees, so our application never sees the Google password.

Google then redirects back with a short-lived code. Our backend exchanges this code for tokens, using a secret that never reaches the browser. With this information, the backend identifies the user and creates our own session.

The `state` value protects against CSRF, because we check that the answer belongs to a login that we started. PKCE additionally makes sure that a stolen code is useless to somebody else. Strictly speaking, OAuth is about access to data, and OpenID Connect is the part on top of it that handles login.

---

## Discussion: Nested routes and Outlet (Likely)

**Ask:** What are nested routes, and what does `Outlet` do?

**Answer:**

Nested routes let several pages share a common layout. The parent route renders the parts that stay the same, such as the header and the sidebar. The `Outlet` component marks the place where the matching child route is rendered.

When the user moves from one child page to another, the layout stays mounted. A search text in the sidebar or its scroll position is therefore kept, and only the content changes.

An index route defines what is shown when the URL matches the parent exactly, for example an overview page for `/settings`.

---

## Discussion: Loaders in React Router (Bonus)

**Ask:** What is a loader, and what problem does it solve?

**Answer:**

A loader is a function connected to a route that loads its data before the route is rendered. The component can then use the data directly and does not need its own loading state.

The main benefit is speed. When data is loaded inside components, a child can only start its request after the parent has rendered. The router knows all matching routes in advance, so it can start their loaders at the same time.

Loaders require a data router, which is created with `createBrowserRouter`. They do not cache data for later visits. If I need caching, I would combine them with TanStack Query, so the loader fills the cache and the component reads from it.
