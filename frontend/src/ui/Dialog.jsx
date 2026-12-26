import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/*
 * What every dialog needs: focus moves in when it opens and stays inside (Tab wraps), Escape
 * and a click on the backdrop close it, the page behind does not scroll, and focus goes back
 * to whatever opened it.
 */
function useDialog(open, onClose) {
  const panel = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const node = panel.current;
    const focusables = () => [...node.querySelectorAll(FOCUSABLE)].filter((el) => !el.hasAttribute("hidden"));
    (node.querySelector("[data-autofocus]") || focusables()[0] || node).focus();

    function onKeyDown(event) {
      if (event.key === "Escape") { event.stopPropagation(); close.current?.(); return; }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) { event.preventDefault(); node.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !node.contains(active))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !node.contains(active))) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = overflow;
      if (opener && typeof opener.focus === "function") opener.focus();
    };
  }, [open]);

  return panel;
}

function Shell({ open, onClose, title, description, children, footer, label, placement, className = "" }) {
  const panel = useDialog(open, onClose);
  const titleId = useId();
  const descriptionId = useId();
  if (!open) return null;

  const position = {
    center: "items-center justify-center p-4",
    right: "items-end justify-end md:items-stretch",
    left: "items-stretch justify-start",
  }[placement];
  const shape = {
    center: "reveal w-full max-w-md rounded-card",
    // a bottom sheet on a phone, a side panel on a wide screen
    right: "slide-up md:slide-in-right max-h-[85vh] w-full rounded-t-card md:max-h-none md:h-full md:w-[min(420px,100vw)] md:rounded-none md:rounded-l-card",
    left: "slide-in-left h-full w-[min(320px,86vw)] rounded-r-card",
  }[placement];

  return createPortal(
    <div className={`fixed inset-0 flex ${position}`} style={{ zIndex: "var(--z-modal)" }}>
      <div aria-hidden="true" data-testid="dialog-backdrop" onClick={onClose} className="fade-in absolute inset-0 bg-ink/55" />
      <div
        ref={panel} role="dialog" aria-modal="true" tabIndex={-1}
        aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : label}
        aria-describedby={description ? descriptionId : undefined}
        className={`relative flex flex-col overflow-hidden border border-line bg-surface text-ink shadow-3 ${shape} ${className}`}
      >
        {/* a div, not <header>: inside a dialog a header would be announced as a second page banner */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title && <h2 id={titleId} className="font-display text-lg font-medium">{title}</h2>}
            {description && <p id={descriptionId} className="mt-1 text-sm text-ink-soft">{description}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose}
                  className="-m-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-paper-dim hover:text-ink">
            <Icon name="close" />
          </button>
        </div>
        <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** A centred dialog for a question that must be answered (confirm, cancel). */
export function Modal(props) {
  return <Shell placement="center" {...props} />;
}

/** A panel from the side (`side="left"` for navigation); a bottom sheet on a phone when on the right. */
export function Drawer({ side = "right", ...props }) {
  return <Shell placement={side === "left" ? "left" : "right"} {...props} />;
}
