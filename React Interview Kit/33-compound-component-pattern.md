---
title: "Compound Component Pattern"
source: https://www.geekyfrontend.in/learn/react-interview-kit/compound-component-pattern
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Compound Component Pattern

*2 min read · Updated 24 Mar 2026 Topic 33 of 62 Bookmark Mark done 6 · Topic 33 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/compound-component-pattern](https://www.geekyfrontend.in/learn/react-interview-kit/compound-component-pattern)

---

# 6.4 - Compound Component Pattern

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "What is the Compound Component pattern?" | 🔴 | ★★★☆☆ |
| "How do compound components share state?" | 🔴 | ★★★☆☆ |
| "Give an example of compound components" | 🔴 | ★★★☆☆ |

---

## The Pattern

Compound components are a set of components that work together to accomplish a single task, sharing implicit state between them. The parent component manages the state, and children access it through Context, without the consumer needing to wire up props manually.

Think of `<select>` and `<option>` in HTML. They're separate elements but work together implicitly. The `<select>` manages which option is selected, and each `<option>` participates without explicit prop passing.

## Building a Compound Tab Component

```jsx
const TabsContext = createContext(null);

function useTabs() {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tab components must be used inside <Tabs>');
  return context;
}

function Tabs({ children, defaultValue }) {
  const [active, setActive] = useState(defaultValue);
  const baseId = useId();   // unique per <Tabs>, links each tab to its panel
  return (
    <TabsContext.Provider value={{ active, setActive, baseId }}>
      {children}
    </TabsContext.Provider>
  );
}

function TabList({ children, label }) {
  return <div role="tablist" aria-label={label}>{children}</div>;
}

function Tab({ children, value }) {
  const { active, setActive, baseId } = useTabs();
  const selected = active === value;
  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-selected={selected}
      aria-controls={`${baseId}-panel-${value}`}
      onClick={() => setActive(value)}
    >
      {children}
    </button>
  );
}

function TabPanel({ children, value }) {
  const { active, baseId } = useTabs();
  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      hidden={active !== value}
    >
      {active === value && children}
    </div>
  );
}
```

### The beauty is in the usage

```jsx
<Tabs defaultValue="profile">
  <TabList label="Account">
    <Tab value="profile">Profile</Tab>
    <Tab value="settings">Settings</Tab>
  </TabList>
  <TabPanel value="profile"><ProfilePage /></TabPanel>
  <TabPanel value="settings"><SettingsPage /></TabPanel>
</Tabs>
```

The consumer doesn't pass `active` or `setActive` anywhere. The components communicate through Context. Named values are safer than indexes, because you can reorder or hide a tab without breaking the others.

**To finish it for production:** add arrow-key movement between tabs, or use Radix or React Aria, which already handle it.

---

## Where You See This Pattern

Libraries that use compound components include: Headless UI (`<Menu>`, `<Listbox>`), Radix UI, and Chakra UI's `<Accordion>`, `<Tabs>`, `<Menu>`.

**Interview answer:** "Compound components are a group of components that share implicit state through Context. The parent manages the state, and children consume it without the user needing to pass props explicitly. It's like how HTML's `<select>` and `<option>` work together. It suits tabs, accordions, and dropdown menus, where the API should be declarative and composable. Libraries like Headless UI and Radix use this pattern extensively."

---

> **Part of the React Interview Preparation Kit** — [Back to Course Roadmap →](00-course-roadmap.md)

---

## Learn More

- [Compound Pattern (patterns.dev) patterns.dev](https://www.patterns.dev/react/compound-pattern)
- [Compound components pattern YouTube](https://www.youtube.com/watch?v=PPOKvugfi98)
- [The magic of compound components YouTube](https://www.youtube.com/watch?v=WSM2MpJIwFg)
- [Compound components (design patterns) YouTube](https://www.youtube.com/watch?v=N_WgBU3S9W8)
