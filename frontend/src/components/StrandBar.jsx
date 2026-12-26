import { sourceMeta } from "../lib/sources";

/*
 * A skill as two strands, the length of its score. The first strand is the source that backs it
 * most strongly. The second strand is every other source that agrees; with only one source it
 * stays a dashed outline, because a single source is still just a claim.
 * `backing` is [{ source, weight }], strongest first.
 */
export default function StrandBar({ score, backing, label }) {
  const [first, ...others] = backing;
  const total = others.reduce((sum, b) => sum + b.weight, 0) || 1;
  const width = `${Math.max(2, Math.min(100, score))}%`;
  const strand = (source) => {
    const meta = sourceMeta(source);
    return { background: meta.stroke, boxShadow: `inset 0 0 0 1px ${meta.outline}` };
  };
  return (
    <span role="img" aria-label={label} className="block w-full space-y-1">
      <span className="block h-2 overflow-hidden rounded-pill bg-line/60">
        {first && <span data-strand="1" data-source={first.source} className="grow-x block h-full rounded-pill" style={{ width, ...strand(first.source) }} />}
      </span>
      <span className="block h-2 overflow-hidden rounded-pill bg-line/60">
        {others.length ? (
          <span data-strand="2" className="grow-x flex h-full gap-px overflow-hidden rounded-pill" style={{ width }}>
            {others.map((b) => <span key={b.source} data-source={b.source} style={{ width: `${(b.weight / total) * 100}%`, ...strand(b.source) }} />)}
          </span>
        ) : (
          <span data-strand="open" className="block h-full rounded-pill border border-dashed border-ink-soft" style={{ width }} />
        )}
      </span>
    </span>
  );
}
