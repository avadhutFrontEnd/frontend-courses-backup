---
title: "Virtualization: Rendering 10,000 Rows"
source: https://www.geekyfrontend.in/learn/react-interview-kit/virtualization-rendering-10-000-rows
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Virtualization: Rendering 10,000 Rows

*4 min read · Updated 16 Jul 2026 Topic 27 of 62 Bookmark Mark done 5 · Topic 27 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/virtualization-rendering-10-000-rows](https://www.geekyfrontend.in/learn/react-interview-kit/virtualization-rendering-10-000-rows)

---

# 5.3 - Virtualization: Rendering 10,000 Rows

---

## 🎯 What Interviewers Actually Ask

| Question | Level | Frequency |
| --- | --- | --- |
| "How do you render a very large list efficiently?" | 🟡🔴 | ★★★★☆ |
| "What is virtualization / windowing?" | 🔴 | ★★★☆☆ |
| "Have you used react-window or react-virtualized?" | 🔴 | ★★★☆☆ |
| "How would you implement infinite scroll?" | 🟡🔴 | ★★★★☆ |

---

## The Problem

Rendering 10,000 DOM nodes is slow. Even if each row takes 0.5ms to render, 10,000 rows take 5 seconds. The browser then has to manage all those nodes for layout, paint, scrolling, and event handling.

But the user can only see maybe 20-30 rows at a time. Why render the other 9,970?

**Virtualization** (also called windowing) renders only the items that are currently visible in the viewport, plus a small buffer above and below for smooth scrolling. As the user scrolls, React mounts new items entering the viewport and unmounts items leaving it.

![i27_01_a3d2d8cf.png](assets/i27_01_a3d2d8cf.png)

---

## react-window

`react-window` is small and covers most lists. Version 2 changed the API: `FixedSizeList` and `VariableSizeList` became one `List` component. You will still see the v1 names in older code and tutorials.

```bash
npm install react-window
```

### Fixed-size list

```jsx
import { List } from 'react-window';

function Row({ index, style, items }) {
  return <div style={style} className="row">{items[index].name}</div>;
}

function VirtualizedList({ items }) {
  return (
    <List
      style={{ height: 500 }}     // the scrollable container
      rowComponent={Row}
      rowCount={items.length}
      rowHeight={50}              // pixels per row
      rowProps={{ items }}        // passed to every Row
    />
  );
}
```

Even with 100,000 items, only the visible rows plus a few extra exist in the DOM.

**Declare `Row` outside the component.** Inside, it would be a new component type on every render, so every row would remount.

| react-window v1 | react-window v2 |
| --- | --- |
| `<FixedSizeList itemSize={50}>` | `<List rowHeight={50}>` |
| `<VariableSizeList itemSize={fn}>` | `<List rowHeight={fn}>` |
| `itemCount`, `itemData` | `rowCount`, `rowProps` |
| Row passed as `children` | `rowComponent={Row}` |

### Rows with different heights

If you can calculate the height, pass a function:

```jsx
const rowHeight = (index, { messages }) => (messages[index].text.length > 100 ? 100 : 50);

<List
  style={{ height: 600 }}
  rowComponent={MessageRow}
  rowCount={messages.length}
  rowHeight={rowHeight}
  rowProps={{ messages }}
/>
```

If the height is only known after rendering (chat bubbles, images), the rows must be measured. Use `useDynamicRowHeight` in react-window, or TanStack Virtual, which gives you the numbers and leaves the markup to you.

---

## Infinite Scroll

Infinite scroll loads the next page when the user gets near the end. It solves a different problem: virtualization limits **DOM nodes**, infinite scroll limits **data fetched**. Long feeds often need both.

### With a virtualized list

```jsx
<List
  style={{ height: 600 }}
  rowComponent={Row}
  rowCount={items.length}
  rowHeight={50}
  rowProps={{ items }}
  onRowsRendered={({ stopIndex }) => {
    const nearEnd = stopIndex >= items.length - 10;
    if (nearEnd && hasMore && !isLoading) loadMore();
  }}
/>
```

### Manual Intersection Observer approach

Without virtualization, put an empty "sentinel" element after the list and watch it:

```jsx
function InfiniteScrollList({ items, hasMore, isLoading, loadMore }) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!hasMore || isLoading) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) loadMore(); },
      { rootMargin: '200px' }          // start before the user reaches the end
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, isLoading, loadMore]);

  return (
    <>
      <ul>{items.map(item => <li key={item.id}>{item.name}</li>)}</ul>
      <div ref={sentinelRef} />
      {isLoading && <p>Loading…</p>}
    </>
  );
}
```

---

## The Trade-offs of Virtualization

A good follow-up answer covers what you lose:

- Browser find (Ctrl+F) only finds rows that are in the DOM.
- Screen readers need help knowing the full list size. react-window v2 passes `ariaAttributes` to each row for this.
- Row state is lost when a row scrolls away, so keep it outside the row.
- Scroll position and unknown heights need care.

Pagination avoids all of this and is often the better product choice. CSS `content-visibility: auto` is a lighter option that skips rendering work for off-screen content but keeps it in the DOM.

---

## When to Virtualize

Not every list needs virtualization. Rough starting points, since row complexity matters more than the count:

| Item count | Recommendation |
| --- | --- |
| Under 100 | No optimization needed. Render normally. |
| 100 to 500 | Probably fine, but profile if you notice lag |
| 500 to 5,000 | Consider virtualization |
| Over 5,000 | Definitely virtualize |

---

## ⚡ Common Mistakes

**Mistake 1: Virtualizing short lists.** If your list has 50 items, virtualization adds complexity without benefit. The overhead of the windowing library might actually make it slower.

**Mistake 2: Forgetting the** `style` **prop.** react-window passes a `style` prop to each row for positioning. If you don't apply it, all rows stack on top of each other.

**Mistake 3: Not handling dynamic content.** If row height depends on content, pass a height function or measure the rows. Otherwise items will overlap.

---

## 🗣️ Interview Answer

> "When I need to render thousands of items, I use virtualization. Instead of rendering all 10,000 rows to the DOM, I render only the 20-30 that are visible in the viewport. As the user scrolls, new items mount and old ones unmount. I use react-window for this because it's small, or TanStack Virtual when I need full control of the markup or measured heights. For infinite scroll, I combine it with Intersection Observer to trigger data fetching when the user approaches the bottom. I only virtualize when the list exceeds a few hundred items. For short lists, it's unnecessary overhead."

---

## ✅ Key Takeaways

- **Virtualization** renders only visible items, keeping the DOM small and fast.
- `react-window` v2 has one `List` component. `rowHeight` takes a number or a function. v1 used `FixedSizeList` and `VariableSizeList`.
- **Always apply the** `style` **prop** from react-window to each row for correct positioning.
- **Infinite scroll** combines virtualization with Intersection Observer to load data on demand.
- Only virtualize lists with **hundreds or thousands** of items. Short lists don't need it.

---

## Learn More

- [react-window (windowing library) github.com](https://github.com/bvaughn/react-window)
- [TanStack Virtual github.com](https://github.com/TanStack/virtual)
- [Render large lists with react-window YouTube](https://www.youtube.com/watch?v=8glwCms18rQ)
- [Efficiently render 100,000 rows YouTube](https://www.youtube.com/watch?v=MFtvsEe2rUA)
- [Build a virtualized list from scratch YouTube](https://www.youtube.com/watch?v=Yz4eK-4LKXg)
