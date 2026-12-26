/** True when the user asked the system for less motion. On its own, so a page can ask without loading GSAP. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
