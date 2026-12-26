import { api } from "../../lib/api";
import { useResource } from "../../lib/useResource";
import { formula } from "../../lib/evidence";
import { sourceMeta } from "../../lib/sources";
import { Drawer } from "../../ui/Dialog";
import Button from "../../ui/Button";
import EmptyState from "../../ui/EmptyState";
import { SkeletonLines } from "../../ui/Skeleton";

/*
 * The working behind the score, with the user's own numbers. Everything comes from
 * GET /report/{id}/explain, which runs the same functions as the score itself.
 */
const two = (n) => Number(n).toFixed(2);

function Working({ userId }) {
  const { data, loading, error, reload } = useResource(() => api.reportExplain(userId), userId);
  if (error) {
    return <EmptyState tone="error" title="Could not load the working" body={error}
                       action={<Button variant="ghost" size="sm" onClick={reload}>Try again</Button>} />;
  }
  if (loading || !data) return <SkeletonLines lines={8} />;
  if (data.skills.length === 0) return <EmptyState title="Nothing to show yet" body="Add a source that counts, then look again." />;

  return (
    <div className="space-y-6 text-sm">
      <section aria-label="Step 1: each skill" className="space-y-3">
        <h3 className="font-display text-base font-medium">1. Each skill</h3>
        <p className="text-ink-soft">
          Every mention of a skill in a counted document carries a confidence from 0 to 1. The mentions are combined
          with a "noisy-OR": the chance that not all of them are wrong. A second source raises a score a lot.
        </p>
        <ul className="divide-y divide-line">
          {data.skills.map((skill) => (
            <li key={skill.skill_name} className="space-y-1 py-2">
              <p className="flex justify-between gap-3">
                <span className="font-medium">{skill.display_name}</span>
                <span className="font-mono">{skill.score}</span>
              </p>
              <p className="text-xs text-ink-soft">
                {skill.evidence.map((e) => `${sourceMeta(e.source).label} ${two(e.confidence)}`).join(", ")}
              </p>
              <p className="break-words font-mono text-xs text-ink-soft">({formula(skill.evidence)}) × 100 = {skill.score}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Step 2: each source" className="space-y-3">
        <h3 className="font-display text-base font-medium">2. Each source</h3>
        <p className="text-ink-soft">
          A source earns a share of its fixed weight: the average score of the skills it backs, times the weight.
        </p>
        <ul className="space-y-2">
          {data.sources.map((s) => (
            <li key={s.source} className="flex flex-wrap justify-between gap-x-3">
              <span className={sourceMeta(s.source).text}>{sourceMeta(s.source).label}</span>
              <span className="font-mono text-xs">
                {s.skill_count === 0
                  ? `not added = 0 of ${s.weight}`
                  : `${two(s.average_score)} average (${s.skill_count} skill${s.skill_count === 1 ? "" : "s"}) × ${s.weight}% = ${s.points}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Step 3: the total" className="space-y-2 border-t border-line pt-4">
        <h3 className="font-display text-base font-medium">3. Total</h3>
        <p className="font-mono text-xs">{data.sources.map((s) => s.points).join(" + ")} = <strong className="text-base">{data.overall_score}</strong> out of 100</p>
        <p className="text-xs text-ink-soft">Confidences are shown rounded to two places. Documents that do not carry your name are not used.</p>
      </section>
    </div>
  );
}

export default function ScoreExplainer({ userId, open, onClose }) {
  return (
    <Drawer open={open} onClose={onClose} title="How was this score calculated?">
      <Working userId={userId} />
    </Drawer>
  );
}
