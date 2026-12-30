# Forms and Validation

Same theme: every product has forms. They check whether yours survive real users.

Chapters: [7](../07-forms-controlled-vs-uncontrolled-components.md), [55](../55-build-multi-step-form-with-validation.md), [64](../64-react-19-features.md)

---

## Coding: A login form done properly (Must know)

**Ask:** Build a login form with errors and a loading state.

**Answer:**

```jsx
function LoginForm({ onLogin }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError('');
    try {
      await onLogin({ email: form.get('email'), password: form.get('password') });
    } catch {
      setError('Wrong email or password.');
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <label>Email <input name="email" type="email" autoComplete="username" required /></label>
      <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
```

I use a real `form` element, so the user can also submit by pressing Enter. Every input has a label, and the `autoComplete` values help password managers fill in the right fields.

I do not store each field in state, because nothing needs the values while the user is typing. I read them with `FormData` when the form is submitted. This has to happen before the first `await`, because React clears `e.currentTarget` once the handler returns.

While the request is running, the button is disabled. If it fails, the message appears in an element with `role="alert"`, so screen readers announce it. The message does not say whether the email or the password was wrong, because that would tell an attacker which accounts exist.

---

## Discussion: When do you validate? (Must know)

**Ask:** At what moment should a form show its validation errors?

**Answer:**

I would first validate a field when the user leaves it. Showing an error while somebody is still typing their email address is annoying, because the value is naturally incomplete.

Once an error is visible, I check that field on every change, so the message disappears as soon as the problem is fixed. When the form is submitted, I validate everything and move the focus to the first field with an error.

The server must always validate the data again. Validation in the browser gives the user quick feedback, but anybody can skip it by calling the API directly.

---

## Discussion: Why use React Hook Form? (Must know)

**Ask:** What does React Hook Form give you over plain React state?

**Answer:**

Its main advantage is performance. The inputs stay uncontrolled, so typing in one field does not render the whole form. In a large form, the user can feel that difference.

It also takes care of many details that I would otherwise write myself, such as which fields were changed or visited, error messages, and lists of fields that can grow. Together with Zod, I can define one schema that validates the data and also provides the TypeScript type. The server can use the same schema.

For a form with two or three fields, plain React is enough.

---

## Discussion: Show server errors on the right field (Likely)

**Ask:** The server rejects a form because the email is already used. How do you show that?

**Answer:**

I would agree on one error format with the backend, for example an object that connects each field name with a message. The frontend can then display the message next to the right input. In React Hook Form, I would call `setError("email", { message })`.

Errors that do not belong to a particular field, such as a temporary server problem, appear at the top of the form.

It is important that the form keeps everything the user has entered. Losing a long form because of one error is very frustrating.

---

## Discussion: Async validation, like "is this username free?" (Likely)

**Ask:** How would you check whether a username is still free while the user is typing?

**Answer:**

I would run the simple checks first, such as the minimum length, because there is no reason to ask the server about an invalid name. Then I would debounce the request and cancel the previous one, so an old answer cannot appear for a new value. While the check is running, I show a small indicator.

This check is only a convenience for the user. Somebody else could take the name between the check and the submit. The database therefore needs a unique constraint, and the form must be able to handle that error when it is submitted.

---

## Discussion: A form with 100 fields is slow (Likely)

**Ask:** A form with 100 fields reacts slowly when the user types. How do you fix it?

**Answer:**

I would first record the typing in the React Profiler. The usual cause is that one large state object lives at the top of the form, so every key press renders all 100 fields.

The best solution is to reduce how much renders. I can keep the state inside each section, or use uncontrolled inputs through React Hook Form. If some sections are still expensive, I would wrap them in `memo` and keep their props stable.

I would also ask whether the form can be divided into several steps. This improves the performance and is usually easier for the user as well.

---

## Discussion: File upload (Likely)

**Ask:** How do you upload a large file?

**Answer:**

For small files, I would send a `FormData` object to our API. I would not set the `Content-Type` header myself, because the browser adds it together with the boundary that the server needs.

For large files, I would ask the API for a presigned URL and upload the file directly to a storage service such as S3. The file then does not pass through our server, which saves memory and time.

I check the type and size in the browser so the user gets quick feedback, and I check them again on the server for security. A preview can be created with `URL.createObjectURL`, and I release it later with `revokeObjectURL`. If the user needs a progress bar, I would use `XMLHttpRequest` or axios, because `fetch` does not offer upload progress in a simple way.

---

## Discussion: Warn about unsaved changes (Bonus)

**Ask:** How do you warn users before they lose unsaved changes?

**Answer:**

There are two different situations. If the user closes or reloads the tab, I can listen to the `beforeunload` event. The browser then shows its own message, and I cannot change the text.

If the user moves to another page inside the application, no reload takes place, so that event does not fire. In React Router, I would use `useBlocker` to stop the navigation and show my own dialog.

I would only activate the warning when something has really changed. Where it is possible, saving a draft automatically is an even better experience.
