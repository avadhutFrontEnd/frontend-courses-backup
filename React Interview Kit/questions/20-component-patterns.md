# Component Patterns

Same theme: how to share behaviour, and how to design a component other people will use.

Chapters: [30](../30-containerpresentational-pattern.md) to [35](../35-solid-principles-in-react.md)

---

## Discussion: How do you reuse logic between components? (Must know)

**Ask:** How do you reuse logic between components?

**Answer:**

Today, custom hooks are the standard way to share logic. If two components both need to follow the window size or load a user, I move that logic into a hook, and each component calls it.

If I want to share the structure of the interface and not the logic, I use composition. A `Card` component, for example, defines the frame and receives its content as `children`.

In older code, we also find higher-order components and render props. I should be able to read them, but for new code hooks are usually simpler, because they do not add extra layers to the component tree.

---

## Discussion: What is a Higher-Order Component? (Must know)

**Ask:** What is a Higher-Order Component?

**Answer:**

A higher-order component is a function that receives a component and returns a new component with additional behaviour. A typical example is `withAuth(Page)`, which only shows the page to logged-in users.

The pattern has some disadvantages. Several of them together create many nested layers, two of them can overwrite the same prop, and it is not obvious where a prop comes from. For these reasons, hooks have replaced most of them.

One that we still use regularly is `React.memo`. I would also mention that a higher-order component must never be created during rendering, because React would see a new component each time and would lose all state inside it.

---

## Discussion: Compound components (Likely)

**Ask:** Design the API for a Tabs component.

**Answer:**

I would design it as a group of small components that work together: `Tabs`, `TabList`, `Tab`, and `TabPanel`. The parent keeps the active tab in state and shares it through context, so the user of the component does not have to connect anything manually.

The benefit is flexibility. The developer who uses it decides on the order and can add an icon or a badge anywhere. A single component would need a new prop for each of these wishes.

This pattern is useful for tabs, menus, and accordions. For a simple button, it would be unnecessary.

---

## Discussion: A component has 15 boolean props (Must know)

**Ask:** `<Button primary large rounded loading iconLeft ... />`. What is wrong?

**Answer:**

The main problem is that the props can be combined in ways that make no sense. What should happen if somebody sets both `primary` and `danger`? With 15 booleans, there are thousands of combinations, and nobody can test them all.

I would replace the related flags with one prop that has fixed values, such as `variant="primary"`. Only one variant can then be active. Content such as an icon should be passed as `children` and does not need a flag.

If two uses of the component have very little in common, I would create two separate components. They can still share smaller parts internally.

---

## Coding: Controlled and uncontrolled in one component (Likely)

**Ask:** A toggle should work alone, but a parent can also control it.

**Answer:**

```jsx
function Toggle({ checked, defaultChecked = false, onChange, label }) {
  const [internal, setInternal] = useState(defaultChecked);
  const isControlled = checked !== undefined;
  const on = isControlled ? checked : internal;

  const handleClick = () => {
    if (!isControlled) setInternal(!on);
    onChange?.(!on);
  };

  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={handleClick} />;
}
```

The component first checks whether the parent has passed `checked`. If so, the parent is in control, and the component shows exactly that value. If not, the component uses its own state, which starts with `defaultChecked`.

When the user clicks, it only updates its own state in the uncontrolled case, but it always calls `onChange`, so the parent can react in both cases.

Native inputs behave in the same way with `value` and `defaultValue`, so other developers already know the principle. The parent should not switch between the two modes while the component is mounted.

---

## Discussion: When do you split a component? (Must know)

**Ask:** How do you decide when to split a component into smaller ones?

**Answer:**

I split a component when a part of it has its own responsibility. A good sign is that this part has its own state, changes for different reasons than the rest, or is needed in a second place. Another sign is that I can easily give it a clear name.

Splitting can also improve performance. If only a small area changes frequently, I can move its state into its own component, and the rest no longer renders.

I would not split only because a file has reached a certain number of lines. If the new components need ten props to communicate with each other, the code has become harder to understand.

---

## Discussion: Copy the code or make it shared? (Likely)

**Ask:** Two places need almost the same code. Do you copy it or create a shared component?

**Answer:**

With two uses, I would often accept the duplication for the moment. At that point, it is not clear whether the two places are really the same or only look similar today.

When a third use appears, I can see which parts are common and which are different, and I can design a much better shared component.

A wrong abstraction is usually more expensive than some duplicated code. It collects special cases and flags over time, and everybody is afraid to change it. An exception is business logic, such as a price calculation. That should exist only once from the beginning.

---

## Discussion: Container and presentational components (Likely)

**Ask:** What is the container and presentational pattern, and is it still useful?

**Answer:**

The pattern divides a feature into two components. The container loads the data and contains the logic. The presentational component only receives props and displays them.

Today, a custom hook often takes over the role of the container, so we do not always need two components.

The idea behind it is still valuable. A component that depends only on its props is easy to test, easy to show in Storybook, and easy to use with data from another source.

---

## Discussion: Would you build or buy a component? (Likely)

**Ask:** Would you build a date picker yourself or use a library?

**Answer:**

I would use a library. A date picker, a combobox, or a menu looks simple, but correct keyboard control, screen reader support, and different languages take a lot of work. A mistake there excludes real users.

I prefer a headless library such as Radix or React Aria. It provides the behaviour and the accessibility, and I add our own design.

I would build components myself when they are simple or very specific to our product. Before I add a library, I would check its size, how actively it is maintained, and how difficult it would be to replace.
