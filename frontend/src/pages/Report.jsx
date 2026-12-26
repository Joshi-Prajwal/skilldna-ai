import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useResource } from "../lib/useResource";
import AppHeader from "../layout/AppHeader";
import ReportPanel from "../components/ReportPanel";
import ScoreExplainer from "../components/dashboard/ScoreExplainer";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import PageHeader from "../ui/PageHeader";

export default function Report() {
  const { user } = useAuth();
  const [explaining, setExplaining] = useState(false);
  const report = useResource(() => api.getReport(user.id), user?.id);
  // The confidences behind each strand. The page is usable without them.
  const working = useResource(() => api.reportExplain(user.id), user?.id);
  const data = report.data;
  const has = (data?.all_scores || []).length > 0;

  return (
    <div className="min-h-screen bg-paper font-body text-ink">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-8 px-6 py-10 md:px-10">
        <PageHeader eyebrow="Report" title="Your SkillDNA report"
                    description={has ? `${data.overall_score} out of 100 · ${data.tier} · ${data.all_scores.length} skills` : "What your documents show, skill by skill."}>
          <div className="flex flex-wrap gap-3">
            {has && <Button variant="primary" onClick={() => setExplaining(true)}>How was this score calculated?</Button>}
            <Button as={Link} variant="ghost" to="/app">Back to dashboard</Button>
          </div>
        </PageHeader>

        {report.error && !data ? (
          <EmptyState tone="error" title="Could not load your SkillDNA report" body={report.error}
                      action={<Button variant="ghost" size="sm" onClick={report.reload}>Try again</Button>} />
        ) : (
          <ReportPanel report={data} loading={report.loading && !data} working={working.data} />
        )}
      </main>
      <ScoreExplainer userId={user?.id} open={explaining} onClose={() => setExplaining(false)} />
    </div>
  );
}
