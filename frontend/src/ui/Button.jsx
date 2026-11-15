import Spinner from "./Spinner";

/*
 * The one button for the app. `variant` is meaning, `size` is emphasis.
 *
 *   primary  the main action on a screen. A pill with a darker bottom edge that presses
 *            down when clicked (.btn-edge in index.css). White on deep teal: 6:1.
 *   ink      a strong action that is not the main one
 *   ghost    a secondary action
 *   danger   something that cannot be undone
 *
 * States: hover, focus (the global ring), active, disabled, and `loading`, which keeps the
 * button's size and colour, shows a spinner, and ignores clicks.
 */
const VARIANTS = {
  primary: "btn-edge bg-action text-on-action hover:brightness-110",
  ink: "bg-ink text-paper hover:opacity-85",
  ghost: "border border-line text-ink hover:border-ink-soft hover:bg-paper-dim",
  danger: "bg-gap-text text-on-action hover:brightness-110",
};
const SIZES = {
  sm: "btn-sm min-h-9 px-3.5 py-2 text-xs",
  md: "min-h-11 px-5 py-2.5 text-sm",
  lg: "min-h-13 px-7 py-3.5 text-base",
};
const DISABLED =
  "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-line disabled:text-ink-soft disabled:opacity-100 disabled:brightness-100 " +
  "aria-disabled:cursor-not-allowed";

export default function Button({
  variant = "ink", size = "md", className = "", as: Tag = "button", loading = false, onClick, children, ...rest
}) {
  const busy = loading ? { "aria-busy": true, "aria-disabled": true, "data-loading": "true" } : {};
  return (
    <Tag
      type={Tag === "button" ? "button" : undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-pill font-display font-medium transition-[filter,opacity,background-color,border-color] duration-150 ${VARIANTS[variant]} ${SIZES[size]} ${DISABLED} ${className}`}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      {...busy}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </Tag>
  );
}
