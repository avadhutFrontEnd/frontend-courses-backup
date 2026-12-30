# Measuring Performance Before You Fix

Same theme: find the real bottleneck before you optimize.

Came up in **Round 2: Technical Deep Dive** (~1 hour). Not a quiz. A discussion with follow-ups.

---

## Discussion: Measuring first

**Ask:** A page "feels slow." How do you start?

**Answer:**

I would not begin with `useMemo` or any other fix. My first question would be what "slow" actually means here, because each kind of slowness has a different cause.

| Symptom | What it often means | Where to look |
| --- | --- | --- |
| Slow first paint / blank screen | Large JS, big images, blocked render | Lighthouse, Network, LCP |
| Slow clicks / typing feels stuck | Main thread busy, heavy re-renders | Performance tab, INP |
| Layout jumps | Images or late content without size | CLS, element dimensions |
| One interaction is janky | One subtree doing too much work | React Profiler flamegraph |

If the page takes a long time to appear, I would look at Lighthouse and the Network tab, because the cause is usually too much JavaScript, large images, or a slow server. If clicking or typing feels slow, I would record it in the Performance tab and look for long tasks on the main thread. If one particular interaction is slow, the React Profiler shows me which component is responsible.

For a common language, I would use the Core Web Vitals. LCP measures loading, INP measures how quickly the page reacts, and CLS measures how much the layout jumps.

---

## Discussion: What "measure before you fix" looks like

**Ask:** What does measuring before fixing look like in practice?

**Answer:**

First, I reproduce the slow action in a way that I can repeat. Then I record it, either with the React Profiler or with the browser's Performance tab, and I look for the part of the tree that takes the most time.

Once I know the cause, I choose the fix that matches it. If too many components render, I reduce the renders. If a list is very long, I virtualize it. If the first load is slow, I send less JavaScript.

Then I measure the same action again. If the number has not improved, I remove the change, because it only adds complexity.

This is also why adding `useMemo` everywhere is usually a mistake. It costs something on every render, and it only helps where the profiler shows expensive work or where an unstable prop makes a memoized child render again.
