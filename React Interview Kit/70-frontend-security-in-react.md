---
title: "Frontend Security in React"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# Frontend Security in React

# 11.8 - Frontend Security in React

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How does React protect against XSS? When does it not?" | 🟡 | ★★★★★ |
| "What is CSRF? How do you prevent it?" | 🟡🔴 | ★★★★☆ |
| "Where do you store a JWT?" | 🟡🔴 | ★★★★★ |
| "What is CORS? Is it security for my API?" | 🟡 | ★★★★★ |
| "Can I put an API key in a React app?" | 🟡 | ★★★★☆ |

---

## XSS: Running an Attacker's Script on Your Page

React escapes text for you. `<p>{comment}</p>` shows `<script>` as plain text.

**Where React doesn't protect you:**

| Risk | Safer way |
| --- | --- |
| `dangerouslySetInnerHTML` with user content | Sanitize first with DOMPurify, or render Markdown to React elements |
| `<a href={userUrl}>` with a `javascript:` URL | Allow only `http:` and `https:`. React 19 blocks `javascript:` URLs, but still check |
| `ref.current.innerHTML = value` | Let React render it, or use `textContent` |
| JSON put into a `<script>` tag during SSR | Escape `<` as `\u003c`, or use the framework's way |
| A bad npm package | Fewer dependencies, a lockfile, audits, and care with updates |

```jsx
import DOMPurify from 'dompurify';

function RichText({ html }) {
  const clean = useMemo(() => DOMPurify.sanitize(html), [html]);
  return <div dangerouslySetInnerHTML={{ __html: clean }} />;
}

function isSafeUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value, window.location.origin).protocol);
  } catch {
    return false;
  }
}
```

**Second layer:** a Content Security Policy header. It tells the browser which scripts may run, so an injected one is blocked. It is a safety net, not a replacement for escaping.

---

## CSRF: Another Site Uses Your Login

The user is logged in to your app. They open a bad site, and it sends a request to your API. The browser adds your cookie by itself, so the request looks real.

This only affects credentials the browser sends **automatically**, like cookies. A token you add in a header isn't sent this way.

**Prevention:**

- `SameSite=Lax` or `Strict` on the cookie. It is not sent with cross-site POSTs.
- A CSRF token, or a check of the `Origin` header, for anything that changes data.
- Never change data with a GET request.

---

## CORS

By default, a page on `app.com` can't **read** responses from `api.com`. CORS headers let the server allow it.

- The **browser** enforces it. curl, Postman, and other servers ignore it. So CORS **doesn't protect your API**. Authentication does.
- The fix is on the **server**. No setting in React can turn it off.
- A **preflight** is an `OPTIONS` request the browser sends first, for example when you send JSON or an `Authorization` header.
- With cookies, the server must name the exact origin and send `Access-Control-Allow-Credentials: true`. `*` doesn't work.
- In development, Vite's proxy avoids the problem by making it same-origin.

---

## Secrets and Environment Variables

**Everything in the browser is public.** `VITE_` and `NEXT_PUBLIC_` variables are copied into the bundle as plain text. Anyone can read them in DevTools.

- Fine to expose: a public API URL, or a publishable key made for browsers.
- Never: a database password, a secret API key, or an AI provider key.

If you need a secret key, call **your own backend**, and let it call the third party. That is also where you add rate limits.

---

## Authorization Is a Server Job

Hiding an admin button is good UX. It isn't security. A user can call the API directly.

The most common real bug here is **IDOR**: `/api/orders/1001` works, so the user tries `1002`. The server must check that this order belongs to this user, on every request.

---

## Quick List for a Code Review

- [ ] No unsanitized `dangerouslySetInnerHTML`
- [ ] User-supplied links are checked
- [ ] No secrets in client env variables
- [ ] Session cookie is `HttpOnly`, `Secure`, `SameSite`
- [ ] The server validates input and checks ownership
- [ ] `?next=` redirects only allow paths in our own app (open redirect)
- [ ] No tokens or personal data in logs, URLs, or error reports

---

## 🗣️ Interview Answer

> "React escapes text by default, so the main XSS risks are dangerouslySetInnerHTML, unsafe links, and third-party scripts. I sanitize HTML with DOMPurify and add a Content Security Policy as a second layer. I prefer httpOnly, SameSite cookies for the session, so a script can't read the token and other sites can't use it for POST requests. And I treat everything in the browser as public. Secrets stay on the server, and the server checks permissions on every request."

---

## ✅ Key Takeaways

- React escapes text. It doesn't make raw HTML safe.
- **XSS** runs code on your page. **CSRF** uses the login cookie from another page.
- **CORS** is a browser rule, not API protection.
- Client environment variables are **public**.
- Permissions are checked on the **server**, for every request and every record.

---

## Learn More

- [dangerouslySetInnerHTML react.dev](https://react.dev/reference/react-dom/components/common#dangerously-setting-the-inner-html)
- [XSS Prevention Cheat Sheet owasp.org](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [CSRF Prevention Cheat Sheet owasp.org](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [CORS MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
