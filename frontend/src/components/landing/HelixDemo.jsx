import { useState } from "react";
import { formula, noisyOr } from "../../lib/evidence";
import { SOURCE_ORDER, sourceMeta } from "../../lib/sources";
import Icon from "../../ui/Icon";

/*
 * "A claim becomes verified": one example skill, four switches. The confidences are ones the
 * parsers really produce; the sum is the server's noisy-OR.
 */
const EXAMPLE = {
  resume: { confidence: 0.5, why: "listed and used in a project" },
  github: { confidence: 0.7, why: "main language in half the repos" },
  linkedin: { confidence: 0.4, why: "in the Skills section" },
  certificate: { confidence: 0.6, why: "named on a certificate" },
};

export default function HelixDemo() {
  const [on, setOn] = useState(["resume"]);
  const evidence = SOURCE_ORDER.filter((s) => on.includes(s)).map((source) => ({ source, confidence: EXAMPLE[source].confidence }));
  const score = noisyOr(evidence.map((e) => e.confidence));
  const standing = evidence.length === 0
    ? { label: "Not shown yet", text: "text-gap-text", icon: "alert" }
    : evidence.length === 1
      ? { label: "A claim", text: "text-resume-text", icon: "clock" }
      : { label: "Verified", text: "text-github-text", icon: "check" };
  const toggle = (source) => setOn((list) => (list.includes(source) ? list.filter((s) => s !== source) : [...list, source]));

  return (
    <div className="rounded-card border border-line bg-surface p-5 text-ink sm:p-6">
      <p className="font-mono text-[11px] uppercase tracking-widest text-ink-soft">Example</p>
      <h3 className="mt-1 font-display text-xl font-medium">Python</h3>
      <p className="mt-1 text-sm text-ink-soft">Switch sources on and off.</p>

      <div role="group" aria-label="Sources that show Python" className="mt-4 flex flex-wrap gap-2">
        {SOURCE_ORDER.map((source) => {
          const meta = sourceMeta(source);
          const pressed = on.includes(source);
          return (
            <button key={source} type="button" aria-pressed={pressed} onClick={() => toggle(source)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-sm ${
                      pressed ? `${meta.soft} ${meta.border} ${meta.text}` : "border-line text-ink-soft"}`}>
              <Icon name={pressed ? "check" : "plus"} className="h-4 w-4" />
              {meta.label}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex items-end justify-between gap-4" aria-live="polite">
        <p className="font-display text-5xl font-medium tabular-nums">{score}<span className="text-lg text-ink-soft"> / 100</span></p>
        <p className={`flex items-center gap-1.5 text-sm font-medium ${standing.text}`}>
          <Icon name={standing.icon} className="h-4 w-4" />{standing.label}
        </p>
      </div>

      {/* one stretch per source, each sized by how much of the remaining doubt it removes */}
      <div aria-hidden="true" className="mt-3 flex h-3 overflow-hidden rounded-pill bg-line">
        {evidence.map((e, i) => {
          const added = noisyOr(evidence.slice(0, i + 1).map((x) => x.confidence)) - noisyOr(evidence.slice(0, i).map((x) => x.confidence));
          return <span key={e.source} className={`h-full transition-[width] duration-300 ${sourceMeta(e.source).fill}`} style={{ width: `${added}%` }} />;
        })}
      </div>

      <ul className="mt-4 space-y-1 text-xs text-ink-soft">
        {evidence.map((e) => (
          <li key={e.source}>{sourceMeta(e.source).label} {e.confidence.toFixed(2)}: {EXAMPLE[e.source].why}</li>
        ))}
      </ul>
      {evidence.length > 0 && <p className="mt-3 break-words font-mono text-[11px] text-ink-soft">({formula(evidence)}) × 100 = {score}</p>}
    </div>
  );
}
