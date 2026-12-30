---
title: "Build: Star Rating Component"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-star-rating-component
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Star Rating Component

*1 min read · Updated 23 Apr 2026 Topic 56 of 62 Bookmark Mark done Problem · Topic 56 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-star-rating-component](https://www.geekyfrontend.in/learn/react-interview-kit/build-star-rating-component)

---

**Problem:** Build a star rating component with hover preview and click to select.

**What This Tests:** Controlled component, hover state management, dynamic styling.

```jsx
function StarRating({ value, onChange, max = 5, label = 'Rating' }) {
  const [hovered, setHovered] = useState(0);
  const name = useId();   // groups these radios together

  return (
    <fieldset style={{ border: 'none', padding: 0 }} onMouseLeave={() => setHovered(0)}>
      <legend>{label}</legend>
      {Array.from({ length: max }, (_, i) => i + 1).map(star => (
        <label
          key={star}
          onMouseEnter={() => setHovered(star)}
          style={{ fontSize: 32, cursor: 'pointer', color: star <= (hovered || value) ? '#FFB400' : '#DDD' }}
        >
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
            style={{ position: 'absolute', opacity: 0 }}
          />
          <span aria-hidden="true">★</span>
        </label>
      ))}
      <span>{value} / {max}</span>
    </fieldset>
  );
}

// Usage: the parent owns the value
function Review() {
  const [rating, setRating] = useState(0);
  return <StarRating value={rating} onChange={setRating} label="Rate this product" />;
}
```

**Key Concepts:** Hover state separate from the selected value, `hovered || value` for the preview, controlled component so the parent owns the rating, `Array.from` for a dynamic star count.

**Why radio buttons?** A rating is "pick one of five", which is what radios are. You get arrow keys and screen reader support for free. Clickable `<span>` elements give you neither. In real CSS, also show a focus outline on the star when its input is focused.

---

## Learn More

- [State: A Component’s Memory react.dev](https://react.dev/learn/state-a-components-memory)
- [Star rating component — step by step YouTube](https://www.youtube.com/watch?v=MTR0WFKWH78)
- [Star rating (interview question) YouTube](https://www.youtube.com/watch?v=3X8aebi9eA0)
- [Create a star rating component YouTube](https://www.youtube.com/watch?v=9sSBMF8K7sY)
