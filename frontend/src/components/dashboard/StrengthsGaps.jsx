import Card from "../../ui/Card";
import Skeleton from "../../ui/Skeleton";
import { skillLabel } from "../../lib/chartTheme";

function List({ title, items, empty, gap }) {
  return (
    <Card aria-label={title}>
      <h2 className="mb-3 font-display text-lg font-medium">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-ink-soft">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((s) => (
            <li key={s.skill_name} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate">{skillLabel(s)}</span>
              <span className={`font-mono font-semibold ${gap ? "text-gap-text" : "text-ink"}`}>{Math.round(s.score)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function StrengthsGaps({ report, loading }) {
  if (loading && !report) {
    return <div className="grid gap-5 md:grid-cols-2"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>;
  }
  const has = (report?.all_scores || []).length > 0;
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <List title="Strengths" items={report?.strengths || []} empty="Your strongest skills appear here once a document counts." />
      <List title="Gaps to shore up" gap items={report?.gaps || []}
            empty={has ? "No skill is below 60. Nice work." : "Weakly shown skills appear here once a document counts."} />
    </div>
  );
}
