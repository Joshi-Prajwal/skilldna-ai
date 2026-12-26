import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import Helix from "./Helix";
import { AXIS_LABEL_TICK, AXIS_TICK, CHART, TOOLTIP_STYLE, skillLabel } from "../lib/chartTheme";
import Card from "../ui/Card";
import ScoreGauge from "../ui/ScoreGauge";

const EMPTY_SOURCES = { resume: 0, github: 0, linkedin: 0, certificate: 0 };

// Colour says one thing only: coral marks a gap.
function ScoreBadge({ score }) {
  return <span className={`font-mono font-semibold ${score < 60 ? "text-gap-text" : "text-ink"}`}>{score.toFixed(0)}</span>;
}

/* ── main component ───────────────────────────────────────────────── */
export default function ReportPanel({ report, loading }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-line p-10 text-center text-ink-soft font-mono text-sm">
        Sequencing your evidence…
      </div>
    );
  }

  if (!report || report.all_scores.length === 0) {
    return (
      <Card>
        <ScoreGauge score={null} sources={EMPTY_SOURCES} />
        <p className="mt-4 text-center text-sm text-ink-soft">Add a source to start building your score.</p>
      </Card>
    );
  }

  const srcScores = report.source_scores || EMPTY_SOURCES;
  const chartData = [...report.all_scores]
    .sort((a, b) => b.score - a.score)
    .map((s) => ({ name: skillLabel(s), score: s.score }));

  return (
    <div className="space-y-8">
      {/* ── overall score ── */}
      <Card className="reveal grid items-center gap-6 md:grid-cols-[1fr_auto]">
        <ScoreGauge score={report.overall_score} tier={report.tier} sources={srcScores} />
        <dl className="flex justify-center gap-8 md:flex-col md:gap-4">
          {[["skills detected", report.all_scores.length], ["strengths", report.strengths.length], ["gaps", report.gaps.length]].map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="font-mono text-xs text-ink-soft">{label}</dt>
              <dd className="font-display text-2xl">{n}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* ── skill chart + helix ── */}
      <div className="grid lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3 rounded-2xl border border-line p-6">
          <p className="font-display font-medium mb-4">Skill scores by evidence strength</p>
          <ResponsiveContainer width="100%" height={Math.max(220, chartData.length * 34)}>
            <BarChart accessibilityLayer={false} data={chartData} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" domain={[0, 100]} tick={AXIS_TICK} stroke={CHART.line} />
              <YAxis
                dataKey="name"
                type="category"
                width={110}
                tick={AXIS_LABEL_TICK}
                stroke={CHART.line}
              />
              <Tooltip
                formatter={(v) => [`${v.toFixed(1)} / 100`, "Score"]}
                contentStyle={TOOLTIP_STYLE}
              />
              <Bar dataKey="score" fill={CHART.inkSoft} radius={[0, 6, 6, 0]} maxBarSize={18}>
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-line p-6 flex flex-col items-center justify-center">
          <p className="font-display font-medium mb-2 self-start">Evidence strand</p>
          <Helix variant="report" skills={report.all_scores.slice(0, 10)} height={280} width={200} />
          <p className="font-mono text-[11px] text-ink-soft mt-2">
            <span className="text-github-text">teal rung</span> = confirmed by 2+ sources
          </p>
        </div>
      </div>

      {/* ── strengths + gaps ── */}
      <div className="grid md:grid-cols-2 gap-8">
        <div className="rounded-2xl border border-line p-6">
          <p className="font-display font-medium mb-4">Strengths</p>
          <ul className="space-y-2.5">
            {report.strengths.map((s) => (
              <li key={s.skill_name} className="flex items-center justify-between text-sm">
                <span>{skillLabel(s)}</span>
                <ScoreBadge score={s.score} />
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-line p-6">
          <p className="font-display font-medium mb-4">Gaps to shore up</p>
          {report.gaps.length === 0 ? (
            <p className="text-ink-soft text-sm">No low-confidence skills — nice work.</p>
          ) : (
            <ul className="space-y-2.5">
              {report.gaps.map((s) => (
                <li key={s.skill_name} className="flex items-center justify-between text-sm">
                  <span>{skillLabel(s)}</span>
                  <ScoreBadge score={s.score} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── roadmap ── */}
      <div className="rounded-2xl bg-ink text-paper p-6">
        <p className="font-display font-medium mb-4">Your roadmap</p>
        <ul className="space-y-3">
            {report.recommendations.map((r, i) => (
              <li
                key={r}
                style={{ "--reveal-delay": `${i * 80}ms` }}
                className="fade-in text-sm text-paper/80 leading-relaxed pl-4 border-l-2 border-github"
              >
                {r}
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
