/*
 * One place for how dates look, so every page shows them the same way: "14 Nov 2026".
 * The format is fixed rather than taken from the browser, because a mix of "11/14/2026",
 * "2026-11-14" and "14/11/2026" on one screen is harder to read than any single one of them,
 * and day-month-name-year cannot be misread.
 */
const LOCALE = "en-GB";
const DAY_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Accepts a Date, an ISO timestamp, or a "YYYY-MM-DD" day. Returns a Date, or null. */
export function parseDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const day = DAY_ONLY.exec(String(value));
  // A bare day has no time zone. Build it in local time so it never slips to the day before.
  if (day) return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "14 Nov 2026" */
export function formatDate(value, fallback = "—") {
  const date = parseDate(value);
  return date ? date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" }) : fallback;
}

/** "14 Nov 2026, 20:39" */
export function formatDateTime(value, fallback = "—") {
  const date = parseDate(value);
  if (!date) return fallback;
  const time = date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${formatDate(date)}, ${time}`;
}

/** "20:39:05" */
export function formatTime(value, fallback = "") {
  const date = parseDate(value);
  return date ? date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : fallback;
}

/** "14 Nov", for chart axes */
export function formatShortDay(value, fallback = "") {
  const date = parseDate(value);
  return date ? date.toLocaleDateString(LOCALE, { day: "numeric", month: "short" }) : fallback;
}

/** "Saturday 14 November", for the greeting */
export function formatLongDate(value = new Date()) {
  const date = parseDate(value);
  if (!date) return "";
  const weekday = date.toLocaleDateString(LOCALE, { weekday: "long" });
  const rest = date.toLocaleDateString(LOCALE, { day: "numeric", month: "long" });
  return `${weekday} ${rest}`;
}
