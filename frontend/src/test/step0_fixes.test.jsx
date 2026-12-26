/* Design plan step 0: bugs found in the "before" screenshots (docs/design/DESIGN_PLAN.md, section 1.2). */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

vi.mock("../lib/api", () => ({
  api: {
    mockRoles: vi.fn(),
    profileGet: vi.fn(),
    dailyToday: vi.fn(),
    dailyHistory: vi.fn(),
    dailyAnswer: vi.fn(),
    remindersSet: vi.fn(),
  },
  auth: { getStoredUser: vi.fn(() => null), getToken: vi.fn(() => null) },
}));

import { api } from "../lib/api";
import Daily from "../pages/Daily";
import Landing from "../pages/Landing";
import Login from "../pages/Login";
import ReportPanel from "../components/ReportPanel";
import { AuthContext } from "../context/authContextValue";
import { checkFullName } from "../lib/accountRules";
import { AXIS_LABEL_TICK, AXIS_TICK, CHART, TOOLTIP_STYLE, skillLabel } from "../lib/chartTheme";
import { formatDate, formatDateTime, formatLongDate, formatShortDay, formatTime, parseDate } from "../lib/dates";

const SRC = join(process.cwd(), "src");

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "test" ? [] : sourceFiles(path);
    return /\.(jsx?|css)$/.test(name) ? [path] : [];
  });
}

function withReducedMotion(reduce) {
  const original = window.matchMedia;
  window.matchMedia = (query) => ({
    matches: reduce && /prefers-reduced-motion:\s*reduce/.test(query),
    media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false,
  });
  return () => { window.matchMedia = original; };
}

describe("B4: landing numbers are never left at zero", () => {
  let restore;
  afterEach(() => restore?.());

  function counters() {
    return [...document.querySelectorAll("[data-count]")].map((el) => [el.dataset.count, el.textContent]);
  }

  it("shows the final numbers with reduced motion", async () => {
    restore = withReducedMotion(true);
    render(<AuthContext.Provider value={{ user: null }}><MemoryRouter><Landing /></MemoryRouter></AuthContext.Provider>);
    await screen.findByRole("table", {}, { timeout: 5000 }); // the sections below the hero load after it
    expect(counters()).toEqual([["1", "1"], ["55", "55"], ["3", "3"], ["90", "90"]]);
  });

  it("keeps the final numbers in the markup itself, so they are right before any script runs", () => {
    const source = readFileSync(join(SRC, "components", "landing", "LandingSections.jsx"), "utf8");
    const spans = [...source.matchAll(/data-count="(\d+)">(\d+)</g)].map((m) => [m[1], m[2]]);
    expect(spans).toHaveLength(4);
    for (const [target, shown] of spans) expect(shown).toBe(target);
  });
});

describe("B6: chart text uses theme colours", () => {
  it("has no fixed hex colours in the shared chart theme", () => {
    const everything = JSON.stringify({ CHART, AXIS_TICK, AXIS_LABEL_TICK, TOOLTIP_STYLE });
    expect(everything).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(AXIS_TICK.fill).toBe("var(--color-ink-soft)");
    expect(AXIS_LABEL_TICK.fill).toBe("var(--color-ink)");
    expect(TOOLTIP_STYLE.background).toBe("var(--color-surface)");
  });

  it("is what the report chart's axes use", () => {
    const source = readFileSync(join(SRC, "components", "ReportPanel.jsx"), "utf8");
    expect(source).toContain("tick={AXIS_LABEL_TICK}");
    expect(source).toContain("tick={AXIS_TICK}");
    expect(source).not.toContain('stroke="#D8DBD3"');
  });
});

describe("B10: one date format", () => {
  it("formats timestamps and bare days the same way", () => {
    expect(formatDate("2026-11-14")).toBe("14 Nov 2026");
    expect(formatDate(new Date(2026, 10, 14, 23, 59))).toBe("14 Nov 2026");
    expect(formatDate("2026-01-05T08:30:00")).toBe("5 Jan 2026");
    expect(formatDateTime(new Date(2026, 10, 14, 20, 39, 5))).toBe("14 Nov 2026, 20:39");
    expect(formatTime(new Date(2026, 10, 14, 9, 5, 7))).toBe("09:05:07");
    expect(formatShortDay("2026-11-04")).toBe("4 Nov");
    expect(formatLongDate(new Date(2026, 10, 14))).toBe("Saturday 14 November");
  });

  it("never moves a bare day to the day before", () => {
    const day = parseDate("2026-03-01");
    expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 2, 1]);
  });

  it("shows a dash for missing or invalid dates instead of 'Invalid Date'", () => {
    for (const value of [null, undefined, "", "not a date"]) {
      expect(formatDate(value)).toBe("—");
      expect(formatDateTime(value)).toBe("—");
    }
    expect(formatTime(null)).toBe("");
  });

  it("is the only way pages format dates", () => {
    const offenders = sourceFiles(SRC)
      .filter((path) => !path.endsWith(join("lib", "dates.js")))
      .filter((path) => /\.toLocale(Date|Time)?String\(/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});

describe("B11: the daily challenge follows the user's own role", () => {
  const today = {
    date: "2026-11-14", role: "Backend Engineer", answered: false, result: null, explore: false,
    streak: 0, total_points: 0, email_opt_in: false, remind_now: false,
    challenge: { id: "d-1", skill: "sql", kind: "mcq", question: "Which join keeps unmatched rows?", options: ["Inner", "Left"] },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.mockRoles.mockResolvedValue({ roles: ["Backend Engineer", "Full-Stack Developer"] });
    api.dailyToday.mockResolvedValue(today);
    api.dailyHistory.mockResolvedValue({ days: [], streak: 0, total_points: 0 });
  });

  function renderDaily() {
    return render(<AuthContext.Provider value={{ user: { email: "a@gmail.com" } }}><MemoryRouter><Daily /></MemoryRouter></AuthContext.Provider>);
  }

  it("asks for the profile's role first, and only that role", async () => {
    api.profileGet.mockResolvedValue({ effective_role: "Backend Engineer" });
    renderDaily();
    await waitFor(() => expect(api.dailyToday).toHaveBeenCalled());
    expect(api.dailyToday).toHaveBeenCalledTimes(1);
    expect(api.dailyToday.mock.calls[0][0]).toBe("Backend Engineer");
    await waitFor(() => expect(screen.getByLabelText(/Target role/i)).toHaveValue("Backend Engineer"));
    expect(await screen.findByText(/14 Nov 2026/)).toBeInTheDocument();
  });

  it("falls back to the default role when the profile cannot be loaded", async () => {
    api.profileGet.mockRejectedValue(new Error("offline"));
    renderDaily();
    await waitFor(() => expect(api.dailyToday).toHaveBeenCalled());
    expect(api.dailyToday.mock.calls[0][0]).toBe("Full-Stack Developer");
  });
});

describe("B12: skills are shown with their proper names", () => {
  it("prefers the server's display name and falls back to the stored name", () => {
    expect(skillLabel({ skill_name: "fastapi", display_name: "FastAPI" })).toBe("FastAPI");
    expect(skillLabel({ skill_name: "fastapi" })).toBe("fastapi");
    expect(skillLabel(null)).toBe("");
  });

  it("uses the display name in the report's strengths and gaps", () => {
    const score = (skill_name, display_name, value) => ({ skill_name, display_name, category: "Framework", score: value, sources: ["resume"] });
    const report = {
      user_id: 1, overall_score: 49.2, tier: "Developing",
      source_scores: { resume: 18, github: 0, linkedin: 19.4, certificate: 11.8 },
      strengths: [score("postgresql", "PostgreSQL", 88)],
      gaps: [score("fastapi", "FastAPI", 50)],
      all_scores: [score("postgresql", "PostgreSQL", 88), score("fastapi", "FastAPI", 50)],
      recommendations: ["'FastAPI' is at 50/100."],
    };
    render(<ReportPanel report={report} loading={false} />);
    expect(screen.getAllByText("PostgreSQL").length).toBeGreaterThan(0);
    expect(screen.getAllByText("FastAPI").length).toBeGreaterThan(0);
    expect(screen.queryByText("postgresql")).not.toBeInTheDocument();
    expect(screen.queryByText("fastapi")).not.toBeInTheDocument();
  });
});

describe("B13: no real person's name is used as an example", () => {
  it("has a neutral placeholder and message on the sign-up form", () => {
    render(
      <AuthContext.Provider value={{ user: null, login: vi.fn(), register: vi.fn() }}>
        <MemoryRouter><Login /></MemoryRouter>
      </AuthContext.Provider>
    );
    expect(document.body.innerHTML).not.toMatch(/Tarun/);
    expect(checkFullName("Solo")).toEqual({ ok: false, message: "Enter your first and last name." });
  });

  it("has none anywhere in the app's source", () => {
    const offenders = sourceFiles(SRC)
      .filter((path) => /Tarun/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});
