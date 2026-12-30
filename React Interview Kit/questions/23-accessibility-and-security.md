# Accessibility and Security

Same theme: things that work on your machine but fail for real users, or for an attacker.

Chapters: [69](../69-accessibility-in-react.md), [70](../70-frontend-security-in-react.md)

---

## Discussion: Why not `<div onClick>`? (Must know)

**Ask:** What is wrong with using a `div` with an `onClick` as a button?

**Answer:**

It only works for people who use a mouse. A `div` cannot be reached with the Tab key, it does not react to Enter or Space, and a screen reader does not announce it as something that can be clicked.

A real `button` has all of this built in. I could rebuild it with `role`, `tabIndex`, and key handlers, but that is more code and easy to get wrong.

My rule is simple. If a click takes the user to another page, I use a link. If it performs an action, I use a button. The appearance can be changed freely with CSS in both cases.

---

## Discussion: How do you make a modal accessible? (Must know)

**Ask:** How do you make a modal accessible?

**Answer:**

The most important part is the focus. When the modal opens, the focus must move into it. While it is open, the Tab key must not reach the page behind it. When it closes, the focus has to return to the element that opened it, so that keyboard users do not lose their place.

The modal must also close with the Escape key. Screen readers need `role="dialog"` with `aria-modal` and a title that is connected to it.

I would use the native `dialog` element with `showModal()`. The browser then handles the focus and blocks the background, and I only have to add the title and connect the closing behaviour to my state.

---

## Discussion: How do you check accessibility? (Must know)

**Ask:** How do you check whether a page is accessible?

**Answer:**

I start with the keyboard, because this test needs no tools and finds many serious problems. I try to complete the main task without a mouse and check whether I can always see where the focus is.

Then I use automated tools. An ESLint plugin reports missing labels while I am writing code, and axe or Lighthouse check the finished page. In tests, `getByRole` with a name fails when an element is not labelled properly.

These tools find only a part of all problems. They can see that an image has an alternative text, but they cannot judge whether the text makes sense. For the most important flows, I would therefore also use a real screen reader.

---

## Discussion: What happens to focus on a route change? (Likely)

**Ask:** What should happen to the focus when the user moves to another page in a single-page application?

**Answer:**

In a normal website, the browser loads a new page, and the screen reader starts reading its title. In a single-page application, no new page is loaded. The content changes, but a screen reader user may not notice it, and the focus can be lost if the clicked element disappears.

I would update the document title and move the focus to the main heading of the new page. The heading needs `tabIndex={-1}`, so it can receive focus from code without becoming an additional stop for the Tab key.

---

## Discussion: What is XSS, and does React stop it? (Must know)

**Ask:** What is XSS, and does React stop it?

**Answer:**

XSS means that an attacker manages to run their own JavaScript on our page. That script can then do everything the user can do, for example send requests in their name.

React protects us well by default, because it treats all values in JSX as text. If a comment contains a `script` tag, the user simply sees the characters.

The protection ends where we go around it. The main risks are `dangerouslySetInnerHTML`, links whose address comes from a user, direct changes to `innerHTML`, and third-party scripts. If I have to display HTML from users, I clean it with DOMPurify first. A Content Security Policy is a good second layer, because it can block a script that slips through.

---

## Discussion: XSS vs CSRF (Must know)

**Ask:** What is the difference between XSS and CSRF?

**Answer:**

In an XSS attack, foreign code runs inside our own page. In a CSRF attack, the user visits a different website, and that website sends a request to our server. The browser adds the user's cookies automatically, so the request looks legitimate.

The defences are therefore different. Against XSS, we escape and clean all content, and `HttpOnly` prevents a script from reading the session cookie. Against CSRF, we use `SameSite` cookies and, where necessary, a CSRF token.

XSS is the more serious problem of the two. A script that runs on our own page can also read a CSRF token, so the CSRF protection no longer helps.

---

## Discussion: What is CORS? (Must know)

**Ask:** The API works in Postman but fails in the browser. Why?

**Answer:**

The browser protects its users by preventing a page from reading the response of a different origin, unless that server allows it. Postman is not a browser and does not apply this rule, which is why the same request works there.

An origin consists of the protocol, the host, and the port. So even `localhost:3000` and `localhost:4000` are two different origins.

The solution is on the server, which has to send the appropriate CORS headers. During development, a proxy in Vite is a simple alternative. If cookies are involved, the server must name the exact origin and cannot use a wildcard.

CORS does not protect the API itself. Anybody can still call it with a script or with curl, so authentication is always necessary.

---

## Discussion: Can you hide an API key in React? (Must know)

**Ask:** Can you hide an API key in React?

**Answer:**

No, that is not possible. Everything that is sent to the browser can be read by the user, either in the JavaScript files or in the Network tab. This includes variables that start with `VITE_` or `NEXT_PUBLIC_`, because their values are written into the bundle.

If a key must stay secret, the request has to go through our own backend. The backend holds the key, checks the user, and can limit the number of requests.

Some keys are designed to be public, such as the publishable key of a payment provider. If a secret key has already been released, removing it from the code is not enough. It must be replaced, because somebody may have copied it.

---

## Discussion: What is IDOR? (Likely)

**Ask:** What is IDOR?

**Answer:**

IDOR stands for insecure direct object reference. It means that a user can access somebody else's data by changing an ID. For example, the user opens `/orders/1001`, changes the number to 1002, and sees the order of another customer.

The cause is that the server only checks whether the user is logged in. It also has to check whether this particular order belongs to them. The best place for this is the database query itself, which searches for the order ID and the user ID together.

Random IDs make guessing harder, but they do not replace that check. Hiding the link in the frontend does not help either.

---

## Discussion: How do you keep npm packages safe? (Likely)

**Ask:** How do you reduce the risk of using npm packages?

**Answer:**

Each package runs with the same rights as our own code, so I would add a new one only when it brings a real benefit. I look at how actively it is maintained, how large it is, and how many other packages it needs. If a few lines of our own code would solve the problem, I prefer those.

I commit the lockfile and use `npm ci` in the build pipeline, so everybody installs exactly the same versions. An audit in the pipeline reports known vulnerabilities.

I would also update regularly in small steps. If a project is several years behind, an urgent security update becomes much harder.
