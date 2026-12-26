/* Design step 6: the rebuilt dashboard, the report page, and the working behind the score. */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("../lib/api", () => ({
  api: {
    getReport: vi.fn(), reportExplain: vi.fn(), profileGet: vi.fn(), profileRecommendations: vi.fn(),
    planHistory: vi.fn(), dailyHistory: vi.fn(), mockSessions: vi.fn(),
    uploadResume: vi.fn(), analyzeGithub: vi.fn(), uploadLinkedin: vi.fn(), uploadCertificates: vi.fn(),
  },
  auth: { getStoredUser: vi.fn(() => null), getToken: vi.fn(() => null) },
}));

import { api } from "../lib/api";
import Dashboard from "../pages/Dashboard";
import Report from "../pages/Report";
import StrandBar from "../components/StrandBar";
import { AuthContext } from "../context/authContextValue";
import { backingFor, categoryScores, formula, historyPoints } from "../lib/evidence";

const skill = (skill_name, display_name, category, score, sources) => ({ skill_name, display_name, category, score, sources });
const PY = skill("python", "Python", "Programming Language", 88, ["certificate", "resume"]);
const RE = skill("react", "React", "Framework", 40, ["resume"]);
const REPORT = {
  user_id: 1, overall_score: 37.4, tier: "Early-stage",
  source_scores: { resume: 19.2, github: 0, linkedin: 0, certificate: 13.2 },
  all_scores: [PY, RE], strengths: [PY], gaps: [RE], recommendations: ["'React' is at 40/100."],
};
const EXPLAIN = {
  overall_score: 37.4,
  sources: [
    { source: "resume", weight: 30, skill_count: 2, average_score: 64, points: 19.2 },
    { source: "github", weight: 30, skill_count: 0, average_score: 0, points: 0 },
    { source: "linkedin", weight: 25, skill_count: 0, average_score: 0, points: 0 },
    { source: "certificate", weight: 15, skill_count: 1, average_score: 88, points: 13.2 },
  ],
  skills: [
    { skill_name: "python", display_name: "Python", score: 88, evidence: [{ source: "resume", confidence: 0.6 }, { source: "certificate", confidence: 0.7 }] },
    { skill_name: "react", display_name: "React", score: 40, evidence: [{ source: "resume", confidence: 0.4 }] },
  ],
};
const EMPTY = { user_id: 1, overall_score: 0, tier: "No data yet", source_scores: { resume: 0, github: 0, linkedin: 0, certificate: 0 }, all_scores: [], strengths: [], gaps: [], recommendations: [] };
const ROLES = [1, 2, 3, 4].map((n) => ({ role: `Role ${n}`, fit: 50 - n, reason: `Reason ${n}` }));

beforeEach(() => {
  vi.clearAllMocks();
  api.getReport.mockResolvedValue(REPORT);
  api.reportExplain.mockResolvedValue(EXPLAIN);
  api.profileGet.mockResolvedValue({ motto: "Show it.", documents: [] });
  api.profileRecommendations.mockResolvedValue(ROLES);
  api.planHistory.mockResolvedValue([]);
  api.dailyHistory.mockResolvedValue({ days: [], streak: 0, total_points: 0 });
  api.mockSessions.mockResolvedValue([]);
});

function renderPage(Page) {
  return render(
    <AuthContext.Provider value={{ user: { id: 1, name: "Maya Verma", email: "maya@gmail.com" } }}>
      <MemoryRouter><Page /></MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("dashboard", () => {
  it("shows the score, coverage, strengths, gaps and the top three roles", async () => {
    renderPage(Dashboard);
    expect(await screen.findByText("37.4")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open full report" })).toHaveAttribute("href", "/app/report");
    const coverage = screen.getByRole("region", { name: "Evidence coverage" });
    expect(coverage).toHaveTextContent("2 of 4 sources");
    expect(coverage).toHaveTextContent("1 of 2 skills are backed by two or more.");
    expect(screen.getByRole("region", { name: "Strengths" })).toHaveTextContent("Python88");
    expect(screen.getByRole("region", { name: "Gaps to shore up" })).toHaveTextContent("React40");
    expect(await screen.findByText("Reason 3")).toBeInTheDocument();
    // each evidence card shows what its own source earned
    expect(screen.getByRole("article", { name: "Resume: Counted" })).toHaveTextContent("19.2 / 30 points");
    expect(screen.getByRole("article", { name: "Certificates: Counted" })).toHaveTextContent("13.2 / 15 points");
    expect(screen.getByRole("article", { name: "GitHub: Not added" })).toBeInTheDocument();
    expect(screen.queryByText("Reason 4")).not.toBeInTheDocument();
  });

  it("names the practice card 'Practice'", async () => {
    renderPage(Dashboard);
    expect(await screen.findByRole("heading", { name: "Practice" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open practice/ })).toHaveAttribute("href", "/app/mock");
    expect(screen.queryByText("Mock test & interview")).not.toBeInTheDocument();
  });

  it("shows placeholders while loading", () => {
    api.getReport.mockReturnValue(new Promise(() => {}));
    renderPage(Dashboard);
    expect(screen.getByLabelText("Loading your score")).toHaveAttribute("aria-busy", "true");
  });

  it("has an empty state for a new account", async () => {
    api.getReport.mockResolvedValue(EMPTY);
    renderPage(Dashboard);
    expect(await screen.findByRole("button", { name: "Add your first source" })).toBeInTheDocument();
    expect(screen.getByText("No role matches yet")).toBeInTheDocument();
    expect(screen.getByText(/Nothing recorded yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "How was this score calculated?" })).not.toBeInTheDocument();
  });

  it("explains each failure and retries it", async () => {
    api.getReport.mockRejectedValueOnce(new Error("Server unavailable"));
    api.profileRecommendations.mockRejectedValueOnce(new Error("No roles today"));
    api.planHistory.mockRejectedValueOnce(new Error("No history today"));
    renderPage(Dashboard);
    expect(await screen.findByText("Could not load your SkillDNA report")).toBeInTheDocument();
    expect(screen.getByText("Could not load recommendations")).toBeInTheDocument();
    expect(screen.getAllByText("No history today").length).toBeGreaterThan(0);
    fireEvent.click(within(screen.getByText("Could not load your SkillDNA report").parentElement).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("37.4")).toBeInTheDocument();
  });

  it("draws the score history once there are two days", async () => {
    api.planHistory.mockResolvedValue([
      { day: "2026-12-02", role: "A", overall_score: 40, progress_percent: 10 },
      { day: "2026-12-01", role: "A", overall_score: 30, progress_percent: 0 },
    ]);
    renderPage(Dashboard);
    expect(await screen.findByRole("img", { name: "Score from 30 on 1 Dec 2026 to 40 on 2 Dec 2026" })).toBeInTheDocument();
  });

  it("opens the working, with the user's own numbers", async () => {
    renderPage(Dashboard);
    fireEvent.click(await screen.findByRole("button", { name: "How was this score calculated?" }));
    const drawer = screen.getByRole("dialog", { name: "How was this score calculated?" });
    expect(await within(drawer).findByText("(1 − (1 − 0.60) × (1 − 0.70)) × 100 = 88")).toBeInTheDocument();
    expect(drawer).toHaveTextContent("Resume 0.60, Certificates 0.70");
    expect(drawer).toHaveTextContent("64.00 average (2 skills) × 30% = 19.2");
    expect(drawer).toHaveTextContent("not added = 0 of 30");
    expect(drawer).toHaveTextContent("19.2 + 0 + 0 + 13.2 = 37.4 out of 100");
    expect(api.reportExplain).toHaveBeenCalledWith(1);
  });

  it("does not ask for the working until it is opened", async () => {
    renderPage(Dashboard);
    await screen.findByText("37.4");
    expect(api.reportExplain).not.toHaveBeenCalled();
  });

  it("does not load the charting library", () => {
    const source = readFileSync(join(process.cwd(), "src", "pages", "Dashboard.jsx"), "utf8");
    expect(source).not.toMatch(/recharts|ReportPanel/);
  });
});

describe("report page", () => {
  it("lists every skill and opens a row to show its sources and working", async () => {
    renderPage(Report);
    const python = await screen.findByRole("button", { name: /Python/ });
    expect(python).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(python);
    expect(python).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(python.getAttribute("aria-controls"));
    expect(within(panel).getByRole("list", { name: "Sources for Python" })).toHaveTextContent("GitHub: not shown here");
    expect(panel).toHaveTextContent("2 sources agree on this skill.");
    await waitFor(() => expect(panel).toHaveTextContent("(1 − (1 − 0.60) × (1 − 0.70)) × 100 = 88"));
  });

  it("calls a single-source skill a claim, and filters", async () => {
    renderPage(Report);
    fireEvent.click(await screen.findByRole("tab", { name: "Claims (1)" }));
    expect(screen.queryByRole("button", { name: /Python/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /React/ }));
    expect(screen.getByText(/It is a claim until a second source confirms it/)).toBeInTheDocument();
  });

  it("explains why the radar is missing with fewer than three categories", async () => {
    renderPage(Report);
    expect(await screen.findByText("A radar needs three categories. So far you have 2.")).toBeInTheDocument();
  });

  it("has empty, loading and error states", async () => {
    api.getReport.mockReturnValueOnce(new Promise(() => {}));
    const first = renderPage(Report);
    expect(screen.getByRole("status", { name: "Loading your report" })).toBeInTheDocument();
    first.unmount();

    api.getReport.mockResolvedValueOnce(EMPTY);
    const second = renderPage(Report);
    expect(await screen.findByText("Nothing to report yet")).toBeInTheDocument();
    second.unmount();

    api.getReport.mockRejectedValueOnce(new Error("Server unavailable"));
    renderPage(Report);
    expect(await screen.findByText("Server unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Python/ })).toBeInTheDocument();
  });
});

describe("two strands", () => {
  it("fills the second strand only when another source agrees", () => {
    const { container, rerender } = render(<StrandBar score={88} label="x" backing={[{ source: "certificate", weight: 0.7 }, { source: "resume", weight: 0.6 }]} />);
    expect(container.querySelector('[data-strand="1"]')).toHaveAttribute("data-source", "certificate");
    expect(container.querySelector('[data-strand="2"] [data-source="resume"]')).not.toBeNull();
    expect(container.querySelector('[data-strand="open"]')).toBeNull();
    rerender(<StrandBar score={40} label="x" backing={[{ source: "resume", weight: 0.4 }]} />);
    expect(container.querySelector('[data-strand="open"]').className).toContain("border-dashed");
    expect(container.querySelector('[data-strand="2"]')).toBeNull();
  });

  it("orders sources by their combined confidence", () => {
    const backing = backingFor(PY, [{ source: "resume", confidence: 0.5 }, { source: "certificate", confidence: 0.4 }, { source: "certificate", confidence: 0.4 }]);
    expect(backing.map((b) => b.source)).toEqual(["certificate", "resume"]);
    expect(backingFor(RE, undefined)).toEqual([{ source: "resume", weight: 1 }]);
  });
});

describe("helpers", () => {
  it("formats the noisy-OR working", () => {
    expect(formula([{ confidence: 0.5 }])).toBe("1 − (1 − 0.50)");
  });
  it("averages by category", () => {
    expect(categoryScores([PY, RE, { ...RE, score: 60 }])).toEqual([
      { category: "Programming Language", score: 88, count: 1 }, { category: "Framework", score: 50, count: 2 }]);
  });
  it("keeps one history point per day, oldest first", () => {
    expect(historyPoints([{ day: "b", overall_score: 2 }, { day: "b", overall_score: 9 }, { day: "a", overall_score: 1 }]))
      .toEqual([{ day: "a", score: 1 }, { day: "b", score: 2 }]);
  });
});

describe("routes", () => {
  const app = readFileSync(join(process.cwd(), "src", "App.jsx"), "utf8");
  it("has the report page, with redirects for guessed or old addresses", () => {
    expect(app).toContain('path="/app/report"');
    expect(app).toContain('<Route path="/report" element={<Navigate to="/app/report" replace />} />');
    expect(app).toContain('<Route path="/app/dashboard" element={<Navigate to="/app" replace />} />');
  });
});
