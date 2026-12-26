/* The demo account: offered only when the server has one, and clearly marked. */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

vi.mock("../lib/api", () => ({ auth: { demoStatus: vi.fn() } }));

import { auth } from "../lib/api";
import TryDemo from "../components/TryDemo";
import DemoBanner from "../components/DemoBanner";
import { AuthContext } from "../context/authContextValue";

const demoLogin = vi.fn();
const logout = vi.fn();
function show(element, user = null) {
  return render(
    <AuthContext.Provider value={{ user, demoLogin, logout }}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={element} />
          <Route path="/app" element={<p>Dashboard</p>} />
          <Route path="/login" element={<p>Sign in page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}
beforeEach(() => vi.clearAllMocks());

describe("try the demo", () => {
  it("is not offered when the server has no demo, or does not answer", async () => {
    auth.demoStatus.mockResolvedValueOnce({ enabled: false }).mockRejectedValueOnce(new Error("x"));
    for (let i = 0; i < 2; i += 1) {
      const { unmount } = show(<TryDemo />);
      await waitFor(() => expect(auth.demoStatus).toHaveBeenCalledTimes(i + 1));
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("signs in and opens the dashboard", async () => {
    auth.demoStatus.mockResolvedValue({ enabled: true });
    demoLogin.mockResolvedValue({ is_demo: true });
    show(<TryDemo />);
    fireEvent.click(await screen.findByRole("button", { name: "Try the demo account" }));
    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
  });

  it("says why when it cannot", async () => {
    auth.demoStatus.mockResolvedValue({ enabled: true });
    demoLogin.mockRejectedValue(Object.assign(new Error("The demo account is not set up yet."), { status: 400 }));
    show(<TryDemo />);
    fireEvent.click(await screen.findByRole("button", { name: "Try the demo account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not set up yet");
  });
});

describe("the demo banner", () => {
  it("shows for the demo account only, and lets you leave", () => {
    const { unmount } = show(<DemoBanner />, { name: "Maya", is_demo: false });
    expect(screen.queryByText("Demo account (read-only)")).not.toBeInTheDocument();
    unmount();
    show(<DemoBanner />, { name: "Devi Sample", is_demo: true });
    expect(screen.getByText("Demo account (read-only)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Leave the demo" }));
    expect(logout).toHaveBeenCalled();
    expect(screen.getByText("Sign in page")).toBeInTheDocument();
  });
});
