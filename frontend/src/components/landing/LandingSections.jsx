import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useGsap } from "../../lib/motion";
import Accordion from "../../ui/Accordion";
import Button from "../../ui/Button";
import Icon from "../../ui/Icon";
import Tabs, { TabPanel } from "../../ui/Tabs";
import HelixDemo from "./HelixDemo";
import SourcesSection from "./SourcesSection";
import shotLight from "../../assets/landing/dashboard-light.webp";
import shotDark from "../../assets/landing/dashboard-dark.webp";

/* Everything below the hero. Loaded as its own chunk. */

const STEPS = [
  ["Add your evidence", "A resume, a GitHub username, your LinkedIn skills, certificates. Start with any one."],
  ["We check the name", "A document with someone else's name is kept, marked, and left out of your score."],
  ["We read the skills", "Each mention gets a confidence from 0 to 1, depending on where and how it appears."],
  ["Sources are combined", "A second source removes much of the doubt. That is what turns a claim into evidence."],
];

const COMPARE = [
  ["Sources behind the skill", "One, for example your resume", "Two or more that agree"],
  ["Example score for Python", "50 from a resume", "85 from a resume and GitHub"],
  ["Confidence", "Rests on one reading of one document", "Each extra source removes more of the doubt"],
  ["In your roadmap", "Under 60, it is listed as weak for your target role", "At 60 or more, it leaves your gap list"],
];

const AUDIENCES = [
  { id: "students", label: "Students", items: [
    ["See what still needs proof", "Every skill shows which sources back it, and which are only claims."],
    ["Follow a weekly plan", "A roadmap for your target role, with tasks you tick off."],
    ["Keep a daily habit", "One question a day, mostly on your weaker skills."],
  ] },
  { id: "seekers", label: "Job seekers", items: [
    ["Check your fit for a role", "See which of a role's skills you show, and which are missing."],
    ["Practise under exam rules", "A timed mock test and a practice interview, both scored with feedback."],
    ["Take your results with you", "Download your scores and history as a file."],
  ] },
  { id: "placement", label: "Placement cells", items: [
    ["Scores you can explain", "Each number comes with its working, so a student can see why."],
    ["Name-checked documents", "A certificate carrying another name does not count."],
    ["An overview for administrators", "Accounts, upload results and the spread of scores. There are no batches or bulk invites yet."],
  ] },
];

const KEPT = [
  ["document", "What is stored", "Your name, Gmail address and a scrambled form of your password; the files you upload and the text read from them; your scores, practice results and an activity log with your network address."],
  ["shield", "Who can see it", "You. Administrators of this site see accounts, file names, upload results and the activity log. Their screens never show what is inside a document, though whoever runs the server can reach the stored files."],
  ["close", "Deleting your data", "Ask an administrator. Deleting an account removes its records and uploaded files. There is no self-service delete yet; you can download your results from your profile."],
  ["link", "What leaves the site", "Your GitHub username is sent to GitHub. If the people running this site turn on the AI option, interview answers and helper-chat questions are sent to Anthropic, with your progress summary only if you allow it."],
];

const FAQ = [
  ["score", "How is the score worked out?", "Each skill combines the confidence of every source that mentions it: 1 minus the chance that all of them are wrong. Each source then earns up to its share of 100 points: resume 30, GitHub 30, LinkedIn 25, certificates 15. Your report shows the working with your own numbers."],
  ["four", "Do I need all four sources?", "No. Start with one. Skills from a single source are shown as claims, and the points a missing source would earn stay empty."],
  ["counted", "Why was my document not counted?", "Usually the name on it did not match your account, no name could be read, or the file had already been counted. The upload tells you which."],
  ["documents", "What happens to my documents?", "They are stored on the server with the text read from them. Administrator screens show their names and results, not their contents."],
  ["delete", "Can I delete my data?", "An administrator can delete your account, which removes your records and files. You cannot yet do it yourself."],
  ["free", "Is it free?", "Yes. There are no paid plans."],
  ["gmail", "Why do I need a Gmail address?", "Sign-up accepts Gmail addresses only, so one mailbox means one account. Use your real name: documents are checked against it."],
  ["camera", "Does the mock test record me?", "No. The camera and microphone must be on, but no video or audio is saved or sent. The test records events, such as leaving the window or talking being heard."],
];

function Section({ id, className = "", title, lead, eyebrow, children }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={`scroll-mt-16 px-5 py-16 md:px-10 md:py-24 ${className}`}>
      <div className="mx-auto max-w-6xl">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-github-text">{eyebrow}</p>
        <h2 id={`${id}-title`} className="mt-3 max-w-2xl text-balance font-display text-3xl font-medium tracking-tight md:text-4xl">{title}</h2>
        {lead && <p className="mt-4 max-w-2xl text-ink-soft">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

export default function LandingSections() {
  const root = useRef(null);
  const [audience, setAudience] = useState("students");

  // The numbers are already right in the markup. With motion on they count up to it.
  useGsap(root, ({ reduce, gsap }) => {
    if (reduce) return;
    gsap.utils.toArray("[data-count]", root.current).forEach((el) => {
      const target = Number(el.dataset.count);
      const value = { v: 0 };
      gsap.fromTo(value, { v: 0 }, {
        v: target, duration: 1.2, ease: "power2.out", immediateRender: false,
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
        onUpdate: () => { el.textContent = Math.round(value.v); },
      });
    });
  });

  return (
    <div ref={root}>
      <Section id="sources" eyebrow="The evidence" title="Skills hide in four places."
               lead="Each one says something different. Open a card to see what is read and what is not.">
        <SourcesSection />
      </Section>

      <Section id="how-it-works" className="band-dark" eyebrow="How it works" title="One source is a claim. Two is evidence.">
        <div className="mt-10 grid items-start gap-10 lg:grid-cols-2">
          <ol className="space-y-6">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line font-mono text-sm text-github-text">{i + 1}</span>
                <div>
                  <h3 className="font-display text-lg font-medium">{title}</h3>
                  <p className="mt-1 text-ink-soft">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <HelixDemo />
        </div>
      </Section>

      <Section id="product" eyebrow="Product" title="See where every skill stands."
               lead="Your score, what earns it, and what to do next, on one screen.">
        <figure className="mt-10 rounded-block bg-gradient-to-br from-github to-resume p-3 sm:p-8 lg:p-12">
          <div className="overflow-hidden rounded-control border border-line bg-surface shadow-3">
            {[["shot-light", shotLight], ["shot-dark", shotDark]].map(([theme, src]) => (
              <img key={theme} src={src} width="1180" height="826" loading="lazy" decoding="async" className={`${theme} h-auto w-full`}
                   alt="The SkillDNA dashboard of a demo account: an overall score of 49.2 split by source, three of four sources added, and the score history." />
            ))}
          </div>
          <figcaption className="mt-3 text-center font-mono text-xs text-on-action">Sample data: a made-up demo account.</figcaption>
        </figure>
      </Section>

      <Section id="compare" className="bg-surface" eyebrow="Claimed or verified" title="What a second source changes.">
        <div className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
          <p className="font-display text-ink-soft">
            <span className="block text-sm"><span data-count="1">1</span> source</span>
            <span className="text-4xl font-medium tabular-nums text-resume-text"><span data-count="55">55</span></span> / 100
          </p>
          <p className="font-display text-ink-soft">
            <span className="block text-sm"><span data-count="3">3</span> sources</span>
            <span className="text-4xl font-medium tabular-nums text-github-text"><span data-count="90">90</span></span> / 100
          </p>
          <p className="max-w-xs self-end text-sm text-ink-soft">One example skill, worked out by the same rule as your report.</p>
        </div>

        <table className="mt-8 w-full table-fixed border-separate border-spacing-0 text-left text-sm">
          <caption className="sr-only">A skill that is only claimed compared with one verified by two or more sources</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[28%] border-b border-line px-2 py-3 sm:px-4"><span className="sr-only">What differs</span></th>
              <th scope="col" className="border-b border-line px-2 py-3 font-display font-medium sm:px-4">Claimed only</th>
              <th scope="col" className="rounded-t-control border-x-2 border-t-2 border-github bg-github-soft px-2 py-3 font-display font-medium sm:px-4">Verified by 2+ sources</th>
            </tr>
          </thead>
          <tbody>
            {COMPARE.map(([what, claimed, verified], i) => (
              <tr key={what} className="align-top">
                <th scope="row" className="border-b border-line px-2 py-3 font-medium [overflow-wrap:anywhere] sm:px-4">{what}</th>
                <td className="border-b border-line px-2 py-3 text-ink-soft sm:px-4">{claimed}</td>
                <td className={`border-x-2 border-github bg-github-soft px-2 py-3 sm:px-4 ${i === COMPARE.length - 1 ? "rounded-b-control border-b-2" : "border-b border-b-line"}`}>{verified}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="audiences" className="bg-resume-soft" eyebrow="Who it is for" title="Built for where you are.">
        <Tabs id="audience" variant="pill" label="Audience" tabs={AUDIENCES} value={audience} onChange={setAudience} className="mt-8" />
        <TabPanel tabsId="audience" value={audience} className="mt-6 rounded-card">
          <ul className="grid gap-4 md:grid-cols-3">
            {AUDIENCES.find((a) => a.id === audience).items.map(([title, body]) => (
              <li key={title} className="rounded-card border border-line bg-surface p-5">
                <h3 className="font-display text-lg font-medium">{title}</h3>
                <p className="mt-2 text-sm text-ink-soft">{body}</p>
              </li>
            ))}
          </ul>
        </TabPanel>
      </Section>

      <Section id="privacy" className="bg-paper-dim" eyebrow="Trust and privacy" title="What we keep, and who sees it.">
        <ul className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {KEPT.map(([icon, term, text]) => (
            <li key={term} className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-github-text"><Icon name={icon} /></span>
              <div>
                <h3 className="font-display text-lg font-medium">{term}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="faq" eyebrow="FAQ" title="Questions people ask.">
        <Accordion className="mt-8 max-w-3xl" items={FAQ.map(([id, title, content]) => ({ id, title, content }))} />
      </Section>

      <section aria-labelledby="cta-title" className="band-dark px-5 py-20 text-center md:py-28">
        <h2 id="cta-title" className="mx-auto max-w-2xl text-balance font-display text-3xl font-medium tracking-tight md:text-5xl">
          Find out what your evidence says about you.
        </h2>
        <Button as={Link} to="/app" variant="primary" size="lg" className="mt-8">Get my SkillDNA</Button>
      </section>
    </div>
  );
}
