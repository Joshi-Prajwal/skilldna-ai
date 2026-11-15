import { useState } from "react";
import Skeleton from "./Skeleton";
import { SOURCES, SOURCE_ORDER } from "../lib/sources";

/*
 * The SkillDNA score as a 270-degree arc, split into one coloured segment per evidence
 * source, each as long as the points that source earned. It does no maths of its own:
 * `sources` is the report's `source_scores` and `score` is its `overall_score`.
 *
 * Every segment is listed underneath with its name and points (colour is never the only
 * signal). Each list item can be focused and highlights its segment. With no data it shows
 * an empty track and a prompt. The arc draws in once; with reduced motion it is simply there.
 */
const SWEEP = 0.75; // three quarters of the circle

export default function ScoreGauge({ score, tier, sources = {}, size = 220, loading = false, className = "" }) {
  const [active, setActive] = useState(null);
  if (loading) return <Skeleton className={`mx-auto rounded-full ${className}`} />;

  const stroke = Math.round(size * 0.085);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const track = circumference * SWEEP;
  const empty = score == null || !SOURCE_ORDER.some((key) => (sources[key] || 0) > 0);

  let offset = 0;
  const segments = SOURCE_ORDER.map((key) => {
    const points = Math.max(0, Number(sources[key]) || 0);
    const length = (points / 100) * track;
    const segment = { key, points, length, start: offset, meta: SOURCES[key] };
    offset += length;
    return segment;
  });
  const total = Math.round((Number(score) || 0) * 10) / 10;
  const summary = empty
    ? "No score yet"
    : `SkillDNA score ${total} out of 100${tier ? `, ${tier}` : ""}. ${segments.map((s) => `${s.meta.label} ${s.points} of ${s.meta.max}`).join(", ")}.`;

  return (
    <figure className={`m-0 flex flex-col items-center gap-4 ${className}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={summary}>
          <g transform={`rotate(135 ${size / 2} ${size / 2})`} fill="none" strokeWidth={stroke}>
            <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-line)" strokeLinecap="round"
                    strokeDasharray={`${track} ${circumference}`} />
            {!empty && segments.filter((s) => s.length > 0).map((s) => (
              <circle
                key={s.key} cx={size / 2} cy={size / 2} r={r} stroke={s.meta.stroke}
                strokeDasharray={`${Math.max(s.length - 2, 0.5)} ${circumference}`} strokeDashoffset={-s.start}
                opacity={active && active !== s.key ? 0.3 : 1}
                className="ring-draw transition-opacity duration-150"
              />
            ))}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {empty ? (
            <p className="max-w-[60%] text-sm text-ink-soft">Add evidence to see your score</p>
          ) : (
            <>
              <p className="font-display font-semibold leading-none text-ink tabular-nums" style={{ fontSize: size * 0.26 }}>{total}</p>
              <p className="mt-1 font-mono text-xs text-ink-soft">out of 100</p>
              {tier && <p className="mt-2 rounded-pill bg-paper-dim px-2.5 py-0.5 font-mono text-[11px] text-ink">{tier}</p>}
            </>
          )}
        </div>
      </div>

      <figcaption className="w-full">
        <ul className="mx-auto max-w-64 space-y-0.5 text-sm">
          {segments.map((s) => (
            <li
              key={s.key} tabIndex={0}
              onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(s.key)} onBlur={() => setActive(null)}
              className="flex items-center justify-between gap-2 rounded-control px-2 py-1 hover:bg-paper-dim"
            >
              <span className="flex items-center gap-2 text-ink">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${s.meta.fill}`} style={{ outline: `1px solid ${s.meta.outline}` }} />
                {s.meta.label}
              </span>
              <span className="whitespace-nowrap font-mono text-xs text-ink-soft tabular-nums">
                {s.points} <span aria-hidden="true">/</span><span className="sr-only">of</span> {s.meta.max}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
