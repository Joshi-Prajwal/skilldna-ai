import Button from "../../ui/Button";
import Card from "../../ui/Card";
import Skeleton from "../../ui/Skeleton";
import { formatDate } from "../../lib/dates";
import { historyPoints } from "../../lib/evidence";

const W = 260, H = 64, PAD = 5;

export default function ScoreSparkline({ rows, loading, error, onRetry }) {
  if (loading && !rows) return <Skeleton className="h-32" />;
  const points = historyPoints(rows);
  const last = points[points.length - 1];
  const x = (i) => PAD + (i * (W - PAD * 2)) / Math.max(points.length - 1, 1);
  const y = (score) => H - PAD - (Math.max(0, Math.min(100, score)) / 100) * (H - PAD * 2);

  return (
    <Card aria-label="Score history" className="space-y-2">
      <h2 className="font-mono text-xs uppercase tracking-widest text-ink-soft">Score history</h2>
      {error ? (
        <div role="alert" className="text-sm text-gap-text">
          {error} <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>
        </div>
      ) : points.length < 2 ? (
        <p className="text-sm text-ink-soft">
          {last ? `${Math.round(last.score)} on ${formatDate(last.day)}. ` : "Nothing recorded yet. "}
          A score is recorded on each day you open your plan; the trend appears after two days.
        </p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full" role="img"
               aria-label={`Score from ${Math.round(points[0].score)} on ${formatDate(points[0].day)} to ${Math.round(last.score)} on ${formatDate(last.day)}`}>
            <polyline fill="none" stroke="var(--color-github)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                      points={points.map((p, i) => `${x(i)},${y(p.score)}`).join(" ")} />
            <circle cx={x(points.length - 1)} cy={y(last.score)} r="4" fill="var(--color-github)" />
          </svg>
          <p className="flex justify-between font-mono text-[11px] text-ink-soft">
            <span>{formatDate(points[0].day)} · {Math.round(points[0].score)}</span>
            <span>{formatDate(last.day)} · {Math.round(last.score)}</span>
          </p>
        </>
      )}
    </Card>
  );
}
