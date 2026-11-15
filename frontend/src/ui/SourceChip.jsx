import { sourceMeta } from "../lib/sources";

/*
 * Names one evidence source next to a skill: a dot plus the word, never colour alone.
 * A filled dot means this source backs the skill; a hollow dot means it does not.
 */
export default function SourceChip({ source, active = true, label, className = "" }) {
  const meta = sourceMeta(source);
  const name = label || meta.label;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-2 py-0.5 font-mono text-[11px] ${
        active ? `${meta.border} ${meta.text}` : "border-line text-ink-soft"} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${active ? meta.fill : "border border-ink-soft"}`}
        style={active ? { outline: `1px solid ${meta.outline}` } : undefined}
      />
      {name}
      <span className="sr-only">{active ? ": backs this skill" : ": not shown here"}</span>
    </span>
  );
}
