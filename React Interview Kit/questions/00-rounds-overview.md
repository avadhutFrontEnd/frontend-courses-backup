# Interview rounds overview

Questions from a frontend interview, grouped by type under this folder. Same kind of question lives in one file.

## Round 1: Online Assessment

**Duration:** about 90 minutes.  
**Shape:** MCQs on JavaScript fundamentals and CSS, plus a React coding section. Four questions total. Tighter than it sounds.

| # | Question | File |
| --- | --- | --- |
| 1 | Debounce for a search bar (coding) | [01-debounce-and-throttle.md](01-debounce-and-throttle.md) |
| 2 | Fix the re-rendering React component (coding) | [02-memoization-and-rerenders.md](02-memoization-and-rerenders.md) |
| 3 | CSS Grid dashboard (coding) | [03-css-grid-dashboard.md](03-css-grid-dashboard.md) |
| — | Concepts asked in that round (below) | several files |

**Concepts asked in Round 1:**

| Concept | File |
| --- | --- |
| Debounce vs throttle (search box) | [01-debounce-and-throttle.md](01-debounce-and-throttle.md) |
| What `memo` shallow-compares and where it fails | [02-memoization-and-rerenders.md](02-memoization-and-rerenders.md) |
| Why a parent re-renders children needlessly | [02-memoization-and-rerenders.md](02-memoization-and-rerenders.md) |
| What `useEffect` cleanup prevents in subscriptions | [05-useeffect-cleanup.md](05-useeffect-cleanup.md) |
| `React.lazy` + `Suspense` for a heavy route | [06-code-splitting-lazy-suspense.md](06-code-splitting-lazy-suspense.md) |
| How `key` resets component state on list reorder | [04-reconciliation-and-keys.md](04-reconciliation-and-keys.md) |

**Ideas Round 1 was testing:**

- Performance thinking behind debounce, not only the syntax
- `useMemo` against referential equality issues
- `grid-template-areas` for responsive layouts

---

## Round 2: Technical Deep Dive

**Duration:** about 1 hour.  
**Shape:** Not a quiz. A real discussion on React internals and frontend performance, with follow-ups that dig.

| # | Question | File |
| --- | --- | --- |
| 1 | Reconciliation: what happens when state changes; why `key={index}` breaks | [04-reconciliation-and-keys.md](04-reconciliation-and-keys.md) |
| 2 | When `useMemo` actually earns its cost | [02-memoization-and-rerenders.md](02-memoization-and-rerenders.md) |
| — | Measure first, code splitting, fix the real bottleneck | [07-measuring-performance.md](07-measuring-performance.md), [06-code-splitting-lazy-suspense.md](06-code-splitting-lazy-suspense.md) |

**What they wanted in Round 2:** reasoning, not API name lists. "Why does memoization help here?" mattered more than naming the hook.

---

## Full question bank (about 3 years of experience)

Files 01 to 07 come from the real interview above. Files 08 to 30 are extra practice for frontend and full-stack roles. They are **not** from that interview.

| Tag | Meaning |
| --- | --- |
| **Must know** | Answer without notes |
| **Likely** | Know the idea and one example |
| **Bonus** | Good to have. Skip it if time is short |

| File | What is inside |
| --- | --- |
| [08-react-fundamentals.md](08-react-fundamentals.md) | Elements, rendering, props, StrictMode, events, lifecycle |
| [09-state-and-batching.md](09-state-and-batching.md) | Snapshots, batching, mutation, derived state, reducers |
| [10-hooks-deep-dive.md](10-hooks-deep-dive.md) | Rules, stale closures, dependencies, refs, Effects you don't need |
| [11-custom-hooks-coding.md](11-custom-hooks-coding.md) | Ten hooks to write by hand |
| [12-context-and-state-management.md](12-context-and-state-management.md) | Context limits, server state, URL state, choosing a store |
| [13-redux-and-rtk.md](13-redux-and-rtk.md) | Data flow, Toolkit, selectors, thunks |
| [14-data-fetching.md](14-data-fetching.md) | Races, caching, optimistic updates, pagination, live updates |
| [15-forms-and-validation.md](15-forms-and-validation.md) | Validation timing, server errors, uploads |
| [16-routing-and-auth.md](16-routing-and-auth.md) | Protected routes, sessions, tokens, refresh, OAuth |
| [17-concurrent-react-and-react-19.md](17-concurrent-react-and-react-19.md) | Transitions, Actions, Suspense, Compiler |
| [18-ssr-nextjs-server-components.md](18-ssr-nextjs-server-components.md) | Rendering types, hydration, Server Components, caching |
| [19-typescript-with-react.md](19-typescript-with-react.md) | Props, unions, generics, runtime checks |
| [20-component-patterns.md](20-component-patterns.md) | Reuse, compound components, API design |
| [21-error-handling.md](21-error-handling.md) | Boundaries, user messages, monitoring |
| [22-testing.md](22-testing.md) | What to test, queries, MSW, flaky tests |
| [23-accessibility-and-security.md](23-accessibility-and-security.md) | Keyboard, focus, XSS, CSRF, CORS |
| [24-css-and-browser.md](24-css-and-browser.md) | Rendering steps, layout, stacking, storage, caching |
| [25-javascript-for-react.md](25-javascript-for-react.md) | Closures, event loop, promises, small utilities |
| [26-machine-coding.md](26-machine-coding.md) | Autocomplete, OTP, stopwatch, tree, table, toast, checkboxes |
| [27-output-and-debugging.md](27-output-and-debugging.md) | What does this print, common errors, debugging steps |
| [28-fullstack-questions.md](28-fullstack-questions.md) | API design, database, auth, queues, deploys |
| [29-scenarios-and-system-design.md](29-scenarios-and-system-design.md) | Feed, chat, dashboard, incidents, teamwork |
| [30-build-tooling-and-architecture.md](30-build-tooling-and-architecture.md) | Bundlers, tree shaking, folders, packages, CI |

**Where to start:**

| Interview | Files |
| --- | --- |
| Online assessment | 01, 03, 09, 25, 27 |
| React technical round | 02, 04, 05, 08, 10, 12, 14, 17 |
| Live coding | 11, 26, then chapters 48 to 62 |
| Full-stack round | 14, 16, 18, 23, 28 |
| Senior or manager round | 07, 20, 29, 30 |

**How to practise:** cover the answer, say yours out loud in under a minute, then compare. For code, type it from an empty file.

The full reading plan is in the [course roadmap](../00-course-roadmap.md).
