import Icon from "./Icon";
import ProgressRing from "./ProgressRing";
import { sourceMeta } from "../lib/sources";

/*
 * The signature card: one per evidence source, in that source's pastel colour, with a round
 * "+" button to add it.
 *
 *   state="empty"        not added yet: the "+" button
 *   state="loading"      reading the upload: a ring and what is happening, in words
 *   state="counted"      it counts: a tick, and the points it earned
 *   state="not_counted"  kept but not counted: the reason, in one line
 *   state="replaced"     a newer upload took its place
 *   state="error"        could not be read: "Try again"
 */
const STATE = {
  empty: { label: "Not added", icon: null },
  loading: { label: "Reading", icon: null },
  counted: { label: "Counted", icon: "check" },
  not_counted: { label: "Not counted", icon: "alert" },
  replaced: { label: "Replaced", icon: "clock" },
  error: { label: "Could not read", icon: "alert" },
};

export default function SourceCard({
  source, state = "empty", title, description, detail, points, onAdd, addLabel, disabled = false, className = "", children,
  badge, expanded, // for a card that explains rather than uploads: its own label, and "+" opens more
}) {
  const meta = sourceMeta(source);
  const info = STATE[state] || STATE.empty;
  const name = title || meta.label;
  const problem = state === "error" || state === "not_counted";
  const canAct = state === "empty" || state === "error" || state === "not_counted" || state === "replaced" || state === "counted";
  const action = addLabel || (state === "error" ? `Try ${name} again` : state === "empty" ? `Add ${name}` : `Add another ${name}`);

  return (
    <article
      aria-label={`${name}: ${badge || info.label}`}
      aria-busy={state === "loading" || undefined}
      className={`group relative flex min-h-44 flex-col gap-3 rounded-card border p-5 ${meta.soft} ${meta.border} ${className}`}
    >
      <header className="flex items-center gap-2">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface/70 ${meta.text}`}>
          <Icon name={meta.icon} />
        </span>
        <h3 className="font-display text-base font-medium text-ink">{name}</h3>
      </header>

      <p className="text-sm leading-relaxed text-ink-soft">{description || meta.says}</p>
      {detail && <p role={problem ? "alert" : "status"} className={`break-words text-sm ${problem ? "text-gap-text" : "text-ink"}`}>{detail}</p>}
      {children}

      <footer className="mt-auto flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <span className={`inline-flex items-center gap-1 rounded-pill bg-surface/70 px-2.5 py-1 font-mono text-[11px] ${problem ? "text-gap-text" : meta.text}`}>
            {info.icon && <Icon name={info.icon} className="h-3 w-3" />}
            {badge || info.label}
          </span>
          {points != null && state === "counted" && (
            <p className="mt-1.5 font-mono text-xs text-ink">
              <span className="font-display text-lg font-medium">{points}</span> / {meta.max} points
            </p>
          )}
        </div>

        {state === "loading" ? (
          <ProgressRing size={44} color={meta.stroke} label={`Reading your ${name.toLowerCase()}`} />
        ) : canAct && onAdd ? (
          <button
            type="button" onClick={onAdd} disabled={disabled} aria-label={action} aria-expanded={expanded}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-paper transition-transform duration-200 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft"
          >
            <Icon name={expanded ? "minus" : "plus"} className="h-5 w-5 transition-transform duration-200 group-hover:rotate-90" />
          </button>
        ) : null}
      </footer>
    </article>
  );
}
