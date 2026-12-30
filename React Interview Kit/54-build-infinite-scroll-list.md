---
title: "Build: Infinite Scroll List"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-infinite-scroll-list
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Infinite Scroll List

*2 min read · Updated 23 Apr 2026 Topic 54 of 62 Bookmark Mark done Problem · Topic 54 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-infinite-scroll-list](https://www.geekyfrontend.in/learn/react-interview-kit/build-infinite-scroll-list)

---

**Problem:** Build a list that loads more items as the user scrolls to the bottom.

**What This Tests:** Intersection Observer, pagination, useRef, effect cleanup, loading and error states.

```jsx
// Fake API: 5 pages of 20 items
async function fetchPage(page) {
  await new Promise(resolve => setTimeout(resolve, 800));
  const items = Array.from({ length: 20 }, (_, i) => {
    const id = (page - 1) * 20 + i + 1;
    return { id, title: `Item ${id}` };
  });
  return { items, hasMore: page < 5 };
}

function InfiniteScrollList({ loadPage = fetchPage }) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);            // the page we want loaded
  const [status, setStatus] = useState('loading'); // loading | idle | error | done
  const [attempt, setAttempt] = useState(0);
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);

  // Load whenever the wanted page changes, or the user retries
  useEffect(() => {
    let ignore = false;
    setStatus('loading');

    loadPage(page)
      .then(({ items: newItems, hasMore }) => {
        if (ignore) return;
        setItems(prev => [...prev, ...newItems]);
        setStatus(hasMore ? 'idle' : 'done');
      })
      .catch(() => { if (!ignore) setStatus('error'); });

    return () => { ignore = true; };   // also makes StrictMode's double run harmless
  }, [page, attempt, loadPage]);

  // Ask for the next page when the sentinel gets close
  useEffect(() => {
    if (status !== 'idle') return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setPage(p => p + 1); },
      { root: scrollRef.current, rootMargin: '100px' }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [status]);

  return (
    <div ref={scrollRef} style={{ height: 500, overflow: 'auto' }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map(item => (
          <li key={item.id} style={{ padding: 16, borderBottom: '1px solid #eee' }}>{item.title}</li>
        ))}
      </ul>
      <div ref={sentinelRef} style={{ height: 1 }} />
      {status === 'loading' && <p>Loading more...</p>}
      {status === 'error' && (
        <p>Could not load. <button onClick={() => setAttempt(a => a + 1)}>Retry</button></p>
      )}
      {status === 'done' && <p>No more items.</p>}
    </div>
  );
}
```

**Key Concepts:** Intersection Observer API on a sentinel element, observing only while idle so a page is never requested twice, ignoring stale responses, retry on error, end-of-data handling.

**What interviewers push on:**

- **Duplicates:** if new items are added at the top while the user scrolls, page 2 repeats items from page 1. Cursor pagination fixes this ("give me 20 after item X").
- **Long feeds:** the DOM keeps growing. Add virtualization (Chapter 27).
- **Real apps:** `useInfiniteQuery` from TanStack Query handles pages, errors, and caching (Chapter 68).

---

## Learn More

- [Intersection Observer API (MDN) MDN](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- [Easiest way to infinite scroll YouTube](https://www.youtube.com/watch?v=nR85ayDEVBc)
- [Infinite scrolling — machine coding round YouTube](https://www.youtube.com/watch?v=MsHbwbeJR8g)
- [Infinite scroll — full tutorial YouTube](https://www.youtube.com/watch?v=JWlOcDus_rs)
