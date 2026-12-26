import Card from "../../ui/Card";
import ProgressRing from "../../ui/ProgressRing";
import Skeleton from "../../ui/Skeleton";
import SourceChip from "../../ui/SourceChip";
import { SOURCE_ORDER } from "../../lib/sources";

/** How much of the picture is filled in: which sources count, and how many skills two of them agree on. */
export default function CoverageTile({ report, loading }) {
  if (loading && !report) return <Skeleton className="h-40" />;
  const present = SOURCE_ORDER.filter((key) => (report?.source_scores?.[key] || 0) > 0);
  const skills = report?.all_scores || [];
  const confirmed = skills.filter((s) => (s.sources || []).length >= 2).length;
  return (
    <Card aria-label="Evidence coverage" className="space-y-3">
      <div className="flex items-center gap-4">
        <ProgressRing value={(present.length / SOURCE_ORDER.length) * 100} size={56} stroke={6}
                      label={`${present.length} of ${SOURCE_ORDER.length} evidence sources added`} />
        <div>
          <h2 className="font-mono text-xs uppercase tracking-widest text-ink-soft">Evidence coverage</h2>
          <p className="font-display text-lg font-medium">{present.length} of {SOURCE_ORDER.length} sources</p>
          <p className="text-sm text-ink-soft">
            {skills.length === 0 ? "No skills found yet." : `${confirmed} of ${skills.length} skills are backed by two or more.`}
          </p>
        </div>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Sources">
        {SOURCE_ORDER.map((key) => <li key={key}><SourceChip source={key} active={present.includes(key)} /></li>)}
      </ul>
    </Card>
  );
}
