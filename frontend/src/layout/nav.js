/** The practice areas and the profile, in the order they appear in the header. */
export const APP_NAV = [
  { to: "/app", label: "Dashboard", end: true },
  { to: "/app/report", label: "Report" },
  { to: "/app/plan", label: "Improve plan" },
  { to: "/app/daily", label: "Daily challenge" },
  { to: "/app/mock", label: "Practice" },
  { to: "/app/profile", label: "Profile" },
];

/** Shown after the list above, to admins only. */
export const ADMIN_NAV = { to: "/app/admin", label: "Admin" };
