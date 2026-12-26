import { passwordStrength } from "../lib/accountRules";

const FILL = ["bg-gap", "bg-gap", "bg-certificate", "bg-certificate", "bg-github"];

export default function StrengthMeter({ checks }) {
  const { level, label } = passwordStrength(checks);
  return (
    <div className="space-y-1">
      <div role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={level}
           aria-valuetext={label} className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className={`h-1.5 rounded-pill ${step <= level ? FILL[level] : "bg-line"}`} />
        ))}
      </div>
      <p className="font-mono text-[11px] text-ink-soft">Strength: <span className="text-ink">{label}</span></p>
    </div>
  );
}
