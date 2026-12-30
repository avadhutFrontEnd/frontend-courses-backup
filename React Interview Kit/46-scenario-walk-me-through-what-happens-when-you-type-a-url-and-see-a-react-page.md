---
title: "Scenario: 'Walk Me Through What Happens When You Type a URL and See a React Page'"
source: https://www.geekyfrontend.in/learn/react-interview-kit/scenario-walk-me-through-what-happens-when-you-type-a-url-and-see-a-react-page
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Scenario: "Walk Me Through What Happens When You Type a URL and See a React Page"

*3 min read · Updated 16 Jul 2026 Topic 46 of 62 Bookmark Mark done 10 · Topic 46 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/scenario-walk-me-through-what-happens-when-you-type-a-url-and-see-a-react-page](https://www.geekyfrontend.in/learn/react-interview-kit/scenario-walk-me-through-what-happens-when-you-type-a-url-and-see-a-react-page)

---

# 10.4 - Scenario: "Walk Me Through What Happens When You Type a URL and See a React Page"

---

## 🎯 Why This Question Exists

This tests your understanding of the full stack: networking, server, browser, bundling, React initialization, and rendering.

---

## The Complete Sequence

### 1. DNS Resolution

The browser looks up the domain name and resolves it to an IP address (checking browser cache, OS cache, router cache, then DNS server).

### 2. TCP/TLS Connection

The browser establishes a TCP connection (3-way handshake). For HTTPS, a TLS handshake follows for encryption. With HTTP/3, both happen together over QUIC, which runs on UDP.

### 3. HTTP Request

The browser sends an HTTP GET request with headers (Accept, User-Agent, cookies, Authorization).

### 4. Server Response

For a React SPA (client-side rendered), the server responds with a minimal HTML file containing a `<div id="root"></div>` and `<script>` tags pointing to the JS bundle. For SSR (Next.js), the server runs React on the server and sends pre-rendered HTML.

### 5. Browser Parses HTML

The browser constructs the DOM. When it encounters `<script>` tags, it downloads the JavaScript bundles. Vite outputs `type="module"` scripts, which are deferred, so they run after the HTML is parsed. CSS blocks the first paint until it loads.

### 6. JavaScript Executes

React's entry point runs:

```jsx
const root = createRoot(document.getElementById('root'));
root.render(<App />);
```

### 7. React Renders, and the Router Picks the Page

React calls your components from the top down. The router is one of them. It reads the current URL during this render and picks the matching route. For `/products/42`, it matches `<Route path="/products/:id">` and provides `{ id: '42' }` via `useParams()`. If the page is lazy loaded, its chunk downloads now and Suspense shows the fallback.

### 8. React Commits to the Real DOM

React creates real DOM nodes and inserts them into `<div id="root">`. The browser then does layout and paints.

### 9. Effects Run

`useEffect` callbacks run, usually after the paint. Data fetching, event listener setup, and other side effects happen here.

### 10. Data Arrives and React Re-renders

Loading states show while data is fetched. Once it arrives, a state update triggers a re-render, and React updates only what changed.

### With SSR, the order is different

The server fetches the data and renders the HTML, so step 5 already shows real content. When the JavaScript loads, React **hydrates**: it runs the components, matches them to the existing HTML, and attaches event handlers. The page is visible before that, but React's handlers only work after it.

---

## 🗣️ Sample Answer

> "When you type a URL, the browser resolves the domain via DNS, establishes a TCP/TLS connection, and sends an HTTP GET request. For a React SPA, the server returns a minimal HTML shell with script tags. The browser parses the HTML, downloads the JS bundle, and React's `createRoot` mounts the App component. React renders the components, and during that render the router matches the URL to the right page. React then commits real DOM nodes and the browser paints. After that, useEffect callbacks start data fetching, and the page re-renders when the data arrives. If it's SSR with Next.js, the server pre-renders full HTML so users see content immediately, and React hydrates the page on the client to make it interactive."

---

## Learn More

- [How browsers work (MDN) MDN](https://developer.mozilla.org/en-US/docs/Web/Performance/How_browsers_work)
- [What happens when you type a URL? YouTube](https://www.youtube.com/watch?v=AlkDbnbv7dk)
- [Typing a URL — the full journey YouTube](https://www.youtube.com/watch?v=3109b5ZyvcU)
- [What happens when a user types a URL YouTube](https://www.youtube.com/watch?v=zp45ysqZTzU)
