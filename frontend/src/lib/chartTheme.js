/*
 * Shared look for every Recharts chart. Colours are theme tokens (CSS variables), never
 * fixed hex values, so axis text and grid lines stay readable in both themes.
 */
export const CHART = {
  ink: "var(--color-ink)",
  inkSoft: "var(--color-ink-soft)",
  line: "var(--color-line)",
  surface: "var(--color-surface)",
  teal: "var(--color-helix-teal)",
  violet: "var(--color-helix-violet)",
};

/** Numbers and short codes on an axis. */
export const AXIS_TICK = { fontSize: 11, fontFamily: "IBM Plex Mono", fill: CHART.inkSoft };

/** Names on an axis (skill names): the main text colour, because they are the row labels. */
export const AXIS_LABEL_TICK = { fontSize: 12, fontFamily: "Inter", fill: CHART.ink };

export const TOOLTIP_STYLE = {
  fontFamily: "IBM Plex Mono",
  fontSize: 12,
  borderRadius: 8,
  background: CHART.surface,
  border: `1px solid ${CHART.line}`,
  color: CHART.ink,
};

/** The name to show for a skill: the server's display name when it sends one. */
export function skillLabel(skill) {
  return skill?.display_name || skill?.skill_name || "";
}
