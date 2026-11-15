import { cloneElement, useId, useRef, useState } from "react";

/*
 * A short explanation shown on hover (after a moment) and on keyboard focus (at once).
 * Escape hides it. It is extra help only: a fact must never live in a tooltip alone.
 * Wrap one focusable element: <Tooltip content="..."><button>...</button></Tooltip>
 */
const HOVER_DELAY_MS = 300;

export default function Tooltip({ content, children, side = "top" }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  const show = (delay) => {
    window.clearTimeout(timer.current);
    if (delay) timer.current = window.setTimeout(() => setOpen(true), delay);
    else setOpen(true);
  };
  const hide = () => { window.clearTimeout(timer.current); setOpen(false); };

  const trigger = cloneElement(children, {
    "aria-describedby": open ? id : undefined,
    onFocus: (event) => { children.props.onFocus?.(event); show(0); },
    onBlur: (event) => { children.props.onBlur?.(event); hide(); },
    onKeyDown: (event) => { children.props.onKeyDown?.(event); if (event.key === "Escape") hide(); },
  });

  return (
    <span className="relative inline-flex" onMouseEnter={() => show(HOVER_DELAY_MS)} onMouseLeave={hide}>
      {trigger}
      {open && (
        <span
          role="tooltip" id={id}
          style={{ zIndex: "var(--z-tooltip)" }}
          className={`fade-in pointer-events-none absolute left-1/2 w-max max-w-64 -translate-x-1/2 rounded-control bg-ink px-3 py-1.5 text-xs leading-snug text-paper shadow-2 ${
            side === "bottom" ? "top-full mt-2" : "bottom-full mb-2"}`}
        >
          {content}
        </span>
      )}
    </span>
  );
}
