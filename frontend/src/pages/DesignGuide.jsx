import { useState } from "react";
import Accordion from "../ui/Accordion";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import DataTable from "../ui/DataTable";
import { Drawer, Modal } from "../ui/Dialog";
import EmptyState from "../ui/EmptyState";
import { Checkbox, PasswordField, SelectField, TextArea, TextField } from "../ui/Field";
import Icon from "../ui/Icon";
import ProgressRing from "../ui/ProgressRing";
import ScoreGauge from "../ui/ScoreGauge";
import Skeleton, { SkeletonLines } from "../ui/Skeleton";
import SourceCard from "../ui/SourceCard";
import SourceChip from "../ui/SourceChip";
import Stepper from "../ui/Stepper";
import Tabs, { TabPanel } from "../ui/Tabs";
import ThemeToggle from "../ui/ThemeToggle";
import Tooltip from "../ui/Tooltip";
import { useToast } from "../ui/useToast";
import { SOURCES, SOURCE_ORDER } from "../lib/sources";
import { SOURCE_SERIES, SOURCE_SERIES_OUTLINE } from "../lib/chartTheme";

/*
 * The living style guide: every primitive in every state, in whichever theme is selected.
 * Not linked from anywhere; open /#/design. It is also what the visual and accessibility
 * checks are run against, so a component added to ui/ should be added here too.
 * All data on this page is made up.
 */

const SECTIONS = [
  ["colour", "Colour"], ["type", "Type"], ["button", "Button"], ["card", "Card"], ["source", "SourceCard and SourceChip"],
  ["badge", "Badge"], ["tabs", "Tabs"], ["accordion", "Accordion"], ["stepper", "Stepper"], ["dialog", "Modal and Drawer"],
  ["table", "DataTable"], ["input", "Input"], ["toast", "Toast"], ["skeleton", "Skeleton"], ["empty", "EmptyState"],
  ["ring", "ProgressRing"], ["gauge", "ScoreGauge"], ["tooltip", "Tooltip"], ["chart", "Chart theme"],
];

function Section({ id, title, note, children }) {
  return (
    <section id={`dg-${id}`} aria-labelledby={`dg-${id}-title`} className="scroll-mt-20 space-y-5 border-t border-line pt-10">
      <div>
        <h2 id={`dg-${id}-title`} className="font-display text-2xl font-medium">{title}</h2>
        {note && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div>
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-ink-soft">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const SWATCHES = [
  ["paper", "bg-paper"], ["paper-dim", "bg-paper-dim"], ["surface", "bg-surface"], ["line", "bg-line"],
  ["ink-soft", "bg-ink-soft"], ["ink", "bg-ink"], ["navy", "bg-navy"], ["action", "bg-action"],
  ["action-edge", "bg-action-edge"], ["focus", "bg-focus"],
];

const PEOPLE = [
  { id: 1, name: "Asha Example", email: "asha@example.com", role: "admin", status: "active", documents: 4 },
  { id: 2, name: "Ben Sample", email: "ben@example.com", role: "user", status: "active", documents: 2 },
  { id: 3, name: "Chen Placeholder", email: "chen@example.com", role: "user", status: "disabled", documents: 0 },
];

export default function DesignGuide() {
  const toast = useToast();
  const [audience, setAudience] = useState("students");
  const [section, setSection] = useState("overview");
  const [step, setStep] = useState(1);
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sort, setSort] = useState({ key: "name", order: "asc" });
  const [tableState, setTableState] = useState("rows");

  const people = [...PEOPLE].sort((a, b) => {
    const result = String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true });
    return sort.order === "asc" ? result : -result;
  });
  const columns = [
    { key: "name", header: "User", sortable: true, primary: true,
      render: (row) => (<><p className="font-medium text-ink">{row.name}</p><p className="font-mono text-xs text-ink-soft">{row.email}</p></>) },
    { key: "role", header: "Role", sortable: true, render: (row) => <Badge tone={row.role === "admin" ? "resume" : "neutral"}>{row.role}</Badge> },
    { key: "status", header: "Status", render: (row) => <Badge tone={row.status === "active" ? "github" : "gap"}>{row.status}</Badge> },
    { key: "documents", header: "Documents", sortable: true, align: "right" },
  ];

  return (
    <div className="min-h-screen bg-paper font-body text-ink">
      <a href="#dg-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[600] focus:rounded-pill focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <header className="sticky top-0 z-[100] border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3 md:px-10">
          <p className="font-display text-lg font-semibold tracking-tight">SkillDNA <span className="text-github-text">design</span></p>
          <ThemeToggle />
        </div>
      </header>

      <main id="dg-main" className="mx-auto max-w-6xl space-y-10 px-6 pb-28 pt-10 md:px-10">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-github-text">Living style guide</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Every component, <span className="font-accent text-resume-text">every</span> state
          </h1>
          <p className="mt-3 max-w-2xl text-ink-soft">
            The building blocks from <code className="font-mono text-sm">src/ui/</code>. Switch the theme in the corner to see the other one. Everything shown here is sample data.
          </p>
          <nav aria-label="Sections" className="mt-5 flex flex-wrap gap-2">
            {SECTIONS.map(([id, title]) => (
              <a key={id} href={`#dg-${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`dg-${id}`)?.scrollIntoView(); }}
                 className="rounded-pill border border-line px-3 py-1 text-xs text-ink-soft hover:border-ink-soft hover:text-ink">
                {title}
              </a>
            ))}
          </nav>
        </div>

        <Section id="colour" title="Colour" note="One colour per evidence source, everywhere. Violet is the resume, where claims come from. Teal is GitHub, where proof comes from. Coral is only ever a gap or an error.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[...SOURCE_ORDER, "gap"].map((key) => {
              const meta = SOURCES[key];
              return (
                <div key={key} className={`rounded-card border p-4 ${meta.soft} ${meta.border}`}>
                  <span aria-hidden="true" className={`block h-10 rounded-control ${meta.fill}`} style={{ outline: `1px solid ${meta.outline}` }} />
                  <p className="mt-3 font-display font-medium text-ink">{meta.label}</p>
                  <p className={`text-sm ${meta.text}`}>Text in this colour</p>
                  <p className="text-sm text-ink-soft">Secondary text on the pastel card</p>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SWATCHES.map(([name, cls]) => (
              <div key={name}>
                <span aria-hidden="true" className={`block h-12 rounded-control border border-line ${cls}`} />
                <p className="mt-1 font-mono text-xs text-ink-soft">{name}</p>
              </div>
            ))}
          </div>
          <div className="rounded-block bg-navy p-8 text-on-navy">
            <p className="font-mono text-[11px] uppercase tracking-widest text-on-navy/80">Navy band</p>
            <p className="mt-2 font-display text-2xl font-medium">One source is a claim. Two is evidence.</p>
            <div className="mt-4"><Button variant="primary">Primary on navy</Button></div>
          </div>
        </Section>

        <Section id="type" title="Type" note="Space Grotesk for display, Inter for reading, IBM Plex Mono for labels and data, and one serif italic word per headline.">
          <div className="space-y-4">
            <p className="font-display text-5xl font-semibold leading-none tracking-tight md:text-7xl">Your skills, <span className="font-accent text-github-text">verified</span></p>
            <p className="font-display text-3xl font-semibold md:text-5xl">Section headline</p>
            <p className="font-display text-2xl font-medium md:text-4xl">Page title</p>
            <p className="font-display text-[22px] font-medium">Card title</p>
            <p className="max-w-2xl text-lg leading-relaxed">Lead paragraph. Upload what you have and we check each skill against a second source.</p>
            <p className="max-w-2xl leading-relaxed">Body text. A skill backed by one source is a claim. A skill backed by two is evidence.</p>
            <p className="text-sm text-ink-soft">Secondary text for hints and descriptions.</p>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">Eyebrow label</p>
            <p className="font-mono text-[13px] tabular-nums">14 Nov 2026, 20:39 · 49.2 / 100</p>
          </div>
        </Section>

        <Section id="button" title="Button" note="The primary button has a darker bottom edge and presses down when clicked. Hover, focus and press are live: try them.">
          <Row label="Variants">
            <Button variant="primary">Primary</Button>
            <Button variant="ink">Ink</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
          </Row>
          <Row label="Sizes">
            <Button variant="primary" size="sm">Small</Button>
            <Button variant="primary" size="md">Medium</Button>
            <Button variant="primary" size="lg">Large</Button>
          </Row>
          <Row label="Disabled">
            <Button variant="primary" disabled>Primary</Button>
            <Button variant="ink" disabled>Ink</Button>
            <Button variant="ghost" disabled>Ghost</Button>
            <Button variant="danger" disabled>Danger</Button>
          </Row>
          <Row label="Loading">
            <Button variant="primary" loading>Saving</Button>
            <Button variant="ink" loading>Saving</Button>
            <Button variant="ghost" loading>Saving</Button>
          </Row>
          <Row label="With an icon, and as a link">
            <Button variant="primary">Continue <Icon name="arrow" className="h-4 w-4" /></Button>
            <Button variant="ghost" as="a" href="#dg-button">A link that looks like a button</Button>
          </Row>
        </Section>

        <Section id="card" title="Card" note="A surface. Tinted cards use a source colour; an interactive card lifts on hover.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card><p className="font-display font-medium">Default</p><p className="mt-1 text-sm text-ink-soft">The standard surface.</p></Card>
            <Card interactive as="a" href="#dg-card" className="block"><p className="font-display font-medium">Interactive</p><p className="mt-1 text-sm text-ink-soft">Lifts on hover; shows the focus ring.</p></Card>
            {["resume", "github", "linkedin", "certificate", "gap"].map((tone) => (
              <Card key={tone} tone={tone}><p className="font-display font-medium">{SOURCES[tone].label}</p><p className="mt-1 text-sm text-ink-soft">Tone: {tone}</p></Card>
            ))}
            <Card aria-busy="true"><SkeletonLines lines={3} /></Card>
            <Card tone="gap"><p className="font-display font-medium text-gap-text">Could not load</p><p className="mt-1 text-sm text-ink-soft">An error state keeps the message inside the card.</p></Card>
          </div>
        </Section>

        <Section id="source" title="SourceCard and SourceChip" note="The signature card: one per source, with a round button to add it. A chip names a source beside a skill, with a filled dot when that source backs it.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SourceCard source="resume" state="counted" points={18} detail="7 skills read" onAdd={() => {}} />
            <SourceCard source="github" state="empty" description="Your public repositories, read by language." onAdd={() => {}} />
            <SourceCard source="linkedin" state="loading" />
            <SourceCard source="certificate" state="not_counted" detail="The name on it is not yours." onAdd={() => {}} />
            <SourceCard source="resume" state="error" detail="This PDF is password-protected." onAdd={() => {}} />
            <SourceCard source="github" state="replaced" detail="A newer analysis replaced this one." onAdd={() => {}} />
            <SourceCard source="linkedin" state="empty" onAdd={() => {}} disabled />
            <SourceCard source="certificate" state="counted" points={11.8} detail="2 counted, 1 not" onAdd={() => {}} />
          </div>
          <Row label="Chips: which sources back a skill">
            <span className="font-display font-medium">Python</span>
            <SourceChip source="resume" />
            <SourceChip source="github" active={false} />
            <SourceChip source="linkedin" />
            <SourceChip source="certificate" />
          </Row>
        </Section>

        <Section id="badge" title="Badge">
          <Row label="Tones">
            <Badge>neutral</Badge>
            <Badge tone="resume">resume</Badge>
            <Badge tone="github">verified</Badge>
            <Badge tone="linkedin">linkedin</Badge>
            <Badge tone="certificate">certificate</Badge>
            <Badge tone="gap">2 gaps</Badge>
          </Row>
          <Row label="With an icon: streak and achievements, earned and locked">
            <Badge tone="certificate" icon="flame">5 day streak</Badge>
            <Badge tone="github" icon="check">Cross-checked</Badge>
            <Badge locked>Full picture</Badge>
          </Row>
        </Section>

        <Section id="tabs" title="Tabs" note="Left and Right arrows move between tabs. Disabled tabs are skipped.">
          <div>
            <Tabs id="dg-audience" variant="pill" label="Who it is for" value={audience} onChange={setAudience}
                  tabs={[{ id: "students", label: "Students" }, { id: "seekers", label: "Job seekers" }, { id: "cells", label: "Placement cells" }]} />
            <TabPanel tabsId="dg-audience" value={audience} className="mt-3 rounded-card border border-line bg-surface p-5 text-sm text-ink-soft">
              {{ students: "See which of your skills already hold up, before placements start.",
                 seekers: "Know what a recruiter can verify, and what is still only a claim.",
                 cells: "A consistent view of what each student has actually shown." }[audience]}
            </TabPanel>
          </div>
          <div>
            <Tabs id="dg-section" label="Profile sections" value={section} onChange={setSection}
                  tabs={[{ id: "overview", label: "Overview" }, { id: "history", label: "History" }, { id: "settings", label: "Settings" }, { id: "billing", label: "Disabled", disabled: true }]} />
            <TabPanel tabsId="dg-section" value={section} className="pt-4 text-sm text-ink-soft">Panel: {section}</TabPanel>
          </div>
        </Section>

        <Section id="accordion" title="Accordion">
          <Accordion
            single defaultOpen={["score"]}
            items={[
              { id: "score", title: "How is the score worked out?", content: "Each source that mentions a skill adds confidence. Two sources that agree count for much more than one." },
              { id: "docs", title: "What happens to my documents?", content: "They are read for skills and your name. Their text is never shown to anyone else." },
              { id: "cert", title: "Why was my certificate not counted?", content: "The name on it did not match your account name, so it is kept but does not add to your score." },
            ]}
          />
        </Section>

        <Section id="stepper" title="Stepper" note="Finished steps are links back. On a narrow screen only the current step is shown.">
          <Stepper label="Set-up" current={step} onStepClick={setStep}
                   steps={[{ id: "role", label: "Your role" }, { id: "evidence", label: "Add evidence" }, { id: "score", label: "Your first score" }]} />
          <Row label="Move between steps">
            <Button variant="ghost" size="sm" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
            <Button variant="primary" size="sm" disabled={step === 2} onClick={() => setStep((s) => s + 1)}>Continue</Button>
          </Row>
          <Stepper label="Set-up with a problem" current={2}
                   steps={[{ id: "a", label: "Format" }, { id: "b", label: "Role", error: "Choose a role" }, { id: "c", label: "Agree" }]} />
        </Section>

        <Section id="dialog" title="Modal and Drawer" note="Focus moves inside and stays there. Escape, the close button and a click outside all close it, and focus returns to the button that opened it.">
          <Row label="Open one">
            <Button variant="ink" onClick={() => setModal(true)}>Open modal</Button>
            <Button variant="ghost" onClick={() => setDrawer(true)}>Open drawer</Button>
            <Button variant="ghost" onClick={() => setMenu(true)}>Open menu drawer</Button>
          </Row>
          <Modal open={modal} onClose={() => setModal(false)} title="Delete this user?"
                 description="Their data and uploaded files are removed. This cannot be undone."
                 footer={<><Button variant="ghost" onClick={() => setModal(false)}>Cancel</Button><Button variant="danger" onClick={() => setModal(false)}>Delete permanently</Button></>}>
            <p className="text-sm text-ink-soft">Ben Sample · 2 documents</p>
          </Modal>
          <Drawer open={drawer} onClose={() => setDrawer(false)} title="Filters" description="A side panel on a wide screen, a bottom sheet on a phone."
                  footer={<Button variant="primary" onClick={() => setDrawer(false)}>Apply</Button>}>
            <div className="space-y-4">
              <SelectField label="Status" defaultValue=""><option value="">All statuses</option><option>processed</option><option>failed</option></SelectField>
              <Checkbox label="Only show documents with a problem" />
            </div>
          </Drawer>
          <Drawer side="left" open={menu} onClose={() => setMenu(false)} title="Menu">
            <ul className="space-y-1">
              {["Dashboard", "Improve plan", "Daily challenge", "Mock test", "Profile"].map((item) => (
                <li key={item}><a href="#dg-dialog" onClick={() => setMenu(false)} className="block rounded-control px-3 py-2.5 font-display hover:bg-paper-dim">{item}</a></li>
              ))}
            </ul>
          </Drawer>
        </Section>

        <Section id="table" title="DataTable" note="Sortable headers. On a narrow screen each row becomes a card, so nothing scrolls sideways.">
          <Row label="State">
            {["rows", "loading", "empty", "error"].map((state) => (
              <Button key={state} size="sm" variant={tableState === state ? "ink" : "ghost"} aria-pressed={tableState === state} onClick={() => setTableState(state)}>{state}</Button>
            ))}
          </Row>
          <DataTable
            label="Sample users" columns={columns} rows={tableState === "empty" ? [] : people}
            loading={tableState === "loading"} error={tableState === "error" ? "The server did not answer." : undefined} onRetry={() => setTableState("rows")}
            sort={sort} onSort={(key, order) => setSort((s) => ({ key, order: order || (s.key === key && s.order === "asc" ? "desc" : "asc") }))}
            empty={{ title: "No users found", body: "Try a different name or email." }} skeletonRows={3}
          />
        </Section>

        <Section id="input" title="Input" note="A visible label above every field. Errors are written in words beside the field.">
          <div className="grid gap-5 md:grid-cols-2">
            <TextField label="Name" placeholder="Your full name" hint="Use the name on your resume and certificates." />
            <TextField label="Email" defaultValue="asha@example" error="Enter a Gmail address, for example yourname@gmail.com." />
            <TextField label="GitHub username" defaultValue="asha-example" loading />
            <TextField label="Disabled" defaultValue="Cannot be changed" disabled />
            <PasswordField label="Password" defaultValue="sample-password" hint="8 or more characters." />
            <SelectField label="Target role" defaultValue="Backend Engineer"><option>Backend Engineer</option><option>Data Analyst</option></SelectField>
            <TextArea label="Your answer" placeholder="Type a short answer" className="md:col-span-2" />
            <div>
              <Checkbox label="Email me a reminder in the evening" hint="Off unless you turn it on." />
              <Checkbox label="A ticked box" defaultChecked />
              <Checkbox label="A disabled box" disabled />
            </div>
          </div>
        </Section>

        <Section id="toast" title="Toast" note="Success and info go away by themselves. An error stays until dismissed.">
          <Row label="Show one">
            <Button variant="ghost" onClick={() => toast.show("Your resume was counted.", "success")}>Success</Button>
            <Button variant="ghost" onClick={() => toast.show("The helper can use your progress.", "info")}>Info</Button>
            <Button variant="ghost" onClick={() => toast.show("That change did not go through.", "error")}>Error</Button>
          </Row>
        </Section>

        <Section id="skeleton" title="Skeleton" note="The same shape as what replaces it. Still, with reduced motion.">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><SkeletonLines lines={4} /></Card>
            <Skeleton className="h-32" />
            <div className="flex items-center gap-3"><Skeleton className="h-12 w-12 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div></div>
          </div>
        </Section>

        <Section id="empty" title="EmptyState">
          <div className="grid gap-4 md:grid-cols-2">
            <EmptyState title="No sessions yet" body="Take a mock test to see your first result here." action={<Button variant="primary" size="sm">Start a mock test</Button>} />
            <EmptyState tone="error" title="Could not load this list" body="The server did not answer." action={<Button variant="ghost" size="sm">Try again</Button>} />
          </div>
        </Section>

        <Section id="ring" title="ProgressRing">
          <Row label="Values, sizes, loading and error">
            <ProgressRing value={0} label="0 of 3 tasks" />
            <ProgressRing value={33} label="1 of 3 tasks" />
            <ProgressRing value={100} label="3 of 3 tasks" />
            <ProgressRing value={60} size={64} stroke={6} color="var(--color-resume)" label="60% of resume points" />
            <ProgressRing label="Reading your resume" />
            <ProgressRing value={45} error label="Upload failed at 45%" />
          </Row>
        </Section>

        <Section id="gauge" title="ScoreGauge" note="One segment per source, as long as the points it earned. Hover or focus a row to pick out its segment.">
          <div className="grid gap-6 md:grid-cols-3">
            <Card><ScoreGauge score={49.2} tier="Developing" sources={{ resume: 18, github: 0, linkedin: 19.4, certificate: 11.8 }} /></Card>
            <Card><ScoreGauge score={91} tier="Expert-verified" sources={{ resume: 28, github: 27, linkedin: 22, certificate: 14 }} /></Card>
            <Card><ScoreGauge score={null} sources={{}} /></Card>
          </div>
        </Section>

        <Section id="tooltip" title="Tooltip" note="Appears on hover after a moment and on keyboard focus at once.">
          <Row label="Hover or focus">
            <Tooltip content="Two sources agree on this skill."><Button variant="ghost" size="sm">Verified</Button></Tooltip>
            <Tooltip content="Only your resume mentions this skill." side="bottom"><Button variant="ghost" size="sm">Claimed</Button></Tooltip>
          </Row>
        </Section>

        <Section id="chart" title="Chart theme" note="Series take the source colours. Amber gets a darker outline on light backgrounds so it can be seen.">
          <div className="rounded-card border border-line bg-surface p-5">
            <div role="img" aria-label="Sample bars: resume 18, GitHub 12, LinkedIn 19, certificates 12, gap 6" className="flex h-40 items-end gap-4">
              {[["resume", 60], ["github", 40], ["linkedin", 78], ["certificate", 79], ["gap", 25]].map(([key, pct]) => (
                <div key={key} className="flex h-full flex-1 flex-col justify-end">
                  <div className="rounded-t-md" style={{ height: `${pct}%`, background: SOURCE_SERIES[key], outline: `1px solid ${SOURCE_SERIES_OUTLINE[key]}` }} />
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-dashed border-line pt-3">
              {[...SOURCE_ORDER, "gap"].map((key) => <SourceChip key={key} source={key} />)}
            </div>
          </div>
        </Section>
      </main>
    </div>
  );
}
