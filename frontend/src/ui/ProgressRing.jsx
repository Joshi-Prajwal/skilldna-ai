/*
 * A small ring for task and upload progress. `value` is 0 to 100. Without a value it is
 * indeterminate: the arc turns, or with reduced motion it stays still and the label says
 * "Loading". The label is always available to screen readers.
 */
export default function ProgressRing({ value, size = 40, stroke = 4, color = "var(--color-github)", label, error = false, className = "" }) {
  const indeterminate = value == null;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const share = indeterminate ? 0.75 : Math.max(0, Math.min(100, value)) / 100;
  const text = label || (indeterminate ? "Loading" : `${Math.round(share * 100)}%`);
  return (
    <span
      role={indeterminate ? "status" : "progressbar"}
      aria-label={text}
      aria-valuenow={indeterminate ? undefined : Math.round(share * 100)}
      aria-valuemin={indeterminate ? undefined : 0}
      aria-valuemax={indeterminate ? undefined : 100}
      className={`inline-flex shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className={indeterminate ? "spin" : ""}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        {/* at zero a round cap would still draw a dot */}
        {share > 0 && <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          stroke={error ? "var(--color-gap)" : color}
          strokeDasharray={`${share * circumference} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={indeterminate ? "" : "ring-draw"}
        />}
      </svg>
    </span>
  );
}
