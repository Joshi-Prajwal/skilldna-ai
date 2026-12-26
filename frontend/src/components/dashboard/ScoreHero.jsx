import { Link } from "react-router-dom";
import Button from "../../ui/Button";
import Card from "../../ui/Card";
import EmptyState from "../../ui/EmptyState";
import ScoreGauge from "../../ui/ScoreGauge";
import Skeleton from "../../ui/Skeleton";

/** The headline score, split by source, with the way into the working and the full report. */
export default function ScoreHero({ report, loading, error, onRetry, onExplain }) {
  if (error && !report) {
    return (
      <EmptyState tone="error" title="Could not load your SkillDNA report" body={error}
                  action={<Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>} />
    );
  }
  if (loading && !report) {
    return (
      <Card aria-label="Loading your score" aria-busy="true" className="flex flex-col items-center gap-4">
        <Skeleton className="h-52 w-52 rounded-full" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-11 w-64" />
      </Card>
    );
  }
  const empty = !report || report.all_scores.length === 0;
  return (
    <Card aria-label="Your SkillDNA score" className="flex flex-col items-center gap-4">
      <h2 className="font-mono text-xs uppercase tracking-widest text-ink-soft">Overall SkillDNA score</h2>
      <ScoreGauge score={empty ? null : report.overall_score} tier={empty ? null : report.tier} sources={report?.source_scores || {}} />
      {empty ? (
        <Button variant="primary" onClick={() => document.getElementById("add-evidence")?.scrollIntoView()}>
          Add your first source
        </Button>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <Button as={Link} variant="primary" to="/app/report">Open full report</Button>
          <Button variant="ghost" onClick={onExplain}>How was this score calculated?</Button>
        </div>
      )}
    </Card>
  );
}
