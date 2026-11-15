import Icon from "./Icon";

/** What a page shows when there is nothing yet, with a clear next step. `tone="error"` is for a failed load. */
export default function EmptyState({ title, body, action, tone = "default", icon }) {
  const error = tone === "error";
  const mark = icon || (error ? "alert" : null);
  return (
    <div className={`rounded-card border border-dashed px-6 py-10 text-center ${error ? "border-gap/50 bg-gap-soft/40" : "border-line bg-surface/60"}`}>
      {mark && (
        <span className={`mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full ${error ? "bg-gap-soft text-gap-text" : "bg-paper-dim text-ink-soft"}`}>
          <Icon name={mark} />
        </span>
      )}
      <p className="font-display text-lg font-medium">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
