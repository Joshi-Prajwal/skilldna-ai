import { useId, useState } from "react";
import Icon from "./Icon";
import Spinner from "./Spinner";

/*
 * Form fields. Every field has a visible label above it, an optional hint, and an error
 * that is written in words, marked with an icon, and tied to the input for screen readers.
 * A placeholder is never the only label.
 */
const CONTROL =
  "w-full rounded-control border bg-surface px-4 text-base text-ink placeholder:text-ink-soft/80 transition-colors duration-150 " +
  "hover:border-ink-soft disabled:cursor-not-allowed disabled:bg-paper-dim disabled:text-ink-soft disabled:hover:border-line";

function Frame({ id, label, hint, error, children, className = "" }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-mono text-[11px] uppercase tracking-widest text-ink-soft">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-soft">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs text-gap-text">
          <Icon name="alert" className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function describe(id, hint, error) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

const border = (error) => (error ? "border-gap" : "border-line");

/** A one-line text input. `loading` shows a spinner at the right edge (for checks that take a moment). */
export function TextField({ label, hint, error, loading = false, className = "", id, type = "text", trailing, ...rest }) {
  const auto = useId();
  const fieldId = id || auto;
  return (
    <Frame id={fieldId} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <input id={fieldId} type={type} className={`${CONTROL} h-12 ${border(error)} ${loading || trailing ? "pr-12" : ""}`}
               {...describe(fieldId, hint, error)} {...rest} />
        {(loading || trailing) && (
          <span className="absolute inset-y-0 right-2 flex items-center text-ink-soft">
            {loading ? <span role="status" aria-label="Checking" className="px-2"><Spinner /></span> : trailing}
          </span>
        )}
      </div>
    </Frame>
  );
}

/** A password input with a show and hide button. */
export function PasswordField(props) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props} type={shown ? "text" : "password"}
      trailing={
        <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown}
                aria-label={shown ? "Hide password" : "Show password"}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-paper-dim hover:text-ink">
          <Icon name={shown ? "eyeOff" : "eye"} />
        </button>
      }
    />
  );
}

export function TextArea({ label, hint, error, className = "", id, rows = 4, ...rest }) {
  const auto = useId();
  const fieldId = id || auto;
  return (
    <Frame id={fieldId} label={label} hint={hint} error={error} className={className}>
      <textarea id={fieldId} rows={rows} className={`${CONTROL} py-3 ${border(error)}`} {...describe(fieldId, hint, error)} {...rest} />
    </Frame>
  );
}

export function SelectField({ label, hint, error, className = "", id, children, ...rest }) {
  const auto = useId();
  const fieldId = id || auto;
  return (
    <Frame id={fieldId} label={label} hint={hint} error={error} className={className}>
      <select id={fieldId} className={`${CONTROL} h-12 ${border(error)}`} {...describe(fieldId, hint, error)} {...rest}>
        {children}
      </select>
    </Frame>
  );
}

/** A checkbox with its label beside it. The whole row is the click target. */
export function Checkbox({ label, hint, error, className = "", id, ...rest }) {
  const auto = useId();
  const fieldId = id || auto;
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:text-ink-soft">
        <input id={fieldId} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-(--color-action)" {...describe(fieldId, hint, error)} {...rest} />
        <span>{label}</span>
      </label>
      {hint && !error && <p id={`${fieldId}-hint`} className="ml-8 text-xs text-ink-soft">{hint}</p>}
      {error && <p id={`${fieldId}-error`} role="alert" className="ml-8 text-xs text-gap-text">{error}</p>}
    </div>
  );
}

export default TextField;
