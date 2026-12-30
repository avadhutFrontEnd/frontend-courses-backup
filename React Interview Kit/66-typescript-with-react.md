---
title: "TypeScript with React"
course: React Interview Kit
tags: [react-interview-kit, added-notes]
---

# TypeScript with React

# 11.4 - TypeScript with React

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How do you type props?" | 🟢🟡 | ★★★★★ |
| "type vs interface?" | 🟡 | ★★★★★ |
| "How do you type events, refs, and children?" | 🟡 | ★★★★☆ |
| "any vs unknown?" | 🟡 | ★★★★☆ |
| "Write a generic component" | 🟡🔴 | ★★★★☆ |
| "What is a discriminated union?" | 🟡🔴 | ★★★★☆ |

---

## Typing Props

```tsx
import type { ReactNode } from 'react';

type CardProps = {
  title: string;
  size?: 'sm' | 'lg';                  // optional, only these values
  children: ReactNode;                 // anything React can render
  onSelect: (id: string) => void;
};

function Card({ title, size = 'sm', children, onSelect }: CardProps) {
  return (
    <section className={size} onClick={() => onSelect(title)}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
```

**Why not `React.FC`?** It works, but it adds little and can't express generic components. Typing the props directly is the common style now.

**`ReactNode` vs `ReactElement`:** `ReactNode` is anything renderable, including strings and `null`. `ReactElement` is only the result of JSX. Use `ReactNode` for `children`.

### type vs interface

Both work for props. `interface` can be extended and merged, which suits public library types. `type` can also describe unions, tuples, and mapped types. I would follow the project's style and use `type` when I need a union.

---

## Extending a Native Element

A reusable button should accept everything a `<button>` does.

```tsx
import type { ComponentPropsWithRef } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'danger';
};

function Button({ variant = 'primary', className = '', ...rest }: ButtonProps) {
  return <button className={`btn-${variant} ${className}`} {...rest} />;
}
```

`disabled`, `type`, `aria-label`, and `ref` now all work and are type checked. (`ref` as a normal prop needs React 19.)

---

## Events, Refs, and State

```tsx
import { useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';

type User = { id: string; name: string };

function UserSearch() {
  const [query, setQuery] = useState('');                    // inferred as string
  const [selected, setSelected] = useState<User | null>(null); // say it when it starts as null
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') inputRef.current?.blur();
  };

  return (
    <>
      <input ref={inputRef} value={query} onChange={handleChange} onKeyDown={handleKeyDown} />
      <button onClick={() => setSelected({ id: '1', name: query })}>Pick</button>
      <p>{selected?.name ?? 'Nobody selected'}</p>
    </>
  );
}
```

**Tip:** write the handler inline first and hover over `e`. The editor shows the type. You only need the explicit type when you move the handler out.

---

## Discriminated Unions: Make Bad States Impossible

With three separate fields, nothing stops `loading: true` together with an error. A union with a shared `status` field fixes that.

```tsx
type RequestState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: T };

function UserView({ state }: { state: RequestState<User> }) {
  switch (state.status) {
    case 'loading':
      return <p>Loading…</p>;
    case 'error':
      return <p role="alert">{state.message}</p>;
    case 'success':
      return <h1>{state.data.name}</h1>;   // data only exists here
    default: {
      const unreachable: never = state;    // error here if someone adds a new status
      return unreachable;
    }
  }
}
```

The same idea works for props that depend on each other:

```tsx
type LinkOrButton =
  | { href: string; onClick?: never }
  | { onClick: () => void; href?: never };
```

And for reducers, where each action has its own payload:

```tsx
type CartAction =
  | { type: 'add'; id: string }
  | { type: 'setQuantity'; id: string; quantity: number }
  | { type: 'clear' };
```

---

## Generic Components

A generic list keeps the item type, so `renderItem` knows what it receives.

```tsx
type ListProps<T> = {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
};

function List<T>({ items, getKey, renderItem }: ListProps<T>) {
  return <ul>{items.map((item) => <li key={getKey(item)}>{renderItem(item)}</li>)}</ul>;
}

const users: User[] = [{ id: '1', name: 'Asha' }];
const example = <List items={users} getKey={(u) => u.id} renderItem={(u) => u.name} />;
```

In a `.tsx` file, a generic **arrow** function needs a comma: `const List = <T,>(props: ListProps<T>) => ...`. Otherwise `<T>` looks like JSX.

---

## Context Without `undefined` Everywhere

```tsx
import { createContext, useContext } from 'react';

type AuthValue = { user: User | null; logout: () => void };
const AuthContext = createContext<AuthValue | null>(null);

function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;   // no longer null for callers
}
```

**Custom hooks that return a pair** need `as const`, or TypeScript makes an array of mixed types:

```tsx
function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = () => setOn((v) => !v);
  return [on, toggle] as const;   // readonly [boolean, () => void]
}
```

---

## API Data: Types Are Not Checks

`const user: User = await res.json()` compiles, but it proves nothing. `json()` returns `any`, so TypeScript believes you. If the API changes, you find out from a crash far away from the cause.

Check data where it enters the app:

```tsx
import { z } from 'zod';

const UserSchema = z.object({ id: z.string(), name: z.string() });
type ApiUser = z.infer<typeof UserSchema>;   // one source for the type and the check

async function getUser(id: string): Promise<ApiUser> {
  const res = await fetch(`/api/users/${id}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return UserSchema.parse(await res.json());   // throws here, with a clear message
}
```

---

## Quick Answers

| Question | Answer |
| --- | --- |
| `any` vs `unknown` | `any` turns checking off. `unknown` makes you check before use. In `catch`, treat the error as `unknown` |
| `never` | A value that can't exist. Used to prove a switch covers every case |
| `as` | You promise the type. No check happens. Use it rarely |
| `satisfies` | Checks a value against a type but keeps its exact type |
| `Partial`, `Pick`, `Omit`, `Record` | All optional, keep some keys, remove some keys, map of keys to values |
| `enum` or union? | String unions are simpler and add no runtime code |
| `strict` | Turn it on. `strictNullChecks` alone catches a large share of real bugs |

---

## 🗣️ Interview Answer

> "I type props with a plain type and let TypeScript infer the rest. For wrappers around native elements I use ComponentPropsWithRef, so they accept every normal attribute. For anything with several states, like a request, I use a discriminated union on a status field, so data is only available when it exists. I avoid any and use unknown at the edges. And since types disappear at runtime, I validate API responses with something like Zod and infer the type from the schema."

---

## ✅ Key Takeaways

- Type the props object directly. Use `ReactNode` for `children`.
- `useState<User | null>(null)` and `useRef<HTMLInputElement>(null)` need the explicit type.
- **Discriminated unions** stop impossible states and missing cases.
- **Generic components** keep the item type.
- Types vanish at runtime. **Validate external data.**

---

## Learn More

- [Using TypeScript react.dev](https://react.dev/learn/typescript)
- [React TypeScript Cheatsheet](https://react-typescript-cheatsheet.netlify.app/)
- [Narrowing typescriptlang.org](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
