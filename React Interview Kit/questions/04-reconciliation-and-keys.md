# Reconciliation and Keys

Same theme: what React does on a state change, and how `key` controls identity.

Came up in **Round 1** (concepts) and **Round 2** (deep dive on reconciliation).

---

## Discussion: Walk me through what React does when state changes

**Ask:** Walk me through what React does when state changes.

**Answer:**

When I call a state setter, React schedules an update for that component. It then calls the component function again, together with its children, and gets back a new tree of React elements. This is the render phase, and nothing has changed on the screen yet.

Next, React compares the new tree with the previous one. This comparison is called reconciliation. It tells React exactly which parts of the page are different.

Finally, in the commit phase, React applies only those differences to the real DOM. After that it runs the Effects whose dependencies have changed.

The key point is that React does not rebuild the page. It calculates the difference and updates only what is necessary.

---

## Discussion: Why does `key={index}` break on reorders?

**Ask:** Why is using the array index as `key` a problem when the list can reorder or delete items?

**Answer:**

React uses the key to recognise each item in a list from one render to the next. An index describes a position, not an item. So when I delete the first row, the second row receives index 0, the third receives index 1, and so on.

From React's point of view, the first row was not removed. It believes that the content of every row changed and that the last row disappeared. This means it does more work than necessary.

The more serious problem is that state stays with the key. If the second row had an open dropdown or some typed text, that state can suddenly appear on a different row, which the user sees as a real bug.

The solution is to use a stable ID from the data, such as `key={item.id}`.

---

## Discussion: How `key` resets component state on list reorder

**Ask:** How can changing `key` reset component state?

**Answer:**

React treats a component with a different key as a completely different instance. It unmounts the old one and mounts a new one, so the local state, the Effects, and the DOM nodes all start again from the beginning.

We can use this on purpose. If I have a profile form and the selected user changes, I can write `<ProfileForm key={userId} />`, and the form is reset without any extra code.

It can also happen by accident. With index keys in a sortable list, the keys no longer match the items after a reorder, so the state appears on the wrong row. In both cases the principle is the same: the key defines the identity of a component.

---

## Discussion: What rules does React use to compare trees?

**Ask:** How does React decide to keep or replace a component?

**Answer:**

React follows a few simple rules. If the element type in a position has changed, for example from a `div` to a `span`, React removes the old subtree with all its state and builds a new one. If the type is the same, React keeps the existing instance and only updates its props. For lists, it uses the keys to match the items.

React uses these rules because a perfect comparison of two trees would be far too slow for a user interface. With these assumptions, the work grows roughly in line with the number of elements, and the result is correct for almost every real application.

---

## Discussion: What is Fiber?

**Ask:** What is React Fiber?

**Answer:**

Fiber is React's internal engine, and it was introduced in version 16. For every component, React keeps a small object called a fiber, which holds its state, its props, and information about its Effects.

The main benefit is that rendering is divided into small units of work. React can pause between these units, handle something more urgent such as typing, and continue later. The old engine had to finish the whole tree in one go.

This is what makes features like transitions and Suspense possible. Only the render phase can be interrupted, though. The commit phase always runs from start to finish, so the user never sees a half-updated page.

---

## Discussion: When is the index fine as a key?

**Ask:** Is it ever acceptable to use the index as a key?

**Answer:**

Yes, it is acceptable when the list is completely static. That means the items are never reordered, filtered, or inserted in the middle, and the rows do not contain any state or inputs. A fixed list of footer links is a good example.

If any of those conditions might change later, I would use a proper ID from the start.

What is never acceptable is `Math.random()` as a key. Every render would produce new keys, so React would destroy and recreate every row, losing all state and focus.
