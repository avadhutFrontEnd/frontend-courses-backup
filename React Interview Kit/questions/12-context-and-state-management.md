# Context and State Management

Same theme: which kind of state is it, and which tool fits. They want reasons, not a favourite library.

Chapters: [12](../12-usecontext-the-context-api.md), [20](../20-state-management-when-why-you-need-it.md), [24](../24-context-api-vs-redux-the-real-answer.md), [45](../45-scenario-how-do-you-manage-state-in-a-large-react-app.md)

---

## Discussion: What is prop drilling, and how do you fix it? (Must know)

**Ask:** Props pass through four components that don't use them. What do you do?

**Answer:**

Prop drilling means passing data through components that do not use it, only because a component further down needs it.

I would first try composition. If the parent creates the final element and passes it as `children`, the components in between never have to know about the data. This solves many cases without any new tool.

If many components in different places need the same value, such as the current user or the theme, I would use context. If that shared state is also complex or changes frequently, I would use a store.

I would also say that passing a prop through one or two levels is completely normal. It is explicit and easy to follow, so it does not need to be fixed.

---

## Discussion: Is Context a state manager? (Must know)

**Ask:** Can Context replace Redux?

**Answer:**

Not really. Context only transports a value to the components below it. The state itself still lives in `useState` or `useReducer`, and context does not change how it is managed.

The main limitation is that context has no selectors. When the value changes, every component that reads the context renders again, even if it only uses a part that stayed the same.

For values that rarely change, such as the theme or the logged-in user, this is no problem. For shared state that changes often, I would choose a store like Redux Toolkit or Zustand, because there each component can subscribe to exactly the part it needs.

---

## Coding: Stop the context from re-rendering everything (Must know)

**Ask:** Every component using this context re-renders too often. Improve it.

**Answer:**

```jsx
// before: a new object on every render, and one context for everything
<AppContext value={{ user, setUser, theme, setTheme }}>

// after: split by topic, and keep each value stable
function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const value = useMemo(() => ({ user, setUser }), [user]);
  return <UserContext value={value}>{children}</UserContext>;
}
```

There are two problems in the original code. The value is a new object on every render, so all consumers render even when nothing has changed. In addition, unrelated data shares one context, so changing the theme also renders the components that only need the user.

I would split the context by topic and wrap the value in `useMemo`, so its reference stays the same until the user changes. For larger state, I would also put the `dispatch` function into its own context, because it never changes.

Wrapping a consumer in `React.memo` does not help here, because a context change goes past that check. One note about syntax: writing `<UserContext value={...}>` works from React 19. In earlier versions it is `<UserContext.Provider value={...}>`.

---

## Discussion: Client state vs server state (Must know)

**Ask:** What is the difference, and why does it matter?

**Answer:**

Client state belongs to the browser, and only the current user can change it. Examples are an open menu, the selected tab, or a draft in a form.

Server state is a copy of data that lives somewhere else. Other users can change it, so our copy can become outdated at any time. It needs loading and error states, caching, and a way to refresh.

The difference matters because the two need different tools. If I put API data into Redux by hand, I have to write all of that behaviour myself. TanStack Query or RTK Query already provide it. Once the server data is moved there, only a small amount of global client state usually remains.

---

## Discussion: When do you put state in the URL? (Must know)

**Ask:** Where would you keep filters, search text, and the page number?

**Answer:**

I would keep filters, search text, and the page number in the URL. The user can then refresh the page, use the back button, save a bookmark, or send the link to a colleague, and the same view appears.

The URL should be the only source for these values. If I also copied them into `useState`, the two could easily get out of sync.

There are a few practical details. While the user is typing, I keep the text in local state and update the URL after a short delay. I replace the history entry for each change, so the back button does not go through every letter. And I validate the values, because anybody can edit a URL.

---

## Discussion: Redux Toolkit, Zustand, or Context? (Must know)

**Ask:** You start a new project. Which one?

**Answer:**

| | Good fit |
| --- | --- |
| `useState` + Context | Few shared values that rarely change |
| Zustand | Some shared state that changes often, small setup |
| Redux Toolkit | Many related changes, a large team, need for an action log |

I would not start by choosing a library. I would first use local state, the URL, and a query library for server data. Often there is very little shared state left after that, and context is enough.

If some shared state changes frequently, I would add Zustand, because it is small and has selectors. For a large application with many related changes and several teams, I would choose Redux Toolkit. Its stricter structure and its developer tools are useful there.

In an existing project, I would normally continue with the tool that is already in use, because consistency is worth more than a small technical advantage.

---

## Coding: Write a tiny store (Bonus)

**Ask:** How would a library like Zustand work inside?

**Answer:**

```jsx
function createStore(initialState) {
  let state = initialState;
  const listeners = new Set();

  return {
    get: () => state,
    set: (update) => {
      const next = typeof update === 'function' ? update(state) : update;
      if (Object.is(next, state)) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function useStore(store, selector) {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}
```

The state is a normal variable outside React. The store has three functions: one to read the state, one to change it, and one to subscribe to changes. When the state changes, the store calls every listener.

`useSyncExternalStore` connects this to React. It subscribes when the component mounts and checks the selected value after each change. If that value is the same as before, the component does not render. This is exactly the advantage over context.

The selector must return a stable value. If it creates a new array or object every time, React sees a change on every check and the component gets into an endless loop.

---

## Discussion: Where should a modal's open state live? (Likely)

**Ask:** Where would you keep the state that says whether a modal is open?

**Answer:**

In most cases I would keep it in the component that contains the button for opening it. Nobody else needs to know about it, so a simple `useState` is enough.

If the modal should have its own link, for example a photo in a gallery, I would put it in the URL. The user can then share it, and the back button closes it.

I would only use a store when components in very different parts of the application have to open the same modal, such as a login dialog that appears whenever the session has expired.
