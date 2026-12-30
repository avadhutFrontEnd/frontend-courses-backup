# CSS Grid Dashboard Layout

Same theme: responsive layout with CSS Grid, especially `grid-template-areas`.

Came up in **Round 1: Online Assessment**.

---

## Coding: Responsive dashboard with CSS Grid

**Ask:** Build a responsive dashboard layout using CSS Grid.

**Answer:**

```css
.dashboard {
  display: grid;
  grid-template-areas:
    "nav nav"
    "side main";
  grid-template-columns: 240px 1fr;
}

.nav  { grid-area: nav; }
.side { grid-area: side; }
.main { grid-area: main; }

@media (max-width: 768px) {
  .dashboard {
    grid-template-areas:
      "nav"
      "side"
      "main";
    grid-template-columns: 1fr;
  }
}
```

I would use `grid-template-areas`, because it lets me describe the layout almost like a drawing. On desktop, the navigation is named in both columns of the first row, so it stretches across the top. The second row contains the sidebar, which is 240 pixels wide, and the main content, which takes the remaining space with `1fr`.

Each element is then assigned to an area by name with `grid-area`.

On screens up to 768 pixels, the media query changes the grid to a single column and lists the areas one below the other. I only redefine the template, and the elements themselves do not need any new rules. That is the main advantage of named areas: the layout is easy to read and easy to rearrange.
