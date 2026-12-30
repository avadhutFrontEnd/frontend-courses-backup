# React Fundamentals

Same theme: the opening questions. Short answers, no hesitation. They decide how deep the interviewer goes next.

Chapters: [1](../01-what-is-react-virtual-dom-reconciliation.md), [2](../02-jsx-its-not-html.md), [3](../03-components-props-composition.md), [8](../08-event-handling-in-react.md)

---

## Discussion: What is React, and why use it? (Must know)

**Ask:** What is React and what problem does it solve?

**Answer:**

React is a JavaScript library for building user interfaces from reusable components. Its main idea is that I describe what the screen should look like for the current state, and React updates the DOM to match that description.

This solves a real problem. Without React, I have to find elements and change them by hand whenever the data changes. In a larger application it becomes very easy to forget one place, and then the screen no longer matches the data.

React only takes care of the user interface. For routing and data fetching we add other libraries, or we use a framework such as Next.js that includes them.

---

## Discussion: Element vs component (Must know)

**Ask:** What is the difference between a React element and a component?

**Answer:**

A component is a function that returns some UI, for example `function Card() {}`. An element is the plain object that JSX creates when I write `<Card />`. It simply describes which component to render and which props to give it.

Writing `<Card />` does not run the function. React runs it later, when it renders that part of the tree.

This is also the reason why we should write `<Card />` and never call `Card()` directly. If I call it myself, React does not see a separate component, and its hooks become part of the parent. That can break the order of the hooks.

---

## Discussion: Virtual DOM, and is it faster than the real DOM? (Must know)

**Ask:** What is the Virtual DOM? Is it faster?

**Answer:**

The Virtual DOM is a tree of plain JavaScript objects that describes the UI. When the state changes, React creates a new tree, compares it with the previous one, and updates only the parts of the real DOM that are different.

It is not faster than carefully written DOM code, because the comparison is additional work. Its real value is that I can write simple code that describes the whole screen, and React still keeps the number of DOM changes small.

If the interviewer asks what is usually slow in a React application, I would say it is rarely the DOM update. More often, too many components render, or one component does heavy work while rendering.

---

## Discussion: Render vs commit (Likely)

**Ask:** Does a re-render mean the DOM is updated?

**Answer:**

No, not necessarily. Rendering means that React calls the component function to find out what the UI should look like. Committing means that React applies the changes to the real DOM.

If a component renders and the output is the same as before, there is nothing to commit, and the DOM is not touched.

For that reason, an extra render is not automatically a problem. It only becomes one when the component is expensive or when it renders very often.

---

## Discussion: What makes a component re-render? (Must know)

**Ask:** When does a component re-render?

**Answer:**

There are four reasons. The component's own state changes, its parent renders, a context that it reads changes, or an external store that it subscribes to changes. A Redux store read with `useSelector` is an example of the last one.

Many people answer "when its props change", but that is not quite correct. By default, a child renders whenever its parent renders, even if its props are exactly the same. Props only decide the outcome when the child is wrapped in `React.memo`, or when React Compiler is used.

---

## Discussion: Props vs state (Must know)

**Ask:** What is the difference between props and state?

**Answer:**

Props are values that a component receives from its parent, and the component must not change them. State is data that the component owns itself, and it can change that data with the setter function.

The two are closely connected. The state of a parent is often passed to a child as a prop. If the child needs to change it, the parent also passes a function that the child can call.

If a value can be calculated from existing props or state, I would not store it anywhere. I would simply calculate it during the render, so it can never become outdated.

---

## Discussion: Why must a component be pure? (Likely)

**Ask:** What does "pure" mean for a component?

**Answer:**

A pure component returns the same JSX when it receives the same props and state, and it does not change anything outside itself while it is rendering.

This is important because React decides when and how often a component renders. It may render it twice in development, pause a render, or throw a render away. If the component changed a global variable or sent a request during rendering, these situations would cause bugs that are very hard to find.

Side effects such as requests, timers, and direct DOM changes should therefore go into event handlers or Effects.

---

## Discussion: What does StrictMode do? (Must know)

**Ask:** Why does my component render twice, or my API get called twice?

**Answer:**

StrictMode is a development tool that helps us find mistakes early. It renders each component twice, and it runs every Effect, then its cleanup, and then the Effect again. That is why a request inside an Effect appears twice in the Network tab.

The double render reveals components that are not pure. The repeated Effect reveals a missing cleanup.

None of this happens in production. If something breaks because of StrictMode, I would not remove it. I would add the correct cleanup, because the same bug could appear later when the user leaves the page and comes back.

---

## Discussion: Controlled vs uncontrolled component (Must know)

**Ask:** What is the difference?

**Answer:**

In a controlled component, React state holds the value of the input. I pass `value` and update it in `onChange`. This is useful when I need the value while the user is typing, for example for live validation or when one field depends on another.

In an uncontrolled component, the DOM holds the value. I may set a `defaultValue` and then read the result on submit, usually with `FormData`. This needs less code and causes fewer renders. File inputs always work this way.

An input should not switch between the two. If the value is `undefined` at first and becomes a string later, React shows a warning. Starting with an empty string avoids that.

---

## Discussion: Fragments and portals (Likely)

**Ask:** What is a Fragment? What is a portal?

**Answer:**

A Fragment lets me return several elements without adding an extra node to the DOM. This helps when an additional `div` would break a table or a flex layout. In a list, I have to write `<Fragment key={id}>`, because the short form `<>` cannot take a key.

A portal renders a component into a different place in the DOM, usually directly under `document.body`. It is useful for modals and tooltips, which would otherwise be cut off by a parent with `overflow: hidden`.

Only the DOM position changes. In the React tree, the component stays where it was, so context still works and React events still bubble up to the original parent.

---

## Discussion: How do events work in React? (Likely)

**Ask:** What is a synthetic event? Does React attach a listener to every button?

**Answer:**

React does not attach a listener to every button. It listens at the root container of the application, and when an event reaches it, React finds the matching component and calls its handler. This technique is called event delegation.

The handler receives a `SyntheticEvent`, which is a wrapper around the browser event with the same interface in every browser. If I need the original event, I can read `e.nativeEvent`.

One difference to remember is that `onChange` in React fires on every key press, while the native `change` event of a text field fires only when the user leaves it. I would also keep `preventDefault` and `stopPropagation` apart: the first stops the browser's default action, and the second stops the event from travelling further up.

---

## Discussion: Class component lifecycle and hooks (Likely)

**Ask:** How do lifecycle methods map to hooks?

**Answer:**

| Class | Hook |
| --- | --- |
| `componentDidMount` | `useEffect(fn, [])` |
| `componentDidUpdate` | `useEffect(fn, [deps])` |
| `componentWillUnmount` | The cleanup function |
| `shouldComponentUpdate` | `React.memo` |
| `getDerivedStateFromError`, `componentDidCatch` | No hook. Still needs a class |

This table is useful for reading older code, but the way of thinking is different. A class component asks at which moment in its life something should happen. An Effect describes what should stay in sync with the current props and state.

For example, instead of writing one piece of code for mounting and another for updating, I write a single Effect that depends on `userId`. It covers both situations, and its cleanup covers unmounting.

Error boundaries are the one exception. There is still no hook for them, so we need a class component or a library.
