---
title: "Build: Custom Dropdown / Select"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-custom-dropdown-select
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Custom Dropdown / Select

*2 min read · Updated 23 Apr 2026 Topic 59 of 62 Bookmark Mark done Problem · Topic 59 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-custom-dropdown-select](https://www.geekyfrontend.in/learn/react-interview-kit/build-custom-dropdown-select)

---

**Problem:** Build a custom dropdown with keyboard navigation, outside click to close, and accessible markup.

**What This Tests:** Refs, keyboard events, click-outside pattern, controlled component, accessibility.

```jsx
function Dropdown({ label, options, value, onChange, placeholder = 'Select...' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);
  const id = useId();

  const selectedIndex = options.findIndex(o => o.value === value);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (!containerRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const open = () => {
    setActiveIndex(Math.max(selectedIndex, 0));   // start on the current value
    setIsOpen(true);
  };

  const select = (option) => {
    onChange(option);
    setIsOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        open();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();   // stop the page from scrolling
        setActiveIndex(i => Math.min(i + 1, options.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex(i => Math.max(i - 1, 0));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (options[activeIndex]) select(options[activeIndex]);
        break;
      case 'Escape':
      case 'Tab':
        setIsOpen(false);
        break;
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: 200 }}>
      <span id={`${id}-label`}>{label}</span>

      {/* Focus stays on this button. aria-activedescendant points at the active option. */}
      <button
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-activedescendant={isOpen ? `${id}-option-${activeIndex}` : undefined}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
        style={{ width: '100%', padding: '8px 12px', textAlign: 'left' }}
      >
        <span id={`${id}-value`}>{options[selectedIndex]?.label ?? placeholder}</span>
      </button>

      {isOpen && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10,
            margin: 0, padding: 0, listStyle: 'none', maxHeight: 200, overflow: 'auto',
            border: '1px solid #ccc', background: 'white',
          }}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              onClick={() => select(option)}
              onMouseEnter={() => setActiveIndex(index)}
              style={{
                padding: '8px 12px', cursor: 'pointer',
                background: index === activeIndex ? '#f0f0f0' : 'white',
                fontWeight: index === selectedIndex ? 'bold' : 'normal',
              }}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Usage
const options = [
  { value: 'react', label: 'React' },
  { value: 'vue', label: 'Vue' },
  { value: 'angular', label: 'Angular' },
];

function App() {
  const [selected, setSelected] = useState('');
  return <Dropdown label="Framework" options={options} value={selected} onChange={(opt) => setSelected(opt.value)} />;
}
```

**Key Concepts:** Click-outside with ref and document listener, keyboard navigation (Arrow Up/Down, Enter, Escape), active index tracking, controlled value, `combobox` / `listbox` / `option` roles with `aria-activedescendant`.

**What to say first:** "A native `<select>` already has keyboard, screen reader, and mobile support. I'd build a custom one only when the design needs it, and in a real project I'd use Radix or React Aria."

**Extensions:** type a letter to jump to an option, scroll the active option into view, flip upwards near the bottom of the screen.

---

## Learn More

- [Manipulating the DOM with Refs (click-outside) react.dev](https://react.dev/learn/manipulating-the-dom-with-refs)
- [Build a custom select/dropdown YouTube](https://www.youtube.com/watch?v=n_VdjuKvQ_Y)
- [Custom dropdown menu component YouTube](https://www.youtube.com/watch?v=t8JK5bVoVBw)
- [React custom dropdown menu YouTube](https://www.youtube.com/watch?v=Lg5kr69CzpE)
