import { useCallback, useMemo, useRef, useState } from "react";
import { ToastContext } from "./ToastContext";
import Icon from "./Icon";

const TONE = {
  success: { box: "border-github/50", mark: "text-github-text", icon: "check" },
  error: { box: "border-gap/60", mark: "text-gap-text", icon: "alert" },
  info: { box: "border-line", mark: "text-ink-soft", icon: "info" },
};
const AUTO_DISMISS_MS = 4200;

/*
 * Short messages. Use useToast().show(message, tone). Bottom centre on a phone, bottom right
 * on a wide screen. Success and info go away by themselves and pause while the pointer is on
 * them; an error stays until it is dismissed, because it may be the only place the reason is.
 * Success is announced politely, errors assertively.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const arm = useCallback((id) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.set(id, window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS));
  }, [dismiss]);

  const show = useCallback((message, tone = "info") => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { id, message, tone: TONE[tone] ? tone : "info" }]);
    if (tone !== "error") arm(id);
  }, [arm]);

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div style={{ zIndex: "var(--z-toast)" }} className="pointer-events-none fixed inset-x-0 bottom-5 mx-auto flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-2 md:inset-x-auto md:right-5 md:mx-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            onMouseEnter={() => window.clearTimeout(timers.current.get(t.id))}
            onMouseLeave={() => { if (t.tone !== "error") arm(t.id); }}
            className={`reveal pointer-events-auto flex items-start gap-3 rounded-control border bg-surface px-4 py-3 text-sm text-ink shadow-3 ${TONE[t.tone].box}`}
          >
            <Icon name={TONE[t.tone].icon} className={`mt-0.5 h-4 w-4 shrink-0 ${TONE[t.tone].mark}`} />
            <span className="min-w-0 flex-1">{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)}
                    className="-m-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-paper-dim hover:text-ink">
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
