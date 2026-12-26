import Icon from "./Icon";

/*
 * Numbered steps for a multi-step form. Finished steps are links back (when onStepClick is
 * given); future steps are not clickable. On a narrow screen it shows "Step 2 of 3" and the
 * current step's name only.
 * steps: [{ id, label, error, skipped, done }]   current: index of the current step
 * A step passed without doing it is marked `skipped`: it is still a link back, but gets no tick.
 * A step marked `done` is ticked wherever it sits, for work that already existed.
 */
export default function Stepper({ steps, current, onStepClick, label = "Progress", className = "" }) {
  return (
    <nav aria-label={label} className={className}>
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-ink-soft sm:hidden">
        Step {current + 1} of {steps.length}
      </p>
      <ol className="flex items-center gap-2">
        {steps.map((step, index) => {
          const done = index < current;
          const isCurrent = index === current;
          const ticked = !isCurrent && (step.done || (done && !step.skipped));
          const circle = step.error
            ? "border-gap bg-gap-soft text-gap-text"
            : isCurrent ? "border-ink bg-ink text-paper"
            : ticked ? "border-github bg-github-soft text-github-text"
            : done ? "border-dashed border-ink-soft text-ink-soft"
            : "border-line text-ink-soft";
          const body = (
            <>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${circle}`}>
                {step.error ? <Icon name="alert" className="h-4 w-4" /> : ticked ? <Icon name="check" className="h-4 w-4" /> : index + 1}
              </span>
              <span className={`font-display text-sm ${isCurrent ? "font-medium text-ink" : "text-ink-soft"}`}>
                {step.label}
                {ticked && <span className="sr-only"> (done)</span>}
                {done && step.skipped && <span className="sr-only"> (skipped)</span>}
                {step.error && <span className="sr-only"> (needs attention: {step.error})</span>}
              </span>
            </>
          );
          return (
            <li key={step.id} aria-current={isCurrent ? "step" : undefined}
                className={`items-center gap-2 ${isCurrent ? "flex" : "hidden sm:flex"}`}>
              {index > 0 && <span aria-hidden="true" className={`hidden h-px w-6 sm:block md:w-10 ${done || isCurrent ? "bg-ink-soft" : "bg-line"}`} />}
              {done && onStepClick ? (
                <button type="button" onClick={() => onStepClick(index)} className="flex items-center gap-2 rounded-pill hover:opacity-80">
                  {body}
                </button>
              ) : (
                <span className="flex items-center gap-2">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
