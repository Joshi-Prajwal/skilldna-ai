/*
 * A surface with the app's border and radius. `tone` tints it: one tone per evidence source,
 * plus `gap`. The older tone names (teal, violet, coral) still work and map to the same colours.
 * `interactive` makes it lift on hover, for cards that are links or buttons.
 */
const TONES = {
  default: "border-line bg-surface",
  resume: "border-resume/40 bg-resume-soft",
  github: "border-github/40 bg-github-soft",
  linkedin: "border-linkedin/40 bg-linkedin-soft",
  certificate: "border-certificate/50 bg-certificate-soft",
  gap: "border-gap/40 bg-gap-soft",
};
TONES.violet = TONES.resume;
TONES.teal = TONES.github;
TONES.coral = TONES.gap;

export default function Card({ tone = "default", as: Tag = "section", interactive = false, className = "", children, ...rest }) {
  const lift = interactive
    ? "shadow-1 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-2"
    : "";
  return (
    <Tag className={`rounded-card border p-6 ${TONES[tone] || TONES.default} ${lift} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
