import { useId, useRef } from "react";

/*
 * Tabs with the standard keyboard pattern: Left and Right move between tabs, Home and End go
 * to the ends, and only the selected tab is in the Tab order. Disabled tabs are skipped.
 *
 *   variant="underline"  sections of a page
 *   variant="pill"       switching audience or mode
 *
 * Use with <TabPanel>: <Tabs id="x" .../> <TabPanel tabsId="x" value={value}>...</TabPanel>
 */
export default function Tabs({ tabs, value, onChange, label, variant = "underline", id, className = "" }) {
  const auto = useId();
  const base = id || auto;
  const refs = useRef({});
  const enabled = tabs.filter((t) => !t.disabled);

  function onKeyDown(event) {
    const index = enabled.findIndex((t) => t.id === value);
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    let next = null;
    if (move) next = enabled[(index + move + enabled.length) % enabled.length];
    if (event.key === "Home") next = enabled[0];
    if (event.key === "End") next = enabled[enabled.length - 1];
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    refs.current[next.id]?.focus();
  }

  const list = variant === "pill"
    ? "inline-flex max-w-full gap-1 overflow-x-auto rounded-pill border border-line bg-surface p-1"
    : "flex gap-1 overflow-x-auto border-b border-line";
  const tab = (selected) => variant === "pill"
    ? `rounded-pill px-2 py-1.5 sm:px-4 ${selected ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"}`
    : `-mb-px border-b-2 px-4 py-2.5 ${selected ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`;

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={`${list} ${className}`}>
      {tabs.map((t) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id} type="button" role="tab" id={`${base}-tab-${t.id}`}
            ref={(node) => { refs.current[t.id] = node; }}
            aria-selected={selected} aria-controls={`${base}-panel-${t.id}`}
            tabIndex={selected ? 0 : -1} disabled={t.disabled}
            onClick={() => onChange(t.id)}
            className={`shrink-0 whitespace-nowrap font-display text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${tab(selected)}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ tabsId, value, children, className = "" }) {
  return (
    <div role="tabpanel" id={`${tabsId}-panel-${value}`} aria-labelledby={`${tabsId}-tab-${value}`} tabIndex={0} className={className}>
      {children}
    </div>
  );
}
