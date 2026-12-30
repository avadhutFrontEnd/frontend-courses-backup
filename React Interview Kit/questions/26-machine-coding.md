# Machine Coding

Same theme: build a small thing in 30 to 45 minutes. Working first, then the edge cases, then style.

The round itself is explained in [chapter 48](../48-machine-coding-round-strategy-setup.md). Chapters [49](../49-build-counter-with-usereducer.md) to [62](../62-build-shopping-cart-with-context.md) build a counter, select-all checkboxes, todo app, search bar, nested circles, infinite scroll, multi-step form, star rating, accordion, modal, dropdown, tic-tac-toe, pagination, and cart.

**How to run the round:**

1. Ask two or three questions first, for example whether it needs keyboard support, a real API, or a mobile layout.
2. Explain which state you need before you start typing, and keep it as small as possible.
3. Get the basic version working in the first half of the time.
4. Then add the loading, error, and empty states, keyboard support, and cleanup.
5. At the end, explain what you would improve if you had more time.

---

## Coding: Autocomplete with keyboard (Must know)

**Ask:** Search as you type. Arrow keys move, Enter picks, Escape closes.

**Answer:**

```jsx
function Autocomplete({ label, search, onSelect }) {
  const id = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (!query.trim()) {
      setItems([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = setTimeout(async () => {
      try {
        const result = await search(query.trim(), controller.signal);
        if (controller.signal.aborted) return;
        setItems(result);
        setActive(-1);
        setStatus("done");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, search]);

  const choose = (item) => {
    setText(item.name);
    setQuery("");          // don't search again for the picked text
    setOpen(false);
    setActive(-1);
    onSelect(item);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") return setOpen(false);
    if (!open || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      choose(items[active]);
    }
  };

  const showList = open && items.length > 0;

  return (
    <div onBlur={() => setOpen(false)}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setQuery(e.target.value);
          setItems([]);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      <ul id={`${id}-list`} role="listbox" aria-label={label} hidden={!showList}>
        {items.map((item, i) => (
          <li
            key={item.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(item)}
          >
            {item.name}
          </li>
        ))}
      </ul>
      <p role="status">
        {open && status === "loading" && "Searching…"}
        {open && status === "error" && "Search failed. Try again."}
        {open && status === "done" && items.length === 0 && "No results."}
      </p>
    </div>
  );
}
```

I separate the text in the input from the query that is sent to the server. The text changes immediately, while the search waits 300 milliseconds. When the user selects a result, I update the text but clear the query, so the selection does not start another search.

The cleanup cancels both the timer and the running request. An old response can therefore never replace the results for a newer text.

The focus always stays in the input, even when the user moves through the list with the arrow keys. The `aria-activedescendant` attribute tells screen readers which option is currently active. I also prevent the default action on `mousedown`, because otherwise the input would lose focus and the list would close before the click is registered.

The `search` function has to be stable, so it should be defined outside the component or wrapped in `useCallback`. With more time, I would cache results and highlight the matching text.

---

## Coding: OTP input (Must know)

**Ask:** Six boxes. Typing moves forward, Backspace moves back, and paste fills everything.

**Answer:**

```jsx
function OtpInput({ length = 6, onComplete }) {
  const [digits, setDigits] = useState(() => Array(length).fill(""));
  const inputs = useRef([]);

  const update = (next) => {
    setDigits(next);
    if (next.every(Boolean)) onComplete(next.join(""));
  };

  const fillFrom = (index, text) => {
    const clean = text.replace(/\D/g, "").slice(0, length - index);
    if (!clean) return;
    const next = [...digits];
    [...clean].forEach((digit, i) => { next[index + i] = digit; });
    update(next);
    inputs.current[Math.min(index + clean.length, length - 1)].focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const target = digits[index] ? index : Math.max(index - 1, 0);
      const next = [...digits];
      next[target] = "";
      update(next);
      inputs.current[target].focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputs.current[index - 1].focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      inputs.current[index + 1].focus();
    }
  };

  return (
    <div role="group" aria-label="One-time code">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(node) => { inputs.current[i] = node; }}
          aria-label={`Digit ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          value={digit}
          onFocus={(e) => e.target.select()}
          onChange={(e) => fillFrom(i, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            fillFrom(i, e.clipboardData.getData("text"));
          }}
          onKeyDown={(e) => handleKeyDown(i, e)}
        />
      ))}
    </div>
  );
}
```

The state is an array with one entry for each box. All input goes through `fillFrom`, which removes everything except digits and distributes them from the current box onwards. Typing a single digit, pasting the complete code, and the automatic fill on a phone are therefore all handled by the same function.

Backspace clears the current box if it contains a digit. If it is already empty, it clears the previous one and moves the focus there, which is what users expect.

I deliberately do not set `maxLength`, because a phone may insert the complete code into the first box. I use `inputMode="numeric"` to show the number keyboard. The type `number` would be wrong here, because a code is not a number and may begin with a zero.

The index is acceptable as a key in this case, because the boxes never change their order.

---

## Coding: Stopwatch (Must know)

**Ask:** Start, stop, reset. It must stay accurate.

**Answer:**

```jsx
function Stopwatch() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAt = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setElapsed(Date.now() - startedAt.current), 100);
    return () => clearInterval(id);
  }, [running]);

  const start = () => {
    startedAt.current = Date.now() - elapsed;   // continue from the old time
    setRunning(true);
  };
  const stop = () => {
    setElapsed(Date.now() - startedAt.current);
    setRunning(false);
  };
  const reset = () => {
    setRunning(false);
    setElapsed(0);
  };

  return (
    <div>
      <output>{(elapsed / 1000).toFixed(1)}s</output>
      <button onClick={running ? stop : start}>{running ? "Stop" : "Start"}</button>
      <button onClick={reset}>Reset</button>
    </div>
  );
}
```

The most important decision is not to add 100 milliseconds at every tick. Timers are never perfectly exact, and browsers slow them down in background tabs, so a counter would show less and less accurate values. I store the time at which the stopwatch started and calculate the difference from the current time. The interval only refreshes the display.

When the user continues after a pause, I move the start time back by the time that has already passed. The stopwatch then continues from the old value.

The interval is created in an Effect that depends on `running`, and the cleanup removes it when the user stops or leaves the page.

---

## Coding: File explorer (Must know)

**Ask:** Show nested folders that open and close.

**Answer:**

```jsx
function TreeNode({ node }) {
  const [open, setOpen] = useState(false);

  if (!node.children) return <li>{node.name}</li>;

  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {node.name}
      </button>
      {open && (
        <ul>
          {node.children.map((child) => <TreeNode key={child.id} node={child} />)}
        </ul>
      )}
    </li>
  );
}

function FileExplorer({ root }) {
  return <ul><TreeNode node={root} /></ul>;
}
```

A folder can contain other folders, so the data is recursive, and the component can be recursive as well. `TreeNode` displays a file as simple text. For a folder, it displays a button and, when the folder is open, renders another `TreeNode` for each child. Each folder keeps its own open state. The `aria-expanded` attribute tells screen readers whether it is open.

**Follow-up: How would you add and delete items?**

The tree then has to be stored in the state of the parent, and I update it without changing the original:

```js
function addChild(node, parentId, child) {
  if (!node.children) return node;
  if (node.id === parentId) return { ...node, children: [...node.children, child] };
  return { ...node, children: node.children.map((c) => addChild(c, parentId, child)) };
}

function removeNode(node, id) {
  if (!node.children) return node;
  return {
    ...node,
    children: node.children.filter((c) => c.id !== id).map((c) => removeNode(c, id)),
  };
}
```

Both functions go through the tree and return new objects, so React can detect the change.

For a very large tree, I would store all nodes in a flat object by their ID, with a list of child IDs in each folder. An update then changes only one or two entries. Nested comments are the same problem with different data.

---

## Coding: Data table with search, sort, and pages (Must know)

**Ask:** Build a table that can be searched, sorted, and divided into pages.

**Answer:**

```jsx
function DataTable({ rows, columns, pageSize = 10 }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [page, setPage] = useState(1);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    const found = rows.filter((row) =>
      columns.some((col) => String(row[col.key]).toLowerCase().includes(text))
    );
    if (!sort.key) return found;
    const direction = sort.dir === "asc" ? 1 : -1;
    return found.toSorted((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      const order = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
      return order * direction;
    });
  }, [rows, columns, query, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pageCount);
  const pageRows = visible.slice((current - 1) * pageSize, current * pageSize);

  const sortBy = (key) => {
    setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
    setPage(1);
  };

  return (
    <>
      <input
        aria-label="Search rows"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setPage(1); }}
      />
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                aria-sort={sort.key !== col.key ? "none" : sort.dir === "asc" ? "ascending" : "descending"}
              >
                <button onClick={() => sortBy(col.key)}>{col.label}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row) => (
            <tr key={row.id}>{columns.map((col) => <td key={col.key}>{row[col.key]}</td>)}</tr>
          ))}
          {pageRows.length === 0 && <tr><td colSpan={columns.length}>No results.</td></tr>}
        </tbody>
      </table>
      <button disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
      <span>Page {current} of {pageCount}</span>
      <button disabled={current === pageCount} onClick={() => setPage(current + 1)}>Next</button>
    </>
  );
}
```

I store only what the user has chosen: the search text, the sorting, and the page. The visible rows are calculated from these values, so they can never be out of date.

The order of the steps is important. I first filter the rows, then sort them, and only then take the current page. If I divided them into pages first, the search would only cover the visible page. When the search or the sorting changes, I return to the first page, because the current one may no longer exist.

I use `toSorted`, because `sort` would change the original array. The `aria-sort` attribute tells screen readers how the table is sorted.

With many thousands of rows, the server should filter, sort, and divide the data. I would then also keep these values in the URL, so the view can be shared.

---

## Coding: Toast notifications (Likely)

**Ask:** Any component can show a message. It disappears after 3 seconds.

**Answer:**

```jsx
const ToastContext = createContext(null);

function ToastProvider({ children, duration = 3000 }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback((message) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message }]);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div role="status">
        {toasts.map((t) => <Toast key={t.id} toast={t} duration={duration} onDone={remove} />)}
      </div>
    </ToastContext>
  );
}

function Toast({ toast, duration, onDone }) {
  useEffect(() => {
    const timer = setTimeout(() => onDone(toast.id), duration);
    return () => clearTimeout(timer);
  }, [toast.id, duration, onDone]);

  return (
    <div>
      {toast.message}
      <button aria-label="Dismiss" onClick={() => onDone(toast.id)}>×</button>
    </div>
  );
}

const useToast = () => useContext(ToastContext);
```

The provider holds the list of messages and offers a `show` function through context. Any component can call it with the `useToast` hook.

Each toast is its own component and manages its own timer. If the user closes a toast early, it unmounts, and the cleanup removes the timer. A single timer for the whole list would be much harder to manage.

The context contains only the `show` function, which never changes. Components that use it therefore do not render when a message appears or disappears.

The container has `role="status"`, so screen readers announce new messages. With more time, I would pause the timer while the mouse is over a toast, because some people need longer to read.

---

## Coding: Nested checkboxes (Likely)

**Ask:** "Select all" is checked, empty, or half, depending on the items.

**Answer:**

```jsx
function SelectAll({ items }) {
  const [selected, setSelected] = useState(() => new Set());
  const all = items.length > 0 && selected.size === items.length;
  const some = selected.size > 0 && !all;

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return (
    <fieldset>
      <label>
        <input
          type="checkbox"
          checked={all}
          ref={(node) => { if (node) node.indeterminate = some; }}
          onChange={() => setSelected(all ? new Set() : new Set(items.map((i) => i.id)))}
        />
        Select all
      </label>
      {items.map((item) => (
        <label key={item.id}>
          <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
          {item.name}
        </label>
      ))}
    </fieldset>
  );
}
```

I store only the IDs of the selected items. Whether all or only some of them are selected can be calculated from the size of the set. If I stored "all selected" separately, it could easily contradict the individual checkboxes.

A `Set` fits well here, because I can check, add, and remove an ID quickly. I create a new `Set` for every change, because React would not notice a change to the existing one.

The half-selected state cannot be set in HTML. It is a property of the DOM element called `indeterminate`, so I set it through a ref.

If the list can change, I would also have to remove IDs that no longer exist, because otherwise the comparison of the sizes would be wrong.

---

## More to practise

| Task | What they watch for |
| --- | --- |
| Countdown timer | End time, not a counter. Cleanup |
| Image carousel | Wrap around, pause, keyboard |
| Kanban board | Moving between lists without mutation. A way to do it without dragging |
| Poll or quiz | Derived score, no going back after submit |
| Chat window | Scroll to the bottom only if the user is already there |
| Calendar month view | First weekday, days in the month, time zones |
| Undo and redo | `past`, `present`, `future`. A new action clears `future` |
| Memory card game | Locking clicks while two cards are open |
