# TypeScript with React

Same theme: use types to make bugs impossible, not to decorate the code.

Chapter: [66](../66-typescript-with-react.md)

---

## Discussion: type vs interface (Must know)

**Ask:** What is the difference between `type` and `interface`?

**Answer:**

For the props of a component, both work equally well, so I would follow the existing style of the project.

The differences appear in special cases. An `interface` can be extended, and two declarations with the same name are merged, which is useful for libraries. A `type` can also describe unions, tuples, and types that are derived from others.

I use `type` when I need a union, for example `"loading" | "error" | "success"`, because an `interface` cannot express that directly.

---

## Discussion: any vs unknown vs never (Must know)

**Ask:** What is the difference between `any`, `unknown`, and `never`?

**Answer:**

`any` switches off type checking for a value. TypeScript allows everything, and the problem spreads to every variable that receives this value.

`unknown` also accepts every value, but I cannot use it until I have checked what it is. This makes it the right choice for data from outside and for errors in a `catch` block.

`never` describes a value that cannot exist. I find it useful in the default branch of a `switch`. If somebody adds a new case to a union and forgets to handle it, TypeScript reports an error there.

---

## Coding: Type a button that accepts everything a real button does (Must know)

**Ask:** Type a `Button` component so that it accepts every attribute of a real button.

```tsx
import type { ComponentPropsWithRef } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & { loading?: boolean };

function Button({ loading = false, disabled, children, ...rest }: ButtonProps) {
  return (
    <button disabled={disabled || loading} {...rest}>
      {loading ? 'Please wait…' : children}
    </button>
  );
}
```

**Answer:**

`ComponentPropsWithRef<"button">` contains all the props of a native button, including `onClick`, `type`, `aria-label`, and `ref`. I only add my own prop, `loading`, and pass the rest on to the element.

This is better than listing the props by hand. The component supports every valid attribute from the beginning, and TypeScript still reports a wrong one.

I combine `disabled` with `loading`, so the button cannot be clicked twice while a request is running.

---

## Coding: Make impossible states impossible (Must know)

**Ask:** Improve this type.

**Answer:**

```tsx
// before: allows loading AND error AND data together
type Before = { loading: boolean; error?: string; data?: string[] };

// after
type After =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; data: string[] };

function render(state: After) {
  if (state.status === 'loading') return 'Loading…';
  if (state.status === 'error') return state.error;
  return state.data.join(', ');   // TypeScript knows data exists here
}
```

The first version allows combinations that make no sense, for example loading and an error at the same time. Every component that uses it has to guess what such a combination means.

The second version is a discriminated union. Each state is described separately, and all of them share the `status` field. When I check that field, TypeScript knows which other fields exist. Data is only available in the success state, so I cannot use it too early by accident.

The compiler now prevents a whole group of bugs that we would otherwise have to find through testing.

---

## Coding: A generic Select (Likely)

**Ask:** Write a typed select that works for any item.

```tsx
type SelectProps<T> = {
  items: T[];
  value: T | null;
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  onChange: (item: T) => void;
};

function Select<T>({ items, value, getId, getLabel, onChange }: SelectProps<T>) {
  return (
    <select
      value={value ? getId(value) : ''}
      onChange={(e) => {
        const next = items.find((item) => getId(item) === e.target.value);
        if (next) onChange(next);
      }}
    >
      <option value="" disabled>Choose…</option>
      {items.map((item) => (
        <option key={getId(item)} value={getId(item)}>{getLabel(item)}</option>
      ))}
    </select>
  );
}
```

**Answer:**

The type parameter `T` stands for the type of the items. TypeScript derives it from the `items` prop, so the user of the component does not have to write it. If I pass a list of users, `onChange` gives me a user and not just a string.

A native `select` only works with strings. That is why the component asks for a function that returns the ID of an item. When the selection changes, it uses the ID to find the original object.

Without a generic type, I would have to use `any` or write a separate component for each kind of data.

---

## Discussion: How do you type events, refs, and children? (Must know)

**Ask:** How do you type events, refs, and children?

**Answer:**

For an event handler that I define separately, I use the specific event type with the element, for example `React.ChangeEvent<HTMLInputElement>`. If I write the handler directly in the JSX, TypeScript already knows the type.

For a ref to an element, I write `useRef<HTMLInputElement>(null)`. The value is `null` before the element is mounted, so I access it with `inputRef.current?.focus()`.

For `children`, I use `React.ReactNode`, because it includes everything that React can render, such as text, elements, lists, and `null`.

---

## Discussion: Does TypeScript protect you from bad API data? (Must know)

**Ask:** Does TypeScript protect you from bad API data?

**Answer:**

No, it does not. TypeScript types only exist during development and are removed in the build. If I write `const user = (await res.json()) as User`, I am only making a promise to the compiler, and nothing checks the real data.

To be safe, I validate the response where it enters the application, for example with a Zod schema. If the format is wrong, I get a clear error at that point and not a confusing one somewhere in the interface. The TypeScript type can be derived from the same schema, so I do not define it twice.

If the backend provides an OpenAPI description, I would also generate the types from it, so frontend and backend cannot drift apart unnoticed.

---

## Discussion: Useful utility types (Likely)

**Ask:** Which utility types do you use most, and for what?

**Answer:**

| Type | Example |
| --- | --- |
| `Partial<User>` | The body of an update |
| `Pick<User, 'id' \| 'name'>` | Props for a small card |
| `Omit<User, 'id'>` | The body of a create |
| `Record<Status, string>` | A label for every status. Forgetting one is an error |
| `ReturnType<typeof fn>` | The type of a function's result |

These types let me derive a new type from an existing one. If I add a field to `User`, all the derived types are updated automatically, and I do not have to maintain several similar definitions.

`Record` is especially helpful with a union as the key. If I create a label for every order status and later add a new status, TypeScript shows me immediately that its label is missing.

---

## Discussion: What does `satisfies` do? (Bonus)

**Ask:** What does `satisfies` do?

**Answer:**

`satisfies` checks that a value matches a type, but it keeps the more precise type of the value itself.

The difference becomes clear with an example. If I declare `const routes: Record<string, string> = {...}`, TypeScript forgets which keys exist and accepts `routes.anything`. If I write `const routes = {...} satisfies Record<string, string>`, the values are still checked, but TypeScript remembers the actual keys. A typing mistake in a key is then an error, and the editor can suggest the correct names.

---

## Discussion: How would you move a JavaScript project to TypeScript? (Likely)

**Ask:** How would you migrate an existing JavaScript project to TypeScript?

**Answer:**

I would do it step by step while the team continues to work on features. TypeScript can handle both kinds of files in one project when `allowJs` is enabled.

I would start with the files that many others depend on, such as shared utilities and the types of the API responses, because they improve the rest of the code immediately. After that, I would convert a component whenever we have to change it anyway.

I would use strict rules for the converted code from the beginning. Filling the project with `any` only to finish quickly would give us the effort of TypeScript without its benefits.
