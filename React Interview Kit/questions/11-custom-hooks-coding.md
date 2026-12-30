# Custom Hooks: Coding

Same theme: "write this hook" is one of the most common 10-minute tasks. Get the cleanup right and explain the edge case.

Chapters: [14](../14-custom-hooks-building-reusable-logic.md), [67](../67-specialised-hooks.md)

---

## Coding: useDebounce (Must know)

**Ask:** Return a value that only updates after the user stops changing it.

**Answer:**

```jsx
function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return debounced;
}
```

The hook keeps a second copy of the value that is updated with a delay. Whenever the value changes, the Effect starts a timer. If the value changes again before the timer finishes, React runs the cleanup first, which cancels the old timer. Only the final timer completes and updates the debounced value.

The input itself still uses the original value, so typing feels immediate. Only the code that uses the debounced value, such as the API request, has to wait.

---

## Coding: useDebouncedCallback (Likely)

**Ask:** Debounce a function, not a value. It must always call the latest version.

```jsx
function useDebouncedCallback(callback, delay = 300) {
  const callbackRef = useRef(callback);
  const timerRef = useRef(null);

  useEffect(() => { callbackRef.current = callback; });
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return useCallback((...args) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => callbackRef.current(...args), delay);
  }, [delay]);
}
```

**Answer:**

The timer is stored in a ref, because a normal variable would be created again on every render and we would lose the ability to cancel the previous call. The latest version of the callback is also stored in a ref, so the delayed call always works with current props and state.

`useCallback` keeps the returned function stable, which means it can be passed to memoized children.

When the component unmounts, any waiting call is cancelled. For a search field that is correct. For an auto-save feature it could lose the user's last change, so there I would run the pending call instead. I would ask the interviewer which behaviour they want.

---

## Coding: usePrevious (Must know)

**Ask:** Return the value from the previous render.

**Answer:**

```jsx
function usePrevious(value) {
  const ref = useRef(undefined);
  useEffect(() => { ref.current = value; }, [value]);
  return ref.current;
}
```

This works because of the order in which things happen. The component renders first and reads the old value from the ref. The Effect runs afterwards and stores the current value for the next render.

There is one limitation. If the component renders again for a different reason, the ref has already been updated, so the hook returns the current value and not an older one.

The React documentation also advises against reading a ref during rendering. If important logic depends on the previous value, I would compare the values in the event handler or keep the previous value in state.

---

## Coding: useToggle (Must know)

**Ask:** Write a hook that switches a value between true and false.

```jsx
function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = useCallback(() => setOn((v) => !v), []);
  return [on, toggle];
}
```

**Answer:**

The hook stores a boolean and returns it together with a function that reverses it. I use the updater form `setOn((v) => !v)` so that it always works with the latest value. If the function were called twice in the same event, both calls would count.

`useCallback` keeps the `toggle` function stable, so passing it to a memoized child does not cause unnecessary renders. In TypeScript, I would return the array with `as const`, so that each position keeps its own type.

---

## Coding: useLocalStorage (Must know)

**Ask:** Like `useState`, but it survives a refresh.

**Answer:**

```jsx
function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initialValue : JSON.parse(saved);
    } catch {
      return initialValue;   // blocked storage or broken JSON
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // full or blocked: keep working from memory
    }
  }, [key, value]);

  return [value, setValue];
}
```

The initial value is read inside a function, so `localStorage` is only accessed on the first render. Reading and writing are both wrapped in `try` and `catch`, because the storage can be blocked or full, and the saved text might not be valid JSON. In those cases the hook continues to work with the value in memory.

A common follow-up is how to keep several tabs in sync. The browser sends a `storage` event to the other tabs when a value changes, so the hook could listen to that event.

With server rendering, `localStorage` does not exist on the server, so the first render could differ from the HTML. I would then read the value in an Effect or use `useSyncExternalStore`. I would never store tokens or personal data this way.

---

## Coding: useFetch with race protection (Must know)

**Ask:** Fetch data for a URL. Handle loading, errors, and fast changes.

**Answer:**

```jsx
function useFetch(url) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading', data: null, error: null });

    async function load() {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setState({ status: 'success', data, error: null });
      } catch (error) {
        if (error.name === 'AbortError') return;
        setState({ status: 'error', data: null, error });
      }
    }

    load();
    return () => controller.abort();
  }, [url]);

  return state;
}
```

Whenever the URL changes, the hook resets its state and starts a new request. The cleanup aborts the previous request, so an old response cannot replace a newer one. An abort is not treated as an error.

I check `res.ok` because `fetch` only rejects when the network fails. A response with status 404 or 500 would otherwise look like a success.

I store one `status` value instead of several booleans, because this makes impossible combinations, such as loading and error at the same time, much harder to create.

I would also say what is missing: there is no caching, no sharing between components, and no retry. For a real application, I would use TanStack Query.

---

## Coding: useClickOutside (Must know)

**Ask:** Close a menu when the user clicks elsewhere.

**Answer:**

```jsx
function useClickOutside(ref, onOutside) {
  const handlerRef = useRef(onOutside);
  useEffect(() => { handlerRef.current = onOutside; });

  useEffect(() => {
    const onPointerDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) handlerRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [ref]);
}
```

The hook listens for `pointerdown` on the whole document. When the event happens, it checks whether the clicked element is inside the referenced element. If it is not, the hook calls the handler. The latest handler is stored in a ref, so the listener does not have to be removed and added again on every render.

I use `pointerdown` because it covers both mouse and touch.

There are two points I would add. The menu should also close with the Escape key, because otherwise keyboard users cannot leave it. And if part of the menu is rendered in a portal, it is outside the element in the DOM, so I would have to check that node as well.

---

## Coding: useInterval that can pause (Likely)

**Ask:** Write an interval hook that always uses the latest callback and can be paused.

```jsx
function useInterval(callback, delay) {
  const callbackRef = useRef(callback);
  useEffect(() => { callbackRef.current = callback; });

  useEffect(() => {
    if (delay === null) return;
    const id = setInterval(() => callbackRef.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
}
```

**Answer:**

The callback is stored in a ref and updated after every render. The interval calls whatever is currently in the ref, so it always sees the latest state. Because the Effect depends only on `delay`, a new callback does not restart the timer.

Passing `null` as the delay pauses the interval, because the Effect then returns before creating one. When the delay is a number again, a new interval starts.

From React 19.2, `useEffectEvent` can replace the ref and makes the code a little shorter.

---

## Coding: useMediaQuery (Likely)

**Ask:** Write a hook that tells the component whether a media query matches.

```jsx
function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    const list = window.matchMedia(query);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false   // server
  );
}
```

**Answer:**

A media query is external data that can change at any time, so `useSyncExternalStore` is the right tool. I subscribe to the `change` event of the media query and return its current `matches` value. The third function provides a value for server rendering, where there is no window.

The component only renders when the result changes from true to false or back. With a normal `resize` listener, it would render many times while the window is being resized.

I would only use this hook when the component really has to render something different. If the difference is purely visual, a CSS media query is simpler and works before JavaScript loads.

---

## Coding: useInView (Likely)

**Ask:** Tell me when an element is visible. Used for lazy loading and infinite scroll.

**Answer:**

```jsx
function useInView(rootMargin = '0px') {
  const [node, setNode] = useState(null);   // a callback ref, so a late element works too
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, rootMargin]);

  return [setNode, inView];
}
```

The hook uses `IntersectionObserver`, which tells me when an element enters or leaves the visible area. This is cheaper than a scroll listener, because the browser does the calculation and does not run my code on every scroll event.

I store the element in state and return the setter as the ref. This way the Effect also runs when the element appears later, for example after the data has loaded. With a normal ref, the Effect might run while the element is still missing and never try again.

The `rootMargin` option lets me start earlier. A value of `200px` reports the element as visible shortly before the user reaches it, which is useful for loading images or the next page.
