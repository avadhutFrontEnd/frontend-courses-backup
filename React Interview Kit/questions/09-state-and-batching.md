# State and Batching

Same theme: state is a snapshot. Most output questions come from this one idea.

Chapters: [4](../04-state-usestate-deep-dive.md), [11](../11-usereducer-when-usestate-isnt-enough.md)

---

## Coding: What does this log, and what is on screen? (Must know)

**Ask:** The button is clicked once. What happens?

**Answer:**

```jsx
function Counter() {
  const [count, setCount] = useState(0);

  const handleClick = () => {
    setCount(count + 1);
    setCount(count + 1);
    console.log(count);
    setCount((c) => c + 1);
  };

  return <button onClick={handleClick}>{count}</button>;
}
```

It logs `0`, and the screen shows `2`.

The value of `count` belongs to the current render, so it stays `0` throughout the whole handler. The first two calls therefore both tell React to set the state to 1. They do not add up.

The third call passes a function. React runs it with the latest value in the queue, which is 1 at that point, and the result is 2. The log prints `0` because the variable itself never changes during this render.

React processes all three updates together, so the component renders only once.

---

## Discussion: Why is setState asynchronous? (Must know)

**Ask:** Why can't I read the new value right after setting it?

**Answer:**

Calling the setter does not change the variable I already have. It asks React to render the component again, and in that new render the variable has the new value. In the current handler, I still see the old value.

React also waits until the handler has finished, so that several updates can be combined into a single render. That is better for performance, and it prevents the user from seeing a half-updated screen.

If I need the new value immediately, I calculate it first and use that: `const next = count + 1`. I would also mention that the setter does not return a promise, so using `await` on it has no effect.

---

## Discussion: What is batching? What changed in React 18? (Must know)

**Ask:** How many renders do three `setState` calls cause?

**Answer:**

Batching means that React collects several state updates and handles them in one render. If I call three setters in one click handler, the component renders once, not three times.

Before React 18, this only worked inside React event handlers. Updates inside a `setTimeout`, a promise, or a native event listener each caused their own render. Since React 18, updates are batched in all of these places.

There is one detail to keep in mind. Updates before and after an `await` cannot be combined, because the code after the `await` runs later. Those are two separate batches.

---

## Discussion: Why not mutate state? (Must know)

**Ask:** Why doesn't `items.push(x); setItems(items)` work?

**Answer:**

React decides whether the state has changed by comparing the old and new value with `Object.is`. When I push into an array, the reference stays the same, so React believes that nothing has changed and does not render.

Even if a render happens for another reason, memoized components and dependency arrays would still miss the change, because they also compare references.

The correct way is to create a copy, for example `setItems([...items, x])`. I have to be careful with `sort`, `reverse`, and `splice`, because they change the original array. I would copy first or use `toSorted`, `toReversed`, and `toSpliced`. For deeply nested data, a library like Immer keeps the code readable.

---

## Coding: Update a nested item (Must know)

**Ask:** Change the quantity of one item in one order, without mutation.

```js
const updateQuantity = (orders, orderId, itemId, quantity) =>
  orders.map((order) =>
    order.id !== orderId
      ? order
      : {
          ...order,
          items: order.items.map((item) =>
            item.id === itemId ? { ...item, quantity } : item
          ),
        }
  );
```

**Answer:**

The function creates a new object at every level that changes: the list, the matching order, its items, and the matching item. Everything else is returned as it is.

This detail matters for performance. The orders that did not change keep their original reference, so components wrapped in `React.memo` can skip rendering them.

If I made a deep copy of the whole structure instead, every reference would be new, and every row would render again even though only one number changed.

---

## Discussion: What is derived state? (Must know)

**Ask:** Should the filtered list be in state?

**Answer:**

No, the filtered list should not be in state. It can be calculated from the full list and the filter text, so those two values are all I need to store. I would calculate the filtered list during the render.

If I stored it separately, I would need an Effect to keep it up to date. That causes an additional render, and for a moment the screen shows the wrong list. Sooner or later, somebody also forgets to update one of the copies.

If the calculation is slow, I can wrap it in `useMemo`. The same idea applies to a selected item, where I would store only its ID and look up the object when I need it.

---

## Discussion: How do you reset state when a prop changes? (Must know)

**Ask:** A profile form keeps the old user's text when the user changes. Fix it.

**Answer:**

I would give the form a key that depends on the user: `<ProfileForm key={user.id} user={user} />`. When the key changes, React treats it as a new component, removes the old form with its state, and creates a fresh one for the new user.

Some developers use an Effect that copies the props into state. That does work, but the old values are shown for one render, and each new field has to be added to the Effect as well. The key solves the problem in one place, and it cannot be forgotten.

---

## Discussion: useState vs useReducer (Must know)

**Ask:** When would you pick `useReducer`?

**Answer:**

I would choose `useReducer` when several values change together, or when many handlers update the same state in different ways. A shopping cart or a multi-step form is a good example.

The advantage is that all the rules for changing the state are in one function. The component only says what happened, for example `dispatch({ type: "removed", id })`. The reducer is a plain function, so I can test it without rendering anything. The `dispatch` function also never changes, so it is easy to pass down.

For a single input or an open and closed flag, `useState` is shorter and clearer.

---

## Discussion: Where should state live? (Must know)

**Ask:** How do you decide where to put state?

**Answer:**

I start with the smallest possible scope, which is the component that uses the state. If two components need the same value, I move it up to their closest common parent.

Then I consider what kind of data it is. If it should survive a refresh or be part of a shared link, such as a filter, it belongs in the URL. If it comes from the server, a library like TanStack Query should manage it. If components in very different parts of the application need it, I would use context or a store.

Keeping state too high causes unnecessary renders. Keeping it in several places leads to copies that disagree with each other.

---

## Discussion: Lazy initial state (Likely)

**Ask:** What is the difference between `useState(load())` and `useState(load)`?

**Answer:**

With `useState(load())`, the function is called on every render, because JavaScript evaluates the argument before React sees it. React only uses the first result and ignores all the others, so the work is wasted.

With `useState(load)`, I pass the function itself, and React calls it only once, on the first render. If the function needs an argument, I write `useState(() => load(id))`.

This makes a difference when the initial value is expensive, for example when I read and parse a large object from `localStorage`.

---

## Discussion: Storing a function in state (Bonus)

**Ask:** Why does `setHandler(myFunction)` call my function?

**Answer:**

It happens because the setter accepts either a value or an updater function. When I pass a function, React assumes it is an updater, calls it with the previous state, and stores the result.

To store the function itself, I wrap it in another function: `setHandler(() => myFunction)`. React calls the outer function and stores `myFunction` as the value. The same applies to the initial value in `useState`.
