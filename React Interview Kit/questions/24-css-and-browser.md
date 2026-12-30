# CSS and the Browser

Same theme: React runs on top of the browser. A mid-level developer knows both.

Grid layout is in [03-css-grid-dashboard.md](03-css-grid-dashboard.md).

---

## Discussion: What happens when you type a URL? (Must know)

**Ask:** What happens when you type a URL?

**Answer:**

The browser first uses DNS to find the IP address that belongs to the domain. Then it opens a connection, sets up encryption with TLS, and sends the request. A server or a CDN answers with the HTML.

While reading the HTML, the browser builds the DOM. It downloads the CSS and builds the CSSOM from it. Together they show which elements are visible and what they look like. The browser then calculates the position of every element, paints the pixels, and combines the layers on the screen.

The JavaScript is loaded in parallel. In a React application, React then renders the components, or it hydrates the HTML that came from the server. After that, the page may request its data from the API.

If the interviewer wants more detail, I would let them choose the part they are interested in.

---

## Discussion: Reflow vs repaint (Must know)

**Ask:** What is the difference between a reflow and a repaint?

**Answer:**

During a reflow, the browser calculates the size and position of elements again. This happens when I change a width or add an element, and it can affect large parts of the page. During a repaint, only the appearance changes, for example a colour, and the positions stay the same. A reflow is therefore the more expensive of the two.

For animations, I use `transform` and `opacity`, because the browser can usually handle them without either step.

A related problem is layout thrashing. If I change a style and then read a value such as `offsetHeight`, the browser has to calculate the layout immediately. In a loop, this becomes very slow. The solution is to read all values first and make all changes afterwards.

---

## Discussion: Flexbox vs Grid (Must know)

**Ask:** When do you use Flexbox, and when Grid?

**Answer:**

Flexbox arranges elements in one direction, either in a row or in a column. I use it for navigation bars, groups of buttons, and for aligning a few elements next to each other.

Grid controls rows and columns at the same time. I use it for the layout of a whole page and for card lists in which everything should line up in both directions.

In practice, I combine them. Grid defines the large areas of the page, and Flexbox arranges the content inside each area.

---

## Coding: Three ways to centre a box (Must know)

**Ask:** Centre a box horizontally and vertically. Show more than one way.

**Answer:**

```css
.a { display: grid; place-items: center; }

.b { display: flex; justify-content: center; align-items: center; }

.c-parent { position: relative; }
.c { position: absolute; inset: 0; margin: auto; width: fit-content; height: fit-content; }
```

I would normally use the first solution. With Grid, `place-items: center` centres the content in both directions with a single line.

With Flexbox, I need two properties: `justify-content` for the main axis and `align-items` for the other one. This is a good choice if the container already uses Flexbox.

The third solution takes the element out of the normal flow. It is useful for something that lies on top of other content, such as a loading indicator over an image.

In all three cases, the container needs a height. Otherwise it is only as tall as its content, and there is no space in which to centre vertically.

---

## Discussion: CSS specificity (Must know)

**Ask:** How does the browser decide which CSS rule wins?

**Answer:**

If several rules set the same property, the browser compares how specific their selectors are. An inline style is stronger than an ID, an ID is stronger than a class or an attribute, and a class is stronger than an element name. If two rules are equally specific, the later one wins.

`!important` overrides this order. I avoid it, because the next developer can only override it with another `!important`.

To prevent such conflicts, I keep selectors simple and mostly use a single class. CSS Modules or Tailwind help with this. For larger projects, `@layer` lets me define which group of styles has priority.

---

## Discussion: Position values (Must know)

**Ask:** Explain the different values of `position`.

**Answer:**

| Value | Placed relative to |
| --- | --- |
| `static` | Normal flow. The default |
| `relative` | Its own normal place |
| `absolute` | The closest positioned parent |
| `fixed` | The screen, unless a parent has `transform` |
| `sticky` | Normal, then sticks while scrolling in its parent |

Two of these cause the most questions. An `absolute` element is placed relative to its nearest positioned ancestor. That is why we often give the parent `position: relative`, even though the parent itself does not move.

A `sticky` element first behaves normally and then stays in place once it reaches a certain position while scrolling. If it does not work, I check two things. It needs a value such as `top: 0`, and no parent between it and the scrolling area should have `overflow: hidden`.

---

## Discussion: z-index: 9999 doesn't work (Must know)

**Ask:** An element has `z-index: 9999` but still appears behind another one. Why?

**Answer:**

A `z-index` is only compared within the same stacking context. If the parent of the element forms its own stacking context and lies below another part of the page, everything inside it stays below as well. The size of the number does not matter then.

A stacking context is created not only by a positioned element with a `z-index`, but also by properties such as `transform`, `filter`, or an `opacity` below 1. This is why the problem sometimes appears after adding an animation.

For modals and tooltips, the reliable solution is to leave the parent completely, either with a portal or with the native `dialog` element, which the browser places above everything else.

---

## Discussion: CSS Modules, Tailwind, or CSS-in-JS? (Must know)

**Ask:** How do CSS Modules, Tailwind, and CSS-in-JS compare?

**Answer:**

| | Good | Watch out |
| --- | --- | --- |
| **CSS Modules** | Local class names, no runtime cost | Names and files to manage |
| **Tailwind** | Fast, consistent, small CSS | Long class lists. Class names must be complete strings in the code |
| **Runtime CSS-in-JS** | Styles from props | Runtime cost, and doesn't work in Server Components |

CSS Modules are close to normal CSS and prevent conflicts between class names. Tailwind is fast to work with and keeps spacing and colours consistent, but the JSX contains long lists of classes. CSS-in-JS makes it easy to use props in styles, but the libraries that work at runtime cost performance and do not fit well with Server Components.

I would follow the existing choice of a project. For a new one, I would choose Tailwind or CSS Modules.

One typical mistake with Tailwind is a class name such as `bg-${color}-500`. Tailwind searches the source code for complete names and never finds this one, so the style is missing. I would map each value to a complete class name.

---

## Discussion: How do you build a responsive page? (Must know)

**Ask:** How do you make a page work on all screen sizes?

**Answer:**

I start with the layout for small screens and add rules for larger ones with `min-width`. The simple version is then the default, and I only add complexity where there is space for it.

I also try to use as few breakpoints as possible. Grid with `auto-fit` and `minmax` can adjust the number of columns on its own, and `clamp()` lets font sizes grow smoothly. If a component should react to the space it has and not to the whole window, I use container queries.

Images need `srcset` and `sizes`, so a phone does not download a desktop image. Buttons should be large enough for a finger, and I would test on a real device.

---

## Discussion: localStorage, sessionStorage, cookies, IndexedDB (Must know)

**Ask:** What are the differences between `localStorage`, `sessionStorage`, cookies, and IndexedDB?

**Answer:**

| | Size | Lives until | Sent to the server |
| --- | --- | --- | --- |
| localStorage | About 5 MB | You clear it | No |
| sessionStorage | About 5 MB | The tab closes | No |
| Cookie | About 4 KB | Its expiry date | Yes, on each request |
| IndexedDB | Large | You clear it | No |

I use `localStorage` for small settings that should remain, such as the selected theme. `sessionStorage` is limited to one tab and suits temporary data, such as a form that has not been finished. IndexedDB is made for large amounts of data and for applications that work offline.

Cookies are different because the browser sends them to the server with each request. That makes them the right place for a session, together with the `HttpOnly` attribute.

It is also worth knowing that `localStorage` works synchronously. Reading or writing a large value blocks the page for that time.

---

## Discussion: How does browser caching work? (Likely)

**Ask:** How would you configure browser caching for a React application?

**Answer:**

I would treat two kinds of files differently. The JavaScript and CSS files have a hash in their name, which changes whenever the content changes. They can be cached for a year and marked as `immutable`, because a new version always has a new name.

The `index.html` file always has the same name and refers to the current files. For this one, I would use `no-cache`. The browser may store it, but it has to ask the server before using it. If nothing has changed, the server answers with 304 and does not send the file again.

The names are easy to confuse: `no-cache` means that the browser must check first, while `no-store` means that nothing may be saved at all.

---

## Discussion: async vs defer (Likely)

**Ask:** What is the difference between `async` and `defer` on a script?

**Answer:**

Both attributes let the browser download the script while it continues to read the HTML. The difference is when the script runs.

A script with `async` runs as soon as it has been downloaded, even in the middle of the page, and the order of several scripts is not guaranteed. This suits independent scripts such as analytics.

A script with `defer` waits until the HTML has been read completely, and several scripts run in the order in which they appear. This suits application code that needs the DOM. Scripts with `type="module"` behave like this by default.
