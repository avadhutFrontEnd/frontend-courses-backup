# Output and Debugging

Same theme: "what does this print?" and "why is this broken?" Say your reasoning out loud. They grade the thinking.

---

## Coding: Order of logs with Effects (Must know)

**Ask:** What is logged on the first render? (No StrictMode.)

**Answer:**

```jsx
function Child() {
  console.log("child render");
  useLayoutEffect(() => { console.log("child layout"); }, []);
  useEffect(() => { console.log("child effect"); }, []);
  return null;
}

function Parent() {
  console.log("parent render");
  useLayoutEffect(() => { console.log("parent layout"); }, []);
  useEffect(() => { console.log("parent effect"); }, []);
  return <Child />;
}
```

The output is: parent render, child render, child layout, parent layout, child effect, parent effect.

React renders from the top down. It has to call the parent first to find out that there is a child. The Effects run in the opposite direction, from the children up to the parent, so a parent can rely on its children being ready.

All layout effects run before the normal effects. They belong to the phase before the browser paints, while the normal effects usually run after it.

---

## Coding: Cleanup order (Must know)

**Ask:** `id` changes from 1 to 2. What is logged?

**Answer:**

```jsx
function Room({ id }) {
  useEffect(() => {
    console.log("connect", id);
    return () => console.log("disconnect", id);
  }, [id]);
  console.log("render", id);
  return null;
}
```

The output is `render 2`, `disconnect 1`, and `connect 2`.

React first renders the component with the new `id`. After the DOM has been updated, it cleans up the old Effect and then runs the new one.

The cleanup logs 1 and not 2, because it was created in the previous render and remembers the values from that time. This is exactly what we need, because the connection to the old room has to be closed and not the one to the new room.

---

## Coding: State in a timeout (Must know)

**Ask:** Click three times quickly. What is on screen after a second?

**Answer:**

```jsx
function Counter() {
  const [count, setCount] = useState(0);
  const handleClick = () => {
    setTimeout(() => setCount(count + 1), 1000);
  };
  return <button onClick={handleClick}>{count}</button>;
}
```

The screen shows `1`. All three clicks happen before the first timer finishes, so each callback was created in a render in which `count` was 0. After one second, all three set the state to 0 + 1.

If I write `setCount((c) => c + 1)` instead, the result is 3, because React passes the current value to the function each time.

I would explain the general rule behind this: whenever the new state depends on the old one, the updater form is the safe choice, especially in asynchronous code.

---

## Coding: Why does the input lose focus? (Must know)

**Ask:** The input loses focus after every letter. Why?

**Answer:**

```jsx
function Page() {
  const [name, setName] = useState("");

  function NameField() {
    return <input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />;
  }

  return <NameField />;
}
```

The component `NameField` is defined inside `Page`, so every render of `Page` creates a new function. For React, a different function is a different component type. It removes the old input from the DOM and creates a new one, and the focus is lost.

The solution is to define `NameField` outside of `Page` and to pass the value and the handler as props. The function then stays the same, and React keeps the existing input.

The same symptom appears when a key changes on every render, for example with `key={Math.random()}`.

---

## Coding: Does the child re-render? (Must know)

**Ask:** The count changes. Does `Slow` render again?

**Answer:**

```jsx
function Frame({ children }) {
  const [count, setCount] = useState(0);
  return (
    <div>
      <button onClick={() => setCount(count + 1)}>{count}</button>
      {children}
    </div>
  );
}

const app = <Frame><Slow /></Frame>;
```

No, `Slow` does not render again. The element `<Slow />` was created outside of `Frame` and passed in as `children`. When the count changes, only `Frame` runs again, and it receives exactly the same element as before. React recognises the identical reference and skips it.

If `<Slow />` were written directly inside `Frame`, a new element would be created on each render, and `Slow` would render as well.

This is a useful technique. By moving state into a small wrapper and passing the expensive part as `children`, I can avoid renders without using `memo`.

---

## Coding: State stays when it shouldn't (Must know)

**Ask:** Typing for user A, then switching to B, still shows A's text. Why?

**Answer:**

```jsx
{isAdmin ? <Profile user={admin} /> : <Profile user={guest} />}
```

In both cases, a `Profile` component is rendered at the same position in the tree. For React, it is the same component that has received different props. It keeps the existing instance, and with it the state, including the text that was typed.

It does not matter that the JSX contains two separate branches. React only looks at the type and the position.

To separate the two, I give each one its own key, for example the ID of the user. React then removes the old component and creates a new one with empty state.

---

## Discussion: "Too many re-renders" (Must know)

**Ask:** What causes the error "Too many re-renders"?

**Answer:**

This error means that the state is set during rendering. Setting state causes another render, which sets the state again, and React stops after a certain number of attempts.

The most common reason is a handler that is called immediately. With `onClick={setOpen(true)}`, the function runs during the render. The correct form is `onClick={() => setOpen(true)}`, which passes a function that runs on a click.

A similar message is "Maximum update depth exceeded". There, the loop usually goes through an Effect that sets state which is also one of its dependencies, or that depends on an object created on every render.

---

## Discussion: "Objects are not valid as a React child" (Likely)

**Ask:** What does the error "Objects are not valid as a React child" mean?

**Answer:**

React can display text, numbers, and elements, but it does not know how to display a normal object. The error appears when I write something like `{user}` in JSX.

Usually I wanted to show a single property, such as `{user.name}`. A `Date` is also an object, so I have to convert it to text first, for example with `toLocaleDateString()`.

If the message mentions a promise, I have probably forgotten an `await`, or I have declared a client component as `async`, which is only supported for Server Components.

---

## Discussion: "Can't update a component while rendering a different component" (Likely)

**Ask:** What causes the warning "Cannot update a component while rendering a different component"?

**Answer:**

It means that one component changes the state of another one while it is rendering. A typical case is a child that calls a setter it received from its parent directly in the function body and not in an event handler.

Rendering should only calculate the output, so React warns about this side effect.

I would first ask whether the state is needed at all, because the parent can often calculate the value itself. If the update belongs to a user action, I move it into the event handler. Only if it reacts to something outside React would I use an Effect.

---

## Discussion: How do you debug a problem you can't reproduce? (Must know)

**Ask:** How do you debug a problem you can't reproduce?

**Answer:**

I would first collect facts: which user is affected, which browser and version they use, what exactly they did, and at what time. With this information, I look at the error tracker and at the server logs for the same period.

Then I try to recreate their situation. The difference is often a slow connection, a small screen, another language or time zone, or an account with much more data than my test account. I would also check what has changed since the problem first appeared. If necessary, `git bisect` finds the responsible commit.

If I still cannot reproduce it, I add specific logging, so the next occurrence gives us more information. Once the cause is found, I write a test that fails without the fix.

---

## Discussion: The page is slow. What do you do first? (Must know)

**Ask:** A colleague tells you that a page is slow. What do you do first?

**Answer:**

I would measure before I change anything, because I need to know whether loading, rendering, or the API is slow.

If the first load is slow, I look at the Network tab for large files and for requests that wait for each other. If the page reacts slowly to clicks or typing, I use the React Profiler to see which components render and how long they take. The Performance tab shows me long tasks that block the browser. If a single request takes most of the time, the cause is probably in the backend.

I then fix the largest problem first and measure again. There is more detail in [07-measuring-performance.md](07-measuring-performance.md).
