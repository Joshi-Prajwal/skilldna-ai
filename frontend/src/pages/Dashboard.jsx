import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import AppHeader from "../layout/AppHeader";
import { useAuth } from "../context/useAuth";
import UploadCard from "../components/UploadCard";
import IdentityPanel from "../components/IdentityPanel";
import FeatureCard from "../components/FeatureCard";
import AmbientBackground from "../components/AmbientBackground";
import ScoreHero from "../components/dashboard/ScoreHero";
import CoverageTile from "../components/dashboard/CoverageTile";
import ScoreSparkline from "../components/dashboard/ScoreSparkline";
import StrengthsGaps from "../components/dashboard/StrengthsGaps";
import RoleMatches from "../components/dashboard/RoleMatches";
import ScoreExplainer from "../components/dashboard/ScoreExplainer";
import { useResource } from "../lib/useResource";
import { formatDate, formatLongDate } from "../lib/dates";

export default function Dashboard() {
  const { user } = useAuth();
  const [explaining, setExplaining] = useState(false);

  const report = useResource(() => api.getReport(user.id), user?.id);
  // The motto and the identity check come with the profile.
  const profile = useResource(() => api.profileGet(), user?.id);
  const roles = useResource(() => api.profileRecommendations(), user?.id);
  const plan = useResource(() => api.planHistory(), user?.id);
  const daily = useResource(() => api.dailyHistory(), user?.id);
  const mock = useResource(() => api.mockSessions(), user?.id);

  // A new upload changes the score, the identity check and the role fit.
  const refresh = () => { report.reload(); profile.reload(); roles.reload(); };

  const data = report.data;
  const hasEvidence = (data?.all_scores || []).length > 0;
  const firstName = user?.name?.split(" ")[0];
  const motto = profile.data?.motto;

  const planRows = plan.data || [];
  const planItems = planRows.map((row) => ({
    key: `${row.day}-${row.role}`,
    when: formatDate(row.day),
    label: row.role,
    value: `${Math.round(row.progress_percent)}%`,
    tone: "text-github-text",
  }));
  const dailyItems = (daily.data?.days || []).map((d) => ({
    key: `${d.day}-${d.skill}`,
    when: formatDate(d.day),
    label: d.skill,
    value: d.correct ? `+${d.points}` : "missed",
    tone: d.correct ? "text-github-text" : "text-gap-text",
  }));
  const sessions = mock.data || [];
  const mockItems = sessions.map((m) => ({
    key: String(m.id),
    when: formatDate(m.started_at),
    label: `${m.kind === "test" ? "Test" : "Interview"} · ${m.role}`,
    value: m.score != null ? `${Math.round(m.score)}/100` : m.status,
    tone: m.violation_count ? "text-gap-text" : "text-ink",
  }));

  return (
    <div className="relative min-h-screen overflow-hidden bg-paper font-body text-ink">
      <AmbientBackground className="z-0 opacity-70" />
      <AppHeader />

      <main className="relative z-10 mx-auto max-w-6xl space-y-10 px-6 py-10 md:px-10">
        <div className="reveal">
          <p className="mb-1.5 font-mono text-xs uppercase tracking-[0.2em] text-github-text">{formatLongDate()}</p>
          <h1 className="font-display text-2xl font-medium tracking-tight md:text-3xl">
            Welcome back{firstName ? `, ${firstName}` : ""}.
          </h1>
          {motto && (
            <div className="mt-5 rounded-card border border-github/40 bg-github-soft px-6 py-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-github-text">Be honest with yourself</p>
              <p className="mt-1 font-display text-lg">{motto}</p>
            </div>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <ScoreHero report={data} loading={report.loading} error={report.error} onRetry={report.reload}
                     onExplain={() => setExplaining(true)} />
          <div className="flex flex-col gap-5 [&>*:last-child]:flex-1">
            <CoverageTile report={data} loading={report.loading} />
            <ScoreSparkline rows={plan.data} loading={plan.loading} error={plan.error} onRetry={plan.reload} />
          </div>
        </div>

        <StrengthsGaps report={data} loading={report.loading} />

        <RoleMatches roles={roles.data} hasEvidence={hasEvidence} loading={roles.loading || report.loading}
                     error={roles.error} onRetry={roles.reload} />

        <section id="add-evidence" aria-label="Add evidence" className="scroll-mt-24 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-medium">Add evidence</h2>
            <Link to="/app/onboarding" className="text-sm text-github-text underline underline-offset-4">Guided set-up</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <UploadCard
              source="resume"
              points={data?.source_scores?.resume || 0}
              title="Resume"
              description="PDF only. We extract every skill mentioned."
              accept="application/pdf"
              buttonLabel="Upload resume"
              onSubmit={async (file) => {
                const r = await api.uploadResume(user.id, file);
                refresh();
                return r;
              }}
            />
            <UploadCard
              source="github"
              points={data?.source_scores?.github || 0}
              title="GitHub"
              description="Your public repos, analyzed by language usage."
              mode="text"
              textPlaceholder="username or URL"
              buttonLabel="Analyze"
              onSubmit={async (username) => {
                const r = await api.analyzeGithub(user.id, username);
                refresh();
                return r;
              }}
            />
            <UploadCard
              source="linkedin"
              points={data?.source_scores?.linkedin || 0}
              title="LinkedIn skills"
              description="Upload your LinkedIn profile PDF, or a screenshot showing both your name and Skills section. Skills-only screenshots can't be verified."
              accept="image/png,image/jpeg,image/webp,application/pdf"
              buttonLabel="Upload screenshot or PDF"
              onSubmit={async (file) => {
                const r = await api.uploadLinkedin(user.id, file);
                refresh();
                return r;
              }}
            />
            <UploadCard
              source="certificate"
              points={data?.source_scores?.certificate || 0}
              title="Certificates"
              description="Course completions, certifications — images or PDFs. Select several at once."
              accept="image/png,image/jpeg,image/webp,application/pdf"
              buttonLabel="Upload certificates"
              mode="multiFile"
              onSubmit={async (files) => {
                const r = await api.uploadCertificates(user.id, files);
                refresh();
                return r;
              }}
            />
          </div>
        </section>

        <IdentityPanel documents={profile.data?.documents} accountName={user?.name} loading={profile.loading && !profile.data}
                       error={profile.error} onRetry={profile.reload} />

        <section aria-label="Practice" className="space-y-3">
          <h2 className="font-display text-lg font-medium">Keep improving</h2>
          <div className="grid gap-5 md:grid-cols-3">
            <FeatureCard
              icon="target"
              title="Improve plan"
              description="A week-by-week roadmap for the skills your target role needs, with tasks you can tick off."
              stat={planRows[0] ? `${Math.round(planRows[0].progress_percent)}%` : null}
              statLabel="Tasks done in your latest plan"
              items={planItems}
              emptyText="Open the plan to create your first snapshot."
              to="/app/plan"
              cta="Open improve plan"
              loading={plan.loading && !plan.data}
              error={plan.error}
              onRetry={plan.reload}
            />
            <FeatureCard
              icon="spark"
              title="Daily challenge"
              description="One question a day. Most days target your gaps, and every third day explores something new."
              stat={daily.data ? `${daily.data.streak} day${daily.data.streak === 1 ? "" : "s"}` : null}
              statLabel={daily.data ? `${daily.data.total_points} points in total` : "Current streak"}
              items={dailyItems}
              emptyText="Answer today's question to start your history."
              to="/app/daily"
              cta="Open daily challenge"
              loading={daily.loading && !daily.data}
              error={daily.error}
              onRetry={daily.reload}
            />
            <FeatureCard
              icon="shield"
              title="Practice"
              description="A timed, proctored mock test or AI interview for your target role, scored with feedback."
              stat={sessions.length ? `${sessions.length}` : null}
              statLabel="Sessions taken"
              items={mockItems}
              emptyText="No sessions yet. Start a mock test to see your history here."
              to="/app/mock"
              cta="Open practice"
              loading={mock.loading && !mock.data}
              error={mock.error}
              onRetry={mock.reload}
            />
          </div>
        </section>
      </main>
      <ScoreExplainer userId={user?.id} open={explaining} onClose={() => setExplaining(false)} />
    </div>
  );
}
