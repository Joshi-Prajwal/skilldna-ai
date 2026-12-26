import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * A button that opens a short list of actions, for a row in a table. Arrow keys, Home and End
 * move through it, Escape closes it, and focus goes back to the button. The list is drawn on
 * the page's main area so a scrolling table cannot cut it off.
 * items: [{ key, label, name?, danger?, onSelect }]   `name` is the fuller name read aloud.
 */
export default function Menu({ label, items, disabled = false }) {
  const [at, setAt] = useState(null); // where the open list goes, or null when closed
  const button = useRef(null);
  const list = useRef(null);
  const id = useId();
  const open = at !== null;

  const close = useCallback((returnFocus = true) => {
    setAt(null);
    if (returnFocus) button.current?.focus();
  }, []);

  const show = () => {
    const box = button.current.getBoundingClientRect();
    const height = items.length * 40 + 10;
    const below = window.innerHeight - box.bottom >= height;
    setAt({ host: button.current.closest('main, [role="dialog"]') || document.body, right: Math.max(8, window.innerWidth - box.right), top: below ? box.bottom + 4 : Math.max(8, box.top - height - 4) });
  };

  useLayoutEffect(() => {
    if (open) list.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (!list.current?.contains(event.target) && !button.current?.contains(event.target)) close(false);
    };
    const moved = () => close(false);
    document.addEventListener("mousedown", away);
    window.addEventListener("resize", moved);
    window.addEventListener("scroll", moved, true);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("resize", moved);
      window.removeEventListener("scroll", moved, true);
    };
  }, [open, close]);

  function onKeyDown(event) {
    const entries = [...list.current.querySelectorAll('[role="menuitem"]')];
    const index = entries.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      entries[(next + entries.length) % entries.length].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  }

  return (
    <>
      <button ref={button} type="button" disabled={disabled} aria-label={label} aria-haspopup="menu" aria-expanded={open}
              aria-controls={open ? id : undefined} onClick={() => (open ? close() : show())}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line font-display text-lg leading-none text-ink hover:bg-paper-dim disabled:cursor-not-allowed disabled:opacity-40">
        <span aria-hidden="true">⋯</span>
      </button>
      {open && createPortal(
        <div ref={list} id={id} role="menu" aria-label={label} onKeyDown={onKeyDown}
             className="fixed min-w-44 rounded-control border border-line bg-surface p-1 text-left shadow-3"
             style={{ top: at.top, right: at.right, zIndex: "var(--z-modal)" }}>
          {items.map((item) => (
            <button key={item.key} type="button" role="menuitem" tabIndex={-1} aria-label={item.name}
                    onClick={() => { close(); item.onSelect(); }}
                    className={`block h-10 w-full whitespace-nowrap rounded-lg px-3 text-left text-sm hover:bg-paper-dim focus-visible:bg-paper-dim ${item.danger ? "text-gap-text" : "text-ink"}`}>
              {item.label}
            </button>
          ))}
        </div>,
        at.host,
      )}
    </>
  );
}
