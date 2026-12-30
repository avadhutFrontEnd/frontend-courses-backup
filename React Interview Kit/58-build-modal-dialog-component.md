---
title: "Build: Modal / Dialog Component"
source: https://www.geekyfrontend.in/learn/react-interview-kit/build-modal-dialog-component
course: React Interview Kit
tags: [geeky-frontend, react-interview-kit]
---

# Build: Modal / Dialog Component

*2 min read · Updated 23 Apr 2026 Topic 58 of 62 Bookmark Mark done Problem · Topic 58 of 62*

**Source:** [https://www.geekyfrontend.in/learn/react-interview-kit/build-modal-dialog-component](https://www.geekyfrontend.in/learn/react-interview-kit/build-modal-dialog-component)

---

**Problem:** Build a reusable modal with overlay, close on escape key, and close on outside click.

**What This Tests:** Focus management, Escape and outside click, cleanup, the children prop, portals.

```jsx
function Modal({ isOpen, onClose, title, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    dialog.showModal();                          // moves focus in, blocks the page behind
    document.body.style.overflow = 'hidden';     // prevent background scroll

    return () => {
      dialog.close();                            // focus goes back to the opener
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <dialog                       // always on the page, hidden until showModal()
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {          // Escape key
        e.preventDefault();       // let React state decide when it closes
        onClose();
      }}
      onClick={(e) => {           // the backdrop counts as the dialog itself
        if (e.target === e.currentTarget) onClose();
      }}
      style={{ padding: 0, border: 'none', borderRadius: 8, maxWidth: 500 }}
    >
      {/* The padding is on this inner div, so clicks inside never hit the dialog */}
      {isOpen && (
        <div style={{ padding: 24 }}>
          <h2 id={titleId}>{title}</h2>
          {children}
          <button type="button" onClick={onClose}>Close</button>
        </div>
      )}
    </dialog>
  );
}

// Usage
function App() {
  const [showModal, setShowModal] = useState(false);

  return (
    <div>
      <button onClick={() => setShowModal(true)}>Open Modal</button>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Confirm Action">
        <p>Are you sure you want to proceed?</p>
        <button onClick={() => setShowModal(false)}>Cancel</button>
        <button onClick={() => { alert('Confirmed!'); setShowModal(false); }}>Confirm</button>
      </Modal>
    </div>
  );
}
```

**Key Concepts:** The native `<dialog>` with `showModal()`, state in React as the single source of truth, scroll lock with cleanup, backdrop click with `e.target === e.currentTarget`, reusable via the children prop.

**What a modal must do, and who does it here:**

| Requirement | Handled by |
| --- | --- |
| Appear above everything, whatever the parent's `overflow` or `z-index` | `showModal()` puts it in the browser's top layer |
| Move focus into the modal, and return it on close | The browser |
| Keep the page behind it unusable | The browser makes it inert |
| Close on Escape | `onCancel` |
| Be announced with a name | `aria-labelledby` |

**Why is the `<dialog>` always rendered?** If you write `if (!isOpen) return null`, React removes the `<dialog>` before the cleanup can call `close()`. Focus is then lost instead of going back to the button. So keep the `<dialog>` and render only its **content** when open. The content still starts fresh each time.

### If they ask you to use a portal

The older way is a `<div>` in a portal. The portal solves clipping and stacking. **You must then write the focus handling yourself**, and that is the part most candidates forget.

```jsx
import { createPortal } from 'react-dom';

function PortalModal({ onClose, title, children }) {   // render it only while open
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key !== 'Tab') return;
      // Keep Tab inside the panel
      const items = panelRef.current.querySelectorAll('a[href], button:not([disabled]), input, select, textarea');
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus();
    };
  }, []);

  return createPortal(
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'grid', placeItems: 'center' }}
    >
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
           style={{ background: 'white', borderRadius: 8, padding: 24 }}>
        <h2>{title}</h2>
        {children}
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>,
    document.body
  );
}
```

**Portal follow-up:** a portal changes the DOM position, not the React position. Context still works, and React events still bubble to the React parent.

---

## Learn More

- [createPortal — for modals react.dev](https://react.dev/reference/react-dom/createPortal)
- [Reusable modal component with hooks YouTube](https://www.youtube.com/watch?v=46F4S-m-XEQ)
- [Accessible modals with <dialog> YouTube](https://www.youtube.com/watch?v=5zrwR4vqw5M)
- [Best way to add popup modals YouTube](https://www.youtube.com/watch?v=FSY2A0vzwko)
