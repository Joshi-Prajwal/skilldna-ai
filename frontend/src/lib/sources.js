/*
 * The four evidence sources, and "gap". One colour and one icon each, used everywhere, so a
 * colour never means two things. Class names are written out in full because Tailwind only
 * generates classes it can see as whole strings.
 */
export const SOURCES = {
  resume: {
    label: "Resume", icon: "document", says: "What you claim", max: 30,
    soft: "bg-resume-soft", text: "text-resume-text", fill: "bg-resume", border: "border-resume/40",
    stroke: "var(--color-resume)", outline: "var(--color-resume-text)",
  },
  github: {
    label: "GitHub", icon: "code", says: "What you built", max: 30,
    soft: "bg-github-soft", text: "text-github-text", fill: "bg-github", border: "border-github/40",
    stroke: "var(--color-github)", outline: "var(--color-github-text)",
  },
  linkedin: {
    label: "LinkedIn", icon: "link", says: "What others can see", max: 25,
    soft: "bg-linkedin-soft", text: "text-linkedin-text", fill: "bg-linkedin", border: "border-linkedin/40",
    stroke: "var(--color-linkedin)", outline: "var(--color-linkedin-text)",
  },
  certificate: {
    label: "Certificates", icon: "certificate", says: "What you completed", max: 15,
    soft: "bg-certificate-soft", text: "text-certificate-text", fill: "bg-certificate", border: "border-certificate/50",
    stroke: "var(--color-certificate)", outline: "var(--color-certificate-text)",
  },
  gap: {
    label: "Gap", icon: "alert", says: "Not shown yet", max: 0,
    soft: "bg-gap-soft", text: "text-gap-text", fill: "bg-gap", border: "border-gap/40",
    stroke: "var(--color-gap)", outline: "var(--color-gap-text)",
  },
};

/** The four sources that add to the score, in the order they are always shown. */
export const SOURCE_ORDER = ["resume", "github", "linkedin", "certificate"];

export function sourceMeta(source) {
  return SOURCES[source] || SOURCES.gap;
}
