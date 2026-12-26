import { useId, useState } from "react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import Helix from "./Helix";
import StrandBar from "./StrandBar";
import Card from "../ui/Card";
import EmptyState from "../ui/EmptyState";
import Icon from "../ui/Icon";
import Skeleton from "../ui/Skeleton";
import SourceChip from "../ui/SourceChip";
import Tabs, { TabPanel } from "../ui/Tabs";
import { AXIS_LABEL_TICK, AXIS_TICK, CHART, TOOLTIP_STYLE, skillLabel } from "../lib/chartTheme";
import { prefersReducedMotion } from "../lib/motion";
import { backingFor, categoryScores, formula } from "../lib/evidence";
import { SOURCE_ORDER, sourceMeta } from "../lib/sources";

/*
 * The body of the report page: every skill with the sources behind it, the shape of the
 * skills by category, the evidence strand and what to do next.
 */

// Short forms for the radar's axis, so no label is cut off on a phone. The full names are in the text summary.
const SHORT_CATEGORY = { "Programming Language": "Languages", "Cloud/DevOps": "Cloud", "Soft Skill": "Soft skills" };

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "strengths", label: "Strengths", test: (s) => s.score >= 60 },
  { id: "gaps", label: "Gaps", test: (s) => s.score < 60 },
  { id: "single", label: "Claims", test: (s) => (s.sources || []).length < 2 },
];

function SkillRow({ skill, evidence }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const backing = backingFor(skill, evidence);
  const sources = backing.map((b) => sourceMeta(b.source).label).join(", ");
  const name = skillLabel(skill);
  return (
    <li>
      <h3 className="m-0">
        <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}
                className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-2 rounded-control px-4 py-3 text-left transition-colors duration-150 hover:bg-paper-dim md:grid-cols-[11rem_1fr_3rem_auto]">
          <span className="font-display font-medium md:col-start-1 md:row-start-1">{name}</span>
          <span className="col-span-3 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1">
            <StrandBar score={skill.score} backing={backing} label={`${name}: ${Math.round(skill.score)} of 100, backed by ${sources}`} />
          </span>
          <span className={`text-right font-mono font-semibold ${skill.score < 60 ? "text-gap-text" : "text-ink"}`}>{Math.round(skill.score)}</span>
          <Icon name={open ? "minus" : "plus"} className="h-4 w-4 text-ink-soft" />
        </button>
      </h3>
      <div id={panel} hidden={!open} className="reveal space-y-3 px-4 pb-4 text-sm">
        <ul className="flex flex-wrap gap-1.5" aria-label={`Sources for ${name}`}>
          {SOURCE_ORDER.map((key) => <li key={key}><SourceChip source={key} active={backing.some((b) => b.source === key)} /></li>)}
        </ul>
        <p className="text-ink-soft">
          {backing.length > 1
            ? `${backing.length} sources agree on this skill.`
            : `Only your ${sources.toLowerCase()} shows this. It is a claim until a second source confirms it.`}
        </p>
        {evidence?.length > 0 && <p className="break-words font-mono text-xs text-ink-soft">({formula(evidence)}) × 100 = {skill.score}</p>}
      </div>
    </li>
  );
}

function CategoryShape({ scores }) {
  const data = categoryScores(scores);
  return (
    <Card aria-label="Skills by category" className="space-y-3">
      <h2 className="font-display text-lg font-medium">Shape by category</h2>
      <p className="sr-only">{data.map((d) => `${d.category}: average ${d.score} across ${d.count}`).join(". ")}.</p>
      {data.length >= 3 ? (
        <div className="h-64" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart accessibilityLayer={false} data={data} outerRadius="58%">
              <PolarGrid stroke={CHART.line} />
              <PolarAngleAxis dataKey="category" tick={AXIS_LABEL_TICK} tickFormatter={(c) => SHORT_CATEGORY[c] || c} />
              <PolarRadiusAxis domain={[0, 100]} tick={AXIS_TICK} axisLine={false} angle={60} tickCount={3} />
              <Radar name="Average score" dataKey="score" stroke={CHART.ink} fill={CHART.inkSoft} fillOpacity={0.25}
                     isAnimationActive={!prefersReducedMotion()} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-soft">A radar needs three categories. So far you have {data.length}.</p>
          <ul className="space-y-2 text-sm">
            {data.map((d) => (
              <li key={d.category} className="flex justify-between gap-3"><span>{d.category}</span><span className="font-mono">{d.score}</span></li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function ReportPanel({ report, loading, working }) {
  const [filter, setFilter] = useState("all");

  if (loading) {
    return (
      <div aria-label="Loading your report" role="status" className="space-y-5">
        <Skeleton className="h-12 w-80 max-w-full" />
        <Skeleton className="h-72" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!report || report.all_scores.length === 0) {
    return <EmptyState title="Nothing to report yet" body="Add a resume, GitHub profile, LinkedIn export or certificate on your dashboard." />;
  }

  const evidence = new Map((working?.skills || []).map((s) => [s.skill_name, s.evidence]));
  const scores = [...report.all_scores].sort((a, b) => b.score - a.score);
  const active = FILTERS.find((f) => f.id === filter) || FILTERS[0];
  const shown = scores.filter(active.test);

  return (
    <div className="space-y-8">
      <section aria-label="Every skill" className="space-y-3">
        <h2 className="font-display text-xl font-medium">Every skill and what backs it</h2>
        <p className="text-sm text-ink-soft">
          Two strands per skill. The first is its strongest source; the second fills in when another source agrees.
        </p>
        <Tabs id="skill-filter" variant="pill" label="Show" value={filter} onChange={setFilter}
              tabs={FILTERS.map((f) => ({ id: f.id, label: `${f.label} (${scores.filter(f.test).length})` }))} />
        <TabPanel tabsId="skill-filter" value={filter}>
          {shown.length === 0 ? (
            <EmptyState title="No skills here" body="Choose another filter." />
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line bg-surface p-1">
              {shown.map((s) => <SkillRow key={s.skill_name} skill={s} evidence={evidence.get(s.skill_name)} />)}
            </ul>
          )}
        </TabPanel>
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-3"><CategoryShape scores={scores} /></div>
        <Card aria-label="Evidence strand" className="flex min-w-0 flex-col items-center justify-center lg:col-span-2">
          <h2 className="mb-2 self-start font-display text-lg font-medium">Evidence strand</h2>
          <Helix variant="report" skills={report.all_scores.slice(0, 10)} height={240} width={200} />
          <p className="mt-2 font-mono text-[11px] text-ink-soft">
            <span className="text-github-text">teal rung</span> = confirmed by 2+ sources
          </p>
        </Card>
      </div>

      <section aria-label="What to do next" className="rounded-card bg-ink p-6 text-paper">
        <h2 className="mb-4 font-display text-lg font-medium">Your roadmap</h2>
        <ul className="space-y-3">
          {report.recommendations.map((r) => (
            <li key={r} className="border-l-2 border-github pl-4 text-sm leading-relaxed">{r}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
