import { prefersReducedMotion } from "../../lib/reducedMotion";

/* The app uses hash routing, so an in-page "#anchor" would change the route. This scrolls
   instead, and moves keyboard focus to the section so the next Tab starts there. */
export function scrollToSection(id) {
  const section = document.getElementById(id);
  if (!section) return;
  section.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  section.focus({ preventScroll: true });
}
