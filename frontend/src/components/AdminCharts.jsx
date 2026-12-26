import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import Panel from "../ui/Panel";
import EmptyState from "../ui/EmptyState";
import { prefersReducedMotion } from "../lib/motion";
import { AXIS_TICK, CHART, TOOLTIP_STYLE } from "../lib/chartTheme";
import { formatDate, formatShortDay } from "../lib/dates";

/*
 * The three admin charts. Loaded lazily by the admin page, so Recharts is only downloaded by
 * admins who open it. Colours come from the theme tokens, so both themes work. Each chart has
 * a one-line text summary for screen readers.
 */
// Neutral on purpose: the teal, violet, blue and amber elsewhere each mean an evidence source.
const SERIES = CHART.inkSoft;
const LINE = CHART.line;
const TICK = AXIS_TICK;
const TOOLTIP = { contentStyle: TOOLTIP_STYLE };

export default function AdminCharts({ stats }) {
  const animate = !prefersReducedMotion();
  const signups = stats.new_users_per_day.map((d) => ({ ...d, label: formatShortDay(d.date) }));
  const signupTotal = signups.reduce((sum, d) => sum + d.count, 0);
  const buckets = stats.score_distribution.map((b) => ({ ...b, range: `${b.min}–${b.max}` }));
  const scored = buckets.reduce((sum, b) => sum + b.count, 0);
  const skills = stats.top_skills;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel eyebrow="Last 30 days" title="Daily sign-ups" className="lg:col-span-2">
        <p className="sr-only">{signupTotal} new users in the last 30 days.</p>
        {signupTotal === 0 ? (
          <EmptyState title="No sign-ups in the last 30 days" />
        ) : (
          <div className="h-60" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart accessibilityLayer={false} data={signups} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={TICK} stroke={LINE} interval={4} />
                <YAxis allowDecimals={false} tick={TICK} stroke={LINE} />
                <Tooltip {...TOOLTIP} labelFormatter={(_, items) => formatDate(items?.[0]?.payload?.date, "")} />
                <Line type="monotone" dataKey="count" name="New users" stroke={SERIES} strokeWidth={2}
                      dot={false} isAnimationActive={animate} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel eyebrow="SkillDNA score" title="Score distribution">
        <p className="sr-only">
          {scored} users have a score. {buckets.map((b) => `${b.label} (${b.range}): ${b.count}`).join(", ")}.
        </p>
        {scored === 0 ? (
          <EmptyState title="No scores yet" body="Scores appear once users upload documents that count." />
        ) : (
          <div className="h-60" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart accessibilityLayer={false} data={buckets} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="range" tick={TICK} stroke={LINE} />
                <YAxis allowDecimals={false} tick={TICK} stroke={LINE} />
                <Tooltip {...TOOLTIP} labelFormatter={(_, items) => items?.[0]?.payload?.label || ""} />
                <Bar dataKey="count" name="Users" fill={SERIES} radius={[4, 4, 0, 0]} isAnimationActive={animate} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel eyebrow="Across the platform" title="Top skills">
        <p className="sr-only">
          {skills.length ? skills.map((s) => `${s.skill}: ${s.users} users`).join(", ") : "No skills yet"}.
        </p>
        {skills.length === 0 ? (
          <EmptyState title="No skills yet" body="Skills appear once documents have been counted." />
        ) : (
          <div style={{ height: Math.max(240, skills.length * 26) }} aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart accessibilityLayer={false} data={skills} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={LINE} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={TICK} stroke={LINE} />
                <YAxis type="category" dataKey="skill" width={130} interval={0} tick={TICK} stroke={LINE} />
                <Tooltip {...TOOLTIP} />
                <Bar dataKey="users" name="Users" fill={SERIES} radius={[0, 4, 4, 0]} isAnimationActive={animate} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </div>
  );
}
