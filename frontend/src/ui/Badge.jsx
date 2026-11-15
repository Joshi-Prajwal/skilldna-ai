import Icon from "./Icon";

/*
 * A small status label. The text uses each colour's "text" shade, which passes AA at this
 * size on light backgrounds (the plain source colours do not).
 * `locked` is for something not earned yet: an outline, a lock, and muted text.
 */
const TONES = {
  neutral: "border-line text-ink-soft",
  resume: "border-resume/50 text-resume-text",
  github: "border-github/50 text-github-text",
  linkedin: "border-linkedin/50 text-linkedin-text",
  certificate: "border-certificate-text/50 text-certificate-text",
  gap: "border-gap/50 text-gap-text",
};
TONES.violet = TONES.resume;
TONES.teal = TONES.github;
TONES.coral = TONES.gap;

export default function Badge({ tone = "neutral", icon, locked = false, className = "", children }) {
  const look = locked ? "border-dashed border-line text-ink-soft" : TONES[tone] || TONES.neutral;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-2.5 py-0.5 font-mono text-[11px] ${look} ${className}`}>
      {(locked || icon) && <Icon name={locked ? "lock" : icon} className="h-3 w-3" />}
      {children}
    </span>
  );
}
