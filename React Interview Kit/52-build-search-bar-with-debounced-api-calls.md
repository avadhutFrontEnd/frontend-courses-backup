---
title: "Build: Search Bar with Debounced API Calls"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-search-bar-with-debounced-api-calls
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Search Bar with Debounced API Calls

*2 min read · Updated 23 Apr 2026 Topic 52 of 62 Bookmark Mark done Problem · Topic 52 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-search-bar-with-debounced-api-calls](https://www.geekyfrontend.in/learn/react-interview-kit/build-search-bar-with-debounced-api-calls)

---

**Problem:** Build a search input that calls an API after the user stops typing (debounced). Show loading and results.

**What This Tests:** Custom hooks (useDebounce), useEffect with dependencies, loading/error states, API integration.

```jsx
function useDebounce(value, delay = 500) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

function SearchBar() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('idle');   // idle | loading | success | error
  const debouncedQuery = useDebounce(query.trim(), 300);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults([]);
      setStatus('idle');   // also covers clearing the box while a request is running
      return;
    }

    const controller = new AbortController();
    setStatus('loading');

    fetch(`https://api.github.com/search/users?q=${encodeURIComponent(debouncedQuery)}`, {
      signal: controller.signal,
    })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);   // GitHub returns 403 when rate limited
        return res.json();
      })
      .then(data => {
        setResults(data.items ?? []);
        setStatus('success');
      })
      .catch(err => {
        if (err.name !== 'AbortError') setStatus('error');
      });

    return () => controller.abort();   // a newer search cancels the older one
  }, [debouncedQuery]);

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        aria-label="Search GitHub users"
        placeholder="Search GitHub users..."
      />

      <div aria-live="polite">
        {status === 'loading' && <p>Searching...</p>}
        {status === 'error' && <p>Search failed. Please try again.</p>}
        {status === 'success' && results.length === 0 && <p>No results found.</p>}
      </div>

      {status === 'success' && results.length > 0 && (
        <ul>
          {results.slice(0, 10).map(user => (
            <li key={user.id}>
              <img src={user.avatar_url} alt="" width={32} height={32} />
              {user.login}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

**Key Concepts:** Custom useDebounce hook, `AbortController` so an old response can't replace a new one, one `status` value instead of several booleans, separate empty and error states, `encodeURIComponent` for user input.

**What interviewers push on:**

- Debounce alone does not fix the race. Two requests can still overlap on a slow network.
- What happens if the user clears the box mid-request? The loading text must go away.
- Extension: cache results by query, or move to TanStack Query with `queryKey: ['users', debouncedQuery]`. For keyboard selection, see the autocomplete in [questions/26](questions/26-machine-coding.md).

---

## Learn More

- [Debouncing & Throttling explained css-tricks.com](https://css-tricks.com/debouncing-throttling-explained-examples/)
- [Debounced search input + API call YouTube](https://www.youtube.com/watch?v=MHm-2YmWEek)
- [Debounce input — stop spamming your API YouTube](https://www.youtube.com/watch?v=n52A60Z7Ha0)
- [Debounced input with a custom hook YouTube](https://www.youtube.com/watch?v=Wf7INnelvkI)
