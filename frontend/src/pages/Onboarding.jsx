import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useResource } from "../lib/useResource";
import { markOnboardingSeen } from "../lib/onboarding";
import { SOURCE_ORDER, sourceMeta } from "../lib/sources";
import UploadCard from "../components/UploadCard";
import Button from "../ui/Button";
import ProgressRing from "../ui/ProgressRing";
import Stepper from "../ui/Stepper";

/*
 * First-time set-up: one step per evidence source. Every step can be skipped, and so can the
 * whole thing. The upload cards are the same ones the dashboard uses.
 */
const STEPS = {
  resume: {
    title: "Start with your resume", why: "It tells us what you claim. Everything else is checked against it.",
    card: { title: "Resume", description: "PDF only. We extract every skill mentioned.", accept: "application/pdf", buttonLabel: "Upload resume" },
    upload: (id, file) => api.uploadResume(id, file),
  },
  github: {
    title: "Add your GitHub", why: "Public repositories show what you have built.",
    card: { title: "GitHub", description: "Your public repos, analyzed by language usage.", mode: "text", textPlaceholder: "username or URL", buttonLabel: "Analyze" },
    upload: (id, username) => api.analyzeGithub(id, username),
  },
  linkedin: {
    title: "Add your LinkedIn skills", why: "A third place your skills can be seen.",
    card: { title: "LinkedIn skills", description: "Your LinkedIn profile PDF, or a screenshot showing both your name and Skills section.", accept: "image/png,image/jpeg,image/webp,application/pdf", buttonLabel: "Upload screenshot or PDF" },
    upload: (id, file) => api.uploadLinkedin(id, file),
  },
  certificate: {
    title: "Add your certificates", why: "Courses you have completed, with your name on them.",
    card: { title: "Certificates", description: "Images or PDFs. Select several at once.", accept: "image/png,image/jpeg,image/webp,application/pdf", buttonLabel: "Upload certificates", mode: "multiFile" },
    upload: (id, files) => api.uploadCertificates(id, files),
  },
};

export default function Onboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const report = useResource(() => api.getReport(user.id), user?.id);

  useEffect(() => { if (user?.id) markOnboardingSeen(user.id); }, [user?.id]);

  const points = report.data?.source_scores || {};
  const added = SOURCE_ORDER.filter((key) => (points[key] || 0) > 0);
  const source = SOURCE_ORDER[step];
  const current = STEPS[source];
  const last = step === SOURCE_ORDER.length - 1;
  const done = added.includes(source);

  const steps = SOURCE_ORDER.map((key, i) => ({
    id: key,
    label: sourceMeta(key).label,
    skipped: i < step && !added.includes(key),
    done: added.includes(key),
  }));

  const submit = async (value) => {
    const result = await current.upload(user.id, value);
    report.reload();
    return result;
  };

  return (
    <div className="min-h-screen bg-paper font-body text-ink">
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 md:px-10">
        <span className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-github" />
          <span>SkillDNA<span className="text-github-text">.AI</span></span>
        </span>
        <Button as={Link} to="/app" variant="ghost" size="sm">Skip for now</Button>
      </header>

      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-github-text">Set up your evidence</p>
            <h1 className="mt-1 font-display text-2xl font-medium tracking-tight md:text-3xl">{current.title}</h1>
            <p className="mt-1 text-sm text-ink-soft">{current.why}</p>
          </div>
          <div className="flex items-center gap-3">
            <ProgressRing value={(added.length / SOURCE_ORDER.length) * 100} size={56} stroke={6}
                          label={`${added.length} of ${SOURCE_ORDER.length} sources added`} />
            <p className="font-mono text-xs text-ink-soft" aria-hidden="true">{added.length} of {SOURCE_ORDER.length}<br />added</p>
          </div>
        </div>

        <Stepper label="Evidence sources" steps={steps} current={step} onStepClick={setStep} />

        {report.error && (
          <p role="alert" className="text-sm text-gap-text">
            Could not check your progress. {report.error}{" "}
            <button type="button" onClick={report.reload} className="underline underline-offset-4">Try again</button>
          </p>
        )}

        <h2 className="sr-only">Upload</h2>
        <UploadCard key={source} source={source} points={points[source] || 0} {...current.card} onSubmit={submit} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>Back</Button>
          <Button variant={done ? "primary" : "ghost"}
                  onClick={() => (last ? navigate("/app") : setStep((s) => s + 1))}>
            {last ? "See my dashboard" : done ? "Continue" : "Skip this step"}
          </Button>
        </div>
      </main>
    </div>
  );
}
