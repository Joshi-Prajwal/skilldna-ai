import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

vi.mock("../lib/api", () => ({
  api: {
    adminStats: vi.fn(),
    adminUsers: vi.fn(),
    adminUpdateUser: vi.fn(),
    adminDeleteUser: vi.fn(),
    adminSubmissions: vi.fn(),
    adminActivity: vi.fn(),
  },
  auth: {
    getStoredUser: vi.fn(),
    getToken: vi.fn(),
    me: vi.fn(),
    saveSession: vi.fn(),
    clearSession: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
  },
}));

import { api, auth as authApi } from "../lib/api";
import Admin from "../pages/Admin";
import AdminCharts from "../components/AdminCharts";
import AdminRoute from "../layout/AdminRoute";
import AppHeader from "../layout/AppHeader";
import { AuthContext } from "../context/authContextValue";
import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../context/useAuth";
import { ToastProvider } from "../ui/Toast";

const ADMIN = { id: 1, name: "Ada Admin", email: "ada@gmail.com", role: "admin" };
const MEMBER = { id: 2, name: "Uma User", email: "uma@gmail.com", role: "user" };

const stats = {
  generated_at: "2026-11-14T10:00:00+00:00",
  users: { total: 42, active: 40, disabled: 2, admins: 3, new_last_30_days: 7 },
  new_users_per_day: Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, count: i === 29 ? 7 : 0 })),
  assessments_completed: 31,
  average_score: 54.2,
  score_distribution: [
    { label: "Early-stage", min: 0, max: 39, count: 9 },
    { label: "Developing", min: 40, max: 59, count: 12 },
    { label: "Solid", min: 60, max: 74, count: 6 },
    { label: "Strong", min: 75, max: 89, count: 3 },
    { label: "Expert-verified", min: 90, max: 100, count: 1 },
  ],
  top_skills: [
    { skill: "python", users: 20, average_score: 71.5 },
    { skill: "sql", users: 14, average_score: 60.0 },
  ],
  submissions: {
    total: 120,
    by_source: { resume: 50, github: 20, linkedin: 25, certificate: 25 },
    by_status: { processed: 80, name_mismatch: 6, name_unverified: 4, failed: 11, duplicate: 19 },
  },
  practice: { mock_sessions_finished: 15, interviews_finished: 8 },
};

function page(items, extra = {}) {
  return { items, total: items.length, page: 1, page_size: 20, pages: 1, ...extra };
}

const users = [
  { ...ADMIN, is_active: true, created_at: "2026-10-01T09:00:00Z", last_login_at: "2026-11-14T08:00:00Z", submissions: 0 },
  { ...MEMBER, is_active: true, created_at: "2026-10-05T09:00:00Z", last_login_at: null, submissions: 3 },
  { id: 3, name: "Dee Disabled", email: "dee@gmail.com", role: "admin", is_active: false, created_at: "2026-10-06T09:00:00Z", last_login_at: null, submissions: 1 },
];

const submissions = [
  { id: 9, user: { id: 2, name: "Uma User", email: "uma@gmail.com" }, source_type: "resume", original_filename: "cv.pdf",
    size_bytes: 20480, status: "processed", error_message: null, created_at: "2026-11-10T09:00:00Z" },
  { id: 8, user: { id: 2, name: "Uma User", email: "uma@gmail.com" }, source_type: "certificate", original_filename: "cert.png",
    size_bytes: null, status: "name_mismatch", error_message: "The name on this certificate is 'Someone Else'.", created_at: "2026-11-09T09:00:00Z" },
];

const activityRows = [
  { id: 5, user: { id: 1, name: "Ada Admin", email: "ada@gmail.com" }, action: "admin_user_update",
    details: { target_user_id: 2, changes: { is_active: { from: true, to: false } } }, ip: "10.0.0.1", created_at: "2026-11-14T09:00:00Z" },
  { id: 4, user: null, action: "login_failure", details: { reason: "bad_credentials" }, ip: "10.0.0.2", created_at: "2026-11-14T08:59:00Z" },
];

function renderAdmin(user = ADMIN) {
  return render(
    <AuthContext.Provider value={{ user, role: user?.role, isAdmin: user?.role === "admin", checking: false }}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/app/admin"]}>
          <Admin />
        </MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.adminStats.mockResolvedValue(stats);
  api.adminUsers.mockResolvedValue(page(users));
  api.adminSubmissions.mockResolvedValue(page(submissions));
  api.adminActivity.mockResolvedValue(page(activityRows));
  api.adminUpdateUser.mockResolvedValue({});
  api.adminDeleteUser.mockResolvedValue({});
});

// The row actions sit behind a menu: open the person's menu, then pick the action.
async function choose(person, action) {
  fireEvent.click(await screen.findByRole("button", { name: `Actions for ${person}` }));
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
}

function openTab(name) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

describe("admin page: overview", () => {
  it("shows placeholders while loading, then the stat tiles", async () => {
    let finish;
    api.adminStats.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderAdmin();
    expect(screen.getByRole("status", { name: "Loading platform numbers" })).toBeInTheDocument();

    finish(stats);
    const numbers = await screen.findByRole("region", { name: "Platform numbers" });
    const tile = (label) => within(numbers).getByText(label).closest("div");
    expect(within(tile("Users")).getByText("42")).toBeInTheDocument();
    expect(within(tile("Users")).getByText("40 active · 2 disabled · 3 admins")).toBeInTheDocument();
    expect(within(tile("New in 30 days")).getByText("7")).toBeInTheDocument();
    expect(within(tile("Assessments completed")).getByText("31")).toBeInTheDocument();
    expect(within(tile("Average score")).getByText("54.2")).toBeInTheDocument();
    expect(within(tile("Documents")).getByText("120")).toBeInTheDocument();
    expect(within(tile("Counted")).getByText("80")).toBeInTheDocument();
    expect(within(tile("Name problems")).getByText("10")).toBeInTheDocument();
    expect(within(tile("Failed")).getByText("11")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading platform numbers" })).not.toBeInTheDocument();
  });

  it("loads the three charts lazily, each with a text summary", async () => {
    renderAdmin();
    expect(await screen.findByRole("heading", { name: "Daily sign-ups" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Score distribution" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Top skills" })).toBeInTheDocument();
    expect(screen.getByText("7 new users in the last 30 days.")).toBeInTheDocument();
    expect(screen.getByText(/31 users have a score\. Early-stage \(0–39\): 9, Developing \(40–59\): 12/)).toBeInTheDocument();
    expect(screen.getByText("python: 20 users, sql: 14 users.")).toBeInTheDocument();
  });

  it("shows empty states in the charts when there is no data", () => {
    const empty = {
      ...stats,
      new_users_per_day: stats.new_users_per_day.map((d) => ({ ...d, count: 0 })),
      score_distribution: stats.score_distribution.map((b) => ({ ...b, count: 0 })),
      top_skills: [],
    };
    render(<AdminCharts stats={empty} />);
    expect(screen.getByText("No sign-ups in the last 30 days")).toBeInTheDocument();
    expect(screen.getByText("No scores yet")).toBeInTheDocument();
    expect(screen.getByText("No skills yet")).toBeInTheDocument();
  });

  it("explains a failure and lets the admin try again", async () => {
    api.adminStats.mockRejectedValueOnce(new Error("Administrator access required"));
    renderAdmin();
    expect(await screen.findByText("Could not load the platform numbers")).toBeInTheDocument();
    expect(screen.getByText("Administrator access required")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(await screen.findByRole("region", { name: "Platform numbers" })).toBeInTheDocument();
    expect(api.adminStats).toHaveBeenCalledTimes(2);
  });
});

describe("admin page: users tab", () => {
  it("lists users with their role, status and document count", async () => {
    renderAdmin();
    const table = await screen.findByRole("table", { name: "Users" });
    expect(api.adminUsers).toHaveBeenCalledWith({ search: "", sort: "created_at", order: "desc", page: 1 });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText("Uma User")).toBeInTheDocument();
    expect(within(rows[1]).getByText("uma@gmail.com · #2")).toBeInTheDocument();
    expect(within(rows[1]).getByText("user")).toBeInTheDocument();
    expect(within(rows[1]).getByText("active")).toBeInTheDocument();
    expect(within(rows[1]).getByText("3")).toBeInTheDocument();
    expect(within(rows[2]).getByText("disabled")).toBeInTheDocument();
    fireEvent.click(within(rows[2]).getByRole("button", { name: "Actions for Dee Disabled" }));
    expect(screen.getByRole("menuitem", { name: "Enable Dee Disabled" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Remove admin from Dee Disabled" })).toBeInTheDocument();
  });

  it("does not let an admin act on their own account", async () => {
    renderAdmin();
    const table = await screen.findByRole("table", { name: "Users" });
    const own = within(table).getAllByRole("row")[1];
    expect(within(own).getByText("(you)")).toBeInTheDocument();
    for (const button of within(own).getAllByRole("button")) expect(button).toBeDisabled();
    expect(within(own).getByText("You cannot change your own account here.")).toBeInTheDocument();
    fireEvent.click(within(own).getByRole("button", { name: "Actions for Ada Admin" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    fireEvent.click(within(table).getByRole("button", { name: "Actions for Uma User" }));
    expect(screen.getByRole("menuitem", { name: "Disable Uma User" })).toBeEnabled();
  });

  it("disables a user, says so, and reloads the list and the numbers", async () => {
    renderAdmin();
    await choose("Uma User", "Disable Uma User");
    await waitFor(() => expect(api.adminUpdateUser).toHaveBeenCalledWith(2, { is_active: false }));
    expect(await screen.findByText("Uma User was disabled.")).toBeInTheDocument();
    await waitFor(() => expect(api.adminUsers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.adminStats).toHaveBeenCalledTimes(2));
  });

  it("promotes a user and demotes an admin", async () => {
    renderAdmin();
    await choose("Uma User", "Make admin Uma User");
    await waitFor(() => expect(api.adminUpdateUser).toHaveBeenCalledWith(2, { role: "admin" }));
    expect(await screen.findByText("Uma User is now an admin.")).toBeInTheDocument();
    await choose("Dee Disabled", "Remove admin from Dee Disabled");
    await waitFor(() => expect(api.adminUpdateUser).toHaveBeenCalledWith(3, { role: "user" }));
  });

  it("asks before deleting, and can be cancelled", async () => {
    renderAdmin();
    await choose("Uma User", "Delete Uma User");
    const confirm = screen.getByRole("dialog", { name: "Delete Uma User?" });
    expect(within(confirm).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(within(confirm).getByText(/This cannot be undone/)).toBeInTheDocument();
    expect(api.adminDeleteUser).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.adminDeleteUser).not.toHaveBeenCalled();

    await choose("Uma User", "Delete Uma User");
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(api.adminDeleteUser).toHaveBeenCalledWith(2));
    expect(await screen.findByText("Uma User was deleted.")).toBeInTheDocument();
  });

  it("shows the server's reason when a change is refused", async () => {
    api.adminUpdateUser.mockRejectedValueOnce(new Error("This is the last active admin. Make someone else an admin first."));
    renderAdmin();
    await choose("Dee Disabled", "Remove admin from Dee Disabled");
    expect(await screen.findByText("This is the last active admin. Make someone else an admin first.")).toBeInTheDocument();
    expect(api.adminUsers).toHaveBeenCalledTimes(1);
  });

  it("searches by name or email and goes back to the first page", async () => {
    api.adminUsers.mockResolvedValue(page(users, { total: 45, pages: 3 }));
    renderAdmin();
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(api.adminUsers).toHaveBeenLastCalledWith({ search: "", sort: "created_at", order: "desc", page: 2 }));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search users" }), { target: { value: "  uma " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(api.adminUsers).toHaveBeenLastCalledWith({ search: "uma", sort: "created_at", order: "desc", page: 1 }));

    fireEvent.change(screen.getByRole("combobox", { name: "Sort users" }), { target: { value: "name:asc" } });
    await waitFor(() => expect(api.adminUsers).toHaveBeenLastCalledWith({ search: "uma", sort: "name", order: "asc", page: 1 }));
  });

  it("paginates: shows where you are and disables the ends", async () => {
    api.adminUsers.mockResolvedValueOnce(page(users, { total: 45, pages: 3, page: 1 }));
    api.adminUsers.mockResolvedValueOnce(page(users, { total: 45, pages: 3, page: 3 }));
    renderAdmin();
    expect(await screen.findByText("Page 1 of 3 · 45 total")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Page 3 of 3 · 45 total")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
  });

  it("shows a skeleton while loading and an empty state when nothing matches", async () => {
    let finish;
    api.adminUsers.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    renderAdmin();
    await screen.findByRole("region", { name: "Platform numbers" });
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    finish(page([]));
    expect(await screen.findByText("No users found")).toBeInTheDocument();
    expect(screen.getByText("Nobody has signed up yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Users" })).not.toBeInTheDocument();
  });

  it("shows an error with a retry when the list cannot be loaded", async () => {
    api.adminUsers.mockRejectedValueOnce(new Error("Server unavailable"));
    renderAdmin();
    expect(await screen.findByText("Could not load this list")).toBeInTheDocument();
    expect(screen.getByText("Server unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table", { name: "Users" })).toBeInTheDocument();
  });
});

describe("admin page: row menu and sorting", () => {
  it("works from the keyboard and returns focus to its button", async () => {
    renderAdmin();
    const button = await screen.findByRole("button", { name: "Actions for Uma User" });
    fireEvent.click(button);
    const [first, second, last] = screen.getAllByRole("menuitem");
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: "End" });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(api.adminUpdateUser).not.toHaveBeenCalled();
  });

  it("sorts by a column heading and flips on a second press", async () => {
    renderAdmin();
    const table = await screen.findByRole("table", { name: "Users" });
    fireEvent.click(within(table).getByRole("button", { name: "Email" }));
    await waitFor(() => expect(api.adminUsers).toHaveBeenLastCalledWith({ search: "", sort: "email", order: "asc", page: 1 }));
    fireEvent.click(within(await screen.findByRole("table", { name: "Users" })).getByRole("button", { name: "Email" }));
    await waitFor(() => expect(api.adminUsers).toHaveBeenLastCalledWith({ search: "", sort: "email", order: "desc", page: 1 }));
  });
});

describe("admin page: submissions tab", () => {
  it("shows document details only", async () => {
    renderAdmin();
    openTab("Submissions");
    const table = await screen.findByRole("table", { name: "Submissions" });
    expect(api.adminSubmissions).toHaveBeenCalledWith({ status: "", source: "", user_id: "", page: 1 });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(
      ["Uploaded", "User", "Source", "File", "Size", "Status", "Problem"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("cv.pdf")).toBeInTheDocument();
    expect(within(rows[0]).getByText("20.0 KB")).toBeInTheDocument();
    expect(within(rows[0]).getByText("processed")).toBeInTheDocument();
    expect(within(rows[1]).getByText("name_mismatch")).toBeInTheDocument();
    expect(within(rows[1]).getByText("The name on this certificate is 'Someone Else'.")).toBeInTheDocument();
    expect(screen.getByText(/text and contents of uploaded files are never shown/)).toBeInTheDocument();
  });

  it("filters by status, source and user, resetting to the first page", async () => {
    renderAdmin();
    openTab("Submissions");
    await screen.findByRole("table", { name: "Submissions" });
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "failed" } });
    await waitFor(() => expect(api.adminSubmissions).toHaveBeenLastCalledWith({ status: "failed", source: "", user_id: "", page: 1 }));
    fireEvent.change(screen.getByRole("combobox", { name: "Source" }), { target: { value: "resume" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "User ID" }), { target: { value: "2" } });
    await waitFor(() => expect(api.adminSubmissions).toHaveBeenLastCalledWith({ status: "failed", source: "resume", user_id: "2", page: 1 }));
  });

  it("shows an empty state that mentions the filters", async () => {
    api.adminSubmissions.mockResolvedValue(page([]));
    renderAdmin();
    openTab("Submissions");
    expect(await screen.findByText("No submissions found")).toBeInTheDocument();
    expect(screen.getByText("Nobody has uploaded anything yet.")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "failed" } });
    expect(await screen.findByText("Nothing matches these filters.")).toBeInTheDocument();
  });
});

describe("admin page: activity tab", () => {
  it("shows who did what, including entries with no user", async () => {
    renderAdmin();
    openTab("Activity");
    const table = await screen.findByRole("table", { name: "Activity" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Ada Admin")).toBeInTheDocument();
    expect(within(rows[0]).getByText("admin_user_update")).toBeInTheDocument();
    expect(within(rows[0]).getByText(/target_user_id: 2/)).toBeInTheDocument();
    expect(within(rows[0]).getByText("10.0.0.1")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Not signed in")).toBeInTheDocument();
    expect(within(rows[1]).getByText("reason: bad_credentials")).toBeInTheDocument();
  });

  it("filters by action and user, paginates, and has an empty state", async () => {
    api.adminActivity.mockResolvedValueOnce(page(activityRows, { total: 50, pages: 3 }));
    renderAdmin();
    openTab("Activity");
    await screen.findByRole("table", { name: "Activity" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(api.adminActivity).toHaveBeenLastCalledWith({ action: "", user_id: "", page: 2 }));
    fireEvent.change(screen.getByRole("combobox", { name: "Action" }), { target: { value: "delete" } });
    await waitFor(() => expect(api.adminActivity).toHaveBeenLastCalledWith({ action: "delete", user_id: "", page: 1 }));

    api.adminActivity.mockResolvedValue(page([]));
    fireEvent.change(screen.getByRole("spinbutton", { name: "User ID" }), { target: { value: "77" } });
    expect(await screen.findByText("No activity found")).toBeInTheDocument();
  });

  it("marks the selected tab for assistive technology", async () => {
    renderAdmin();
    expect(screen.getByRole("tab", { name: "Users" })).toHaveAttribute("aria-selected", "true");
    openTab("Activity");
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Users" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "admin-tab-activity");
  });
});

describe("admin route", () => {
  function renderRoute(value) {
    return render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={["/app/admin"]}>
          <Routes>
            <Route path="/app/admin" element={<AdminRoute><p>Admin page content</p></AdminRoute>} />
            <Route path="/app" element={<p>Dashboard</p>} />
            <Route path="/login" element={<p>Sign in</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
  }

  it("lets an admin in", () => {
    renderRoute({ user: ADMIN, checking: false });
    expect(screen.getByText("Admin page content")).toBeInTheDocument();
  });

  it("sends a normal user back to their dashboard", () => {
    renderRoute({ user: MEMBER, checking: false });
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Admin page content")).not.toBeInTheDocument();
  });

  it("sends a user with no role (an older saved session) back to their dashboard", () => {
    renderRoute({ user: { id: 5, email: "old@gmail.com" }, checking: false });
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("sends a signed-out visitor to sign in", () => {
    renderRoute({ user: null, checking: false });
    expect(screen.getByText("Sign in")).toBeInTheDocument();
  });

  it("shows nothing but a loader while the session is being checked", () => {
    renderRoute({ user: ADMIN, checking: true });
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(screen.queryByText("Admin page content")).not.toBeInTheDocument();
  });
});

describe("header admin link", () => {
  function renderHeader(value, path = "/app") {
    return render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[path]}>
          <AppHeader />
        </MemoryRouter>
      </AuthContext.Provider>
    );
  }

  it("is shown to admins, after the usual links, and marks the admin page as current", () => {
    renderHeader({ user: ADMIN }, "/app/admin");
    const link = screen.getByRole("link", { name: "Admin" });
    expect(link.getAttribute("href")).toMatch(/\/app\/admin$/);
    expect(link).toHaveAttribute("aria-current", "page");
    const labels = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link").map((a) => a.textContent);
    expect(labels).toEqual(["Dashboard", "Report", "Improve plan", "Daily challenge", "Practice", "Profile", "Admin"]);
  });

  it("is hidden from normal users", () => {
    renderHeader({ user: MEMBER });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("is hidden when the saved user has no role, and when nobody is signed in", () => {
    const { unmount } = renderHeader({ user: { email: "old@gmail.com" } });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
    unmount();
    renderHeader(null);
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });
});

describe("auth context exposes the role", () => {
  function Probe() {
    const { role, isAdmin, checking, user } = useAuth();
    return <p>{checking ? "checking" : `${user?.email || "nobody"} role=${role} admin=${isAdmin}`}</p>;
  }

  it("takes the role from the server's answer, not only from what was saved", async () => {
    authApi.getStoredUser.mockReturnValue({ ...ADMIN, role: "user" });   // saved before the promotion
    authApi.getToken.mockReturnValue("token");
    authApi.me.mockResolvedValue(ADMIN);
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText("ada@gmail.com role=admin admin=true")).toBeInTheDocument();
    expect(authApi.saveSession).toHaveBeenCalledWith("token", ADMIN);
  });

  it("reports a normal user and a signed-out visitor as not admin", async () => {
    authApi.getStoredUser.mockReturnValue(MEMBER);
    authApi.getToken.mockReturnValue("token");
    authApi.me.mockResolvedValue(MEMBER);
    const { unmount } = render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText("uma@gmail.com role=user admin=false")).toBeInTheDocument();
    unmount();

    authApi.getStoredUser.mockReturnValue(null);
    authApi.getToken.mockReturnValue(null);
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText("nobody role=null admin=false")).toBeInTheDocument();
  });
});
