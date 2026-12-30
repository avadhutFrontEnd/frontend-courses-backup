# Debounce and Throttle

Same theme: controlling how often work runs when the user types or scrolls fast.

Came up in **Round 1: Online Assessment** (~90 minutes, 4 questions).

---

## Coding: Debounce for a search bar

**Ask:** Implement debouncing for an input that fires API calls on every keystroke.

**Why they ask:** Without debounce, every keystroke is a network call. They want performance thinking, not only the syntax.

**Answer:**

```js
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// usage
const onSearch = debounce((q) => fetchResults(q), 300);
input.addEventListener("input", (e) => onSearch(e.target.value));
```

Debouncing means we wait until the user pauses, and only then run the function once. Every time the user presses a key, the function clears the previous timer and starts a new one. As long as the user keeps typing, the timer never finishes. When they stop for 300 milliseconds, the last timer completes and a single API call goes out.

The `timer` variable lives in a closure, which is why it is remembered between calls. I use `fn.apply(this, args)` so that the original function still receives the right arguments and the right `this`.

A search box is the classic use case, because the results for a half-typed word are usually thrown away anyway.

---

## Discussion: Debounce vs throttle (search-box example)

**Ask:** What is the difference between debounce and throttle? Use a search box as the example.

| | Debounce | Throttle |
| --- | --- | --- |
| Idea | Run after things go quiet | Run at most once per interval |
| Search box | Wait ~300ms after the last keystroke, then fetch | Fetch at most once every 300ms while typing |
| Better for search? | Usually yes | Rarely for type-ahead search |

**Answer:**

Debounce waits for the activity to stop, while throttle lets the function run at a steady rate during the activity.

For a search box I would choose debounce, because I only care about the final text. If the user types "react" quickly, debounce sends one request for "react". Throttle would also send requests for incomplete words such as "re", and those results are of no use.

Throttle is the better choice when I need regular updates while something is still happening. Good examples are tracking the scroll position, resizing a window, or dragging an element.

---

## Coding: Throttle

**Ask:** Now write throttle. It should run at once, then at most once per interval.

```js
function throttle(fn, interval) {
  let last = 0;
  let timer = null;

  return function (...args) {
    const wait = interval - (Date.now() - last);
    clearTimeout(timer);
    if (wait <= 0) {
      last = Date.now();
      fn.apply(this, args);
    } else {
      timer = setTimeout(() => {
        last = Date.now();
        fn.apply(this, args);
      }, wait);
    }
  };
}
```

**Answer:**

This version runs the function immediately on the first call. After that, it calculates how much of the interval is left. If the interval has already passed, it runs again straight away. Otherwise, it sets a timer for the remaining time.

The timer is important because it makes sure the last call is not lost. Without it, the user could stop scrolling in the middle of an interval and we would never handle the final scroll position.

If the work is purely visual, such as moving an element while scrolling, I would consider `requestAnimationFrame` instead, because it matches the browser's own drawing speed.

---

## Discussion: Why does debounce break inside a React component?

**Ask:** You call `debounce(fn, 300)` in the component body and it still fires for every key. Why?

**Answer:**

It breaks because the component function runs again on every render. Each key press updates the state, which causes a render, and that render creates a completely new debounced function with its own timer. The new function knows nothing about the old timer, so nothing gets cancelled and every call goes through.

The solution is to keep one timer across renders. I can debounce the value with a `useDebounce` hook, or I can store the timer in a ref. In both cases I should clear the timer when the component unmounts.

I would also mention that debouncing does not solve the problem of responses arriving in the wrong order. For that, the previous request still has to be aborted.

Both hooks are written out in [11-custom-hooks-coding.md](11-custom-hooks-coding.md).
