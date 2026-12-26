/* Design item 3: sign in, register and the first-time set-up. */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("../lib/api", () => ({
  api: { profileGet: vi.fn(), getReport: vi.fn(), uploadResume: vi.fn(), analyzeGithub: vi.fn(), uploadLinkedin: vi.fn(), uploadCertificates: vi.fn() },
  auth: { getStoredUser: vi.fn(() => null), getToken: vi.fn(() => null) },
}));

import { api } from "../lib/api";
import Login from "../pages/Login";
import Onboarding from "../pages/Onboarding";
import { AuthContext } from "../context/authContextValue";
import { checkGmail, passwordChecks, passwordStrength } from "../lib/accountRules";
import { friendlyAuthError } from "../lib/authErrors";
import { destinationAfterSignIn, hasSeenOnboarding, markOnboardingSeen } from "../lib/onboarding";

const USER = { id: 7, name: "Maya Verma", email: "mayaverma@gmail.com" };
const login = vi.fn();
const register = vi.fn();

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
function renderAt(element, path = "/login") {
  return render(
    <AuthContext.Provider value={{ user: path === "/login" ? null : USER, login, register }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<>{element}<Where /></>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const where = () => screen.getByTestId("where").textContent;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  login.mockResolvedValue(USER);
  register.mockResolvedValue(USER);
  api.profileGet.mockResolvedValue({ documents: [] });
  api.getReport.mockResolvedValue({ source_scores: {} });
});

describe("sign in and register", () => {
  it("shows a field's problem once you leave it, not on the first keystroke", () => {
    renderAt(<Login />);
    type("Email", "may");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.blur(screen.getByLabelText("Email"));
    expect(screen.getByRole("alert")).toHaveTextContent(checkGmail("may").message);
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the problem as soon as a whole wrong address is typed", () => {
    renderAt(<Login />);
    type("Email", "someone@yahoo.com");
    expect(screen.getByRole("alert")).toHaveTextContent("Only Gmail addresses");
  });

  it("measures password strength by the same rules the server uses", () => {
    renderAt(<Login />);
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    type("Password", "abc");
    const meter = screen.getByRole("meter", { name: "Password strength" });
    expect(meter).toHaveAttribute("aria-valuetext", "Weak");
    expect(screen.getByRole("list", { name: "Password rules" })).toHaveTextContent("At least 8 characters: still needed");
    type("Password", "Str0ng!pass");
    expect(meter).toHaveAttribute("aria-valuetext", "Strong");
    expect(passwordStrength(passwordChecks("strong!pass", "")).label).toBe("Almost there");
  });

  it("keeps the submit button disabled until the form is valid", () => {
    renderAt(<Login />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    type("Email", "mayaverma@gmail.com");
    type("Password", "x");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("sends a new account to the set-up", async () => {
    renderAt(<Login />);
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    type("Name", "Maya Verma");
    type("Email", "mayaverma@gmail.com");
    type("Password", "Str0ng!pass");
    type("Confirm password", "Str0ng!pass");
    fireEvent.click(screen.getByRole("button", { name: "Create my profile" }));
    await waitFor(() => expect(where()).toBe("/app/onboarding"));
    expect(register).toHaveBeenCalledWith("Maya Verma", "mayaverma@gmail.com", "Str0ng!pass");
  });

  it("sends a first sign-in with nothing uploaded to the set-up, and others to the dashboard", async () => {
    expect(await destinationAfterSignIn(1, async () => ({ documents: [] }))).toBe("/app/onboarding");
    expect(await destinationAfterSignIn(1, async () => ({ documents: [{ id: 1 }] }))).toBe("/app");
    expect(await destinationAfterSignIn(1, async () => { throw new Error("offline"); })).toBe("/app");
    markOnboardingSeen(1);
    const load = vi.fn();
    expect(await destinationAfterSignIn(1, load)).toBe("/app");
    expect(load).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 401, message: "x" }, /Incorrect email or password\. Check both/],
    [{ status: 403, message: "x" }, /has been disabled/],
    [{ status: 429, message: "Too many failed sign-in attempts. Please wait and try again." }, /Too many failed sign-in attempts/],
    [{ status: 500, message: "Internal Server Error" }, /on our side/],
    [{ message: "Failed to fetch" }, /could not reach the server/i],
    [{ status: 400, message: "Password needs a number." }, /Password needs a number/],
  ])("explains %o in words", (error, expected) => {
    expect(friendlyAuthError(error, "login")).toMatch(expected);
  });

  it("shows the friendly message in the form", async () => {
    login.mockRejectedValue(Object.assign(new Error("Incorrect email or password."), { status: 401 }));
    renderAt(<Login />);
    type("Email", "mayaverma@gmail.com");
    type("Password", "wrong");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check both and try again.");
    expect(where()).toBe("/login");
  });
});

describe("set-up", () => {
  const open = () => renderAt(<Onboarding />, "/app/onboarding");

  it("walks the four sources, each skippable, and ends on the dashboard", async () => {
    open();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Start with your resume");
    for (const title of ["Add your GitHub", "Add your LinkedIn skills", "Add your certificates"]) {
      fireEvent.click(screen.getByRole("button", { name: "Skip this step" }));
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    }
    const steps = screen.getByRole("navigation", { name: "Evidence sources" });
    expect(within(steps).getAllByText("(skipped)", { exact: false })).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "See my dashboard" }));
    await waitFor(() => expect(where()).toBe("/app"));
  });

  it("can be skipped altogether, and is remembered as seen", () => {
    expect(hasSeenOnboarding(USER.id)).toBe(false);
    open();
    expect(screen.getByRole("link", { name: "Skip for now" })).toHaveAttribute("href", "/app");
    expect(hasSeenOnboarding(USER.id)).toBe(true);
  });

  it("fills the ring and ticks the step once a source counts", async () => {
    api.getReport.mockResolvedValueOnce({ source_scores: {} }).mockResolvedValue({ source_scores: { resume: 18 } });
    api.uploadResume.mockResolvedValue({ status: "processed", extracted_skills: [{}], original_filename: "cv.pdf" });
    open();
    expect(screen.getByRole("progressbar", { name: /0 of 4 sources added/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Resume file"), { target: { files: [new File(["x"], "cv.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByRole("progressbar", { name: /1 of 4 sources added/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("navigation", { name: "Evidence sources" })).toHaveTextContent("Resume (done)");
  });
});
