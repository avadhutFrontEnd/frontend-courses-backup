---
title: "Accessibility in React"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# Accessibility in React

# 11.7 - Accessibility in React

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How do you make a React app accessible?" | 🟡 | ★★★★☆ |
| "Why not use a div with onClick?" | 🟢🟡 | ★★★★☆ |
| "How do you build an accessible modal?" | 🟡🔴 | ★★★★☆ |
| "What is ARIA? When should you not use it?" | 🟡 | ★★★☆☆ |
| "How do you test accessibility?" | 🟡 | ★★★☆☆ |

---

## Start With Real HTML

Most accessibility comes free with the right element.

```jsx
// ❌ No keyboard, no focus, not announced as a button
<div className="btn" onClick={save}>Save</div>

// ✅ Focusable, works with Enter and Space, announced as "Save, button"
<button type="button" onClick={save}>Save</button>
```

- It **goes** somewhere → `<a>` or `<Link>`. It **does** something → `<button>`.
- One `<h1>` for the page, then headings in order. Screen reader users jump between them.
- Use `<main>`, `<nav>`, `<header>`, and lists. They work as landmarks.

**First rule of ARIA:** don't use ARIA if an HTML element already does the job. `role="button"` only changes what is announced. You would still have to add the focus and the keys yourself.

---

## Forms

```jsx
<label htmlFor={id}>Email</label>
<input
  id={id}
  type="email"
  autoComplete="email"
  aria-invalid={Boolean(error)}
  aria-describedby={error ? `${id}-error` : undefined}
/>
{error && <p id={`${id}-error`}>{error}</p>}
```

- Every input needs a label. A placeholder is not a label, because it disappears.
- Connect the error to the input with `aria-describedby`.
- On submit, move focus to the first field with an error.
- Don't show errors with colour only.

---

## Names for Icons and Images

```jsx
<button type="button" aria-label="Close" onClick={onClose}>
  <CloseIcon aria-hidden="true" />
</button>

<img src={photo} alt="Red running shoe, side view" />
<img src={decoration} alt="" />   {/* decorative: empty alt, so it is skipped */}
```

---

## Focus in a Single-Page App

On a normal page load, the browser resets focus and the screen reader reads the new title. In a SPA nothing reloads, so nothing is announced. After a route change:

1. Update the document title.
2. Move focus to the new page's heading.

```jsx
function PageHeading({ children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.focus(); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}
```

`tabIndex={-1}` allows focus from code but keeps it out of the Tab order. Never use a positive `tabIndex`.

**Modals** need more: focus moves in, stays in, and returns to the opener. The native `<dialog>` with `showModal()` does this. See [Chapter 58](58-build-modal-dialog-component.md).

**Deleting an item** also loses focus, because the focused button is gone. Move it to the next item or the list heading.

---

## Announcing Changes

A sighted user sees "Saved" appear. A screen reader user needs a **live region**.

```jsx
<p role="status">{message}</p>   {/* polite: waits for a pause */}
<p role="alert">{error}</p>      {/* interrupts: only for real problems */}
```

Keep the `role="status"` element on the page and change its text. If you add the element and the text together, some screen readers miss it.

---

## Visual Basics

- Normal text needs a contrast of at least **4.5:1**. Large text needs 3:1.
- Never remove the focus outline without a replacement. `:focus-visible` shows it for keyboard users only.
- Respect `prefers-reduced-motion`.
- The page must work at 200% zoom.

---

## How to Test It

1. **Keyboard:** put the mouse away. Can you reach, see, and use everything?
2. **Linter:** `eslint-plugin-jsx-a11y` catches missing labels and alt text while you type.
3. **Automated check:** axe or Lighthouse. These find only part of the problems. They can tell you alt text exists, not that it makes sense.
4. **Tests:** `getByRole('button', { name: 'Save' })` fails when the name is missing.
5. **Screen reader:** try the main flow with VoiceOver or NVDA.

---

## 🗣️ Interview Answer

> "I start with semantic HTML, because real buttons, links, and labels already have keyboard and screen reader support. I add ARIA only for things HTML doesn't have, like tabs or a combobox, and there I'd rather use a tested library like Radix or React Aria. In a single-page app I also handle focus after route changes and in modals, and I announce updates with a live region. To test it, I use the keyboard first, then axe, and getByRole in component tests."

---

## ✅ Key Takeaways

- Right HTML element first. ARIA second.
- Every input has a label. Every icon button has a name.
- Manage focus on route change, modal open and close, and delete.
- Use live regions for messages.
- Automated tools find only part of the problems. Test with the keyboard.

---

## Learn More

- [Accessibility MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility)
- [ARIA Authoring Practices w3.org](https://www.w3.org/WAI/ARIA/apg/)
- [React Aria](https://react-spectrum.adobe.com/react-aria/)
