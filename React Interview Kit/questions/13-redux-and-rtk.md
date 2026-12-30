# Redux and Redux Toolkit

Same theme: many companies have a Redux codebase. You need to read it, extend it, and know when it isn't needed.

Chapters: [21](../21-redux-from-scratch-core-principles.md), [22](../22-redux-toolkit-the-modern-way.md), [23](../23-redux-middleware-side-effects.md)

---

## Discussion: Explain the Redux data flow (Must know)

**Ask:** What happens from a click to the screen?

**Answer:**

When the user clicks, the component dispatches an action. An action is a plain object that describes what happened, for example that an item was added to the cart.

The action first passes through the middleware, which can handle asynchronous work or logging. Then it reaches the reducer. The reducer receives the current state and the action, and it returns the new state.

The store saves that state and informs its subscribers. Every `useSelector` runs again, and only the components whose selected value has changed will render.

The data always moves in this one direction, which makes it easy to follow how a particular state came about.

---

## Discussion: What does Redux Toolkit improve? (Must know)

**Ask:** Why does Redux recommend Redux Toolkit over plain Redux?

**Answer:**

Redux Toolkit removes most of the repetitive code. With `createSlice`, I write the reducer and get the action creators automatically. In the past, constants, action creators, and reducers were often spread over several files.

It also uses Immer, so I can write `state.count += 1` and still get a correct immutable update. `configureStore` sets up the developer tools and the thunk middleware, and in development it warns me if I accidentally change the state directly.

It also includes RTK Query for loading and caching API data. Today it is the official way to write Redux, and plain `createStore` appears mainly in older projects.

---

## Discussion: Why must reducers be pure? (Must know)

**Ask:** Why can't a reducer call an API or generate a random ID?

**Answer:**

A reducer must return the same result whenever it receives the same state and action. If it called an API or generated a random ID, the result would be different each time.

This predictability has practical benefits. I can test a reducer with a simple function call, and the Redux developer tools can replay the recorded actions and arrive at exactly the same state.

If an action needs an ID or the current time, I create it before the action reaches the reducer, for example in the `prepare` function of the slice. API calls belong in a thunk or in RTK Query.

---

## Discussion: How does Immer work? (Likely)

**Ask:** Isn't `state.items.push(x)` a mutation?

**Answer:**

It looks like a mutation, but it is not one. Inside a slice, `state` is a draft, which is a proxy around the real state. Immer records every change I make to the draft and then creates a new object from those changes. The original state is not touched, and all parts that did not change keep their reference.

There are a few rules. In one reducer I should either change the draft or return a new value, but not both. Writing `state = newValue` does nothing, because it only changes a local variable.

It is also important that this only works inside Immer. Changing state like this in a component or in a plain reducer would be a real bug.

---

## Coding: This selector re-renders too often (Must know)

**Ask:** The component re-renders after every action, even unrelated ones. Why?

**Answer:**

```jsx
// before: filter() returns a new array each time
const openTodos = useSelector((state) => state.todos.filter((t) => !t.done));

// after: a memoized selector
const selectOpenTodos = createSelector(
  [(state) => state.todos],
  (todos) => todos.filter((t) => !t.done)
);
const openTodos = useSelector(selectOpenTodos);
```

`useSelector` compares the new result with the previous one using `===`. The `filter` method returns a new array on every call, so the comparison always fails, and the component renders after every action in the application.

`createSelector` solves this by remembering its last result. As long as `state.todos` has not changed, it returns the same array, and the component does not render.

Another option is to select the complete list and filter it in the component with `useMemo`. If I need several values from the store, I call `useSelector` several times and avoid returning a new object from a single call.

---

## Discussion: What is a thunk? What is createAsyncThunk? (Must know)

**Ask:** What is a thunk, and what does `createAsyncThunk` add to it?

**Answer:**

A thunk is a function that I dispatch instead of a normal action object. The middleware calls it with `dispatch` and `getState`, so it can wait for an API response and then dispatch a real action.

`createAsyncThunk` adds a standard structure to this. It automatically dispatches a pending action, followed by a fulfilled or a rejected action. I handle these three cases in `extraReducers` to set the loading and error state.

One detail often causes confusion. The promise returned by `dispatch` does not reject when the request fails. If the component needs to react to the error, I call `.unwrap()`. For simply loading data, I would prefer RTK Query, because it needs less code.

---

## Discussion: Thunk vs saga (Likely)

**Ask:** When would you choose a saga over a thunk?

**Answer:**

A thunk is a normal asynchronous function, so everybody on the team can read it. For most applications, it is all we need.

A saga uses generator functions and is made for complicated processes. It can wait for several actions, cancel a running task, or coordinate steps that take place over a longer time. The disadvantage is that it takes longer to learn and is harder to debug.

I would only choose a saga for that kind of complexity. Redux Toolkit now also offers listener middleware, which can react to actions and covers many of the same cases with simpler code.

---

## Discussion: What shape should the store have? (Likely)

**Ask:** How do you store a list of posts with authors?

**Answer:**

I would store the data in a normalized form, similar to tables in a database. Each post is saved once under its ID, and a separate list of IDs keeps the order. A post refers to its author by ID instead of containing a copy of the author.

This has two advantages. When something changes, I update it in one place and every part of the UI shows the new value. Finding an item by its ID is also fast.

In Redux Toolkit, `createEntityAdapter` provides this structure with ready-made functions. If a query library manages the server data, I usually do not need to normalize it myself.

---

## Discussion: What should not go in Redux? (Must know)

**Ask:** What would you keep out of the Redux store?

**Answer:**

I would keep out everything that only one component needs, such as the text in a form or whether a dropdown is open. It makes the store larger without any benefit.

I would not store API data by hand, because RTK Query or TanStack Query handle it better. I would also not store values that can be calculated from other state, because a selector does that and is always correct.

Finally, the store should not contain anything that cannot be serialized, such as promises, class instances, or DOM nodes. They break the developer tools and make it impossible to save or restore the state reliably.
