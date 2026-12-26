/* The wake-up screen for a free server that has gone to sleep. */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import WakeBanner from "../components/WakeBanner";
import { api, auth } from "../lib/api";
import { ensureAwake, getWake, resetWake, UNREACHABLE } from "../lib/wake";
import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../context/useAuth";

const json = (body, status = 200) => ({ ok: status < 400, status, statusText: "", json: async () => body });
const healthy = () => json({ status: "healthy" });
const calls = (part) => fetch.mock.calls.filter(([url]) => String(url).includes(part));
const tick = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn());
  localStorage.clear();
  resetWake();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("waking the server", () => {
  it("shows nothing when the server answers quickly", async () => {
    fetch.mockResolvedValue(healthy());
    render(<WakeBanner />);
    await tick(5000);
    expect(screen.queryByRole("region", { name: "Server status" })).not.toBeInTheDocument();
    expect(calls("/health")).toHaveLength(1);
  });

  it("says it is waking after three seconds, with progress, and goes away when it answers", async () => {
    let answer;
    fetch.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    render(<WakeBanner />);
    await tick(2900);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    await tick(200);
    expect(screen.getByRole("progressbar", { name: "Waiting for the server" })).toBeInTheDocument();
    expect(document.querySelector("[aria-live=polite]")).toHaveTextContent("up to a minute on the free plan");
    expect(document.body).toHaveAttribute("data-waking");
    await act(async () => answer(healthy()));
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(document.body).not.toHaveAttribute("data-waking");
  });

  it.each([502, 503])("says so at once on a %s and keeps trying, waiting longer each time", async (status) => {
    fetch.mockResolvedValue(json({}, status));
    render(<WakeBanner />);
    await tick(0);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    await tick(1000);
    expect(calls("/health")).toHaveLength(2);
    await tick(1900);
    expect(calls("/health")).toHaveLength(2);
    await tick(100);
    expect(calls("/health")).toHaveLength(3);
  });

  it("does not trust a 200 that is not our server", async () => {
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => { throw new SyntaxError("<html>"); } });
    render(<WakeBanner />);
    await tick(0);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("gives up after about 90 seconds and offers Retry, which reloads once it answers", async () => {
    const reload = vi.fn();
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<WakeBanner reload={reload} />);
    await tick(91000);
    expect(getWake().phase).toBe("failed");
    fetch.mockResolvedValue(healthy());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry" })));
    await tick(0);
    expect(reload).toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "Server status" })).not.toBeInTheDocument();
  });
});

describe("requests while the server sleeps", () => {
  it("waits for the server, then sends a sign-in exactly once", async () => {
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(healthy())
      .mockResolvedValueOnce(json({ token: "t", user: {} }));
    const result = auth.login("mayaverma@gmail.com", "x");
    await tick(1000);
    await expect(result).resolves.toEqual({ token: "t", user: {} });
    expect(calls("/auth/login")).toHaveLength(1);
  });

  it("never repeats a write that failed, but does repeat a read", async () => {
    fetch.mockImplementation(async (url) => (String(url).includes("/health") ? healthy() : json({ detail: "x" }, 503)));
    await expect(auth.login("mayaverma@gmail.com", "x")).rejects.toMatchObject({ status: 503 });
    expect(calls("/auth/login")).toHaveLength(1);
    await expect(api.profileGet()).rejects.toMatchObject({ status: 503 });
    expect(calls("/profile")).toHaveLength(2);
  });

  it("fails with words a person can use when the server never wakes", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = expect(ensureAwake("")).rejects.toThrow(UNREACHABLE);
    await tick(91000);
    await result;
  });

  it("keeps a saved sign-in when the server cannot be reached", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    auth.saveSession("token", { id: 1, name: "Maya Verma" });
    function Who() {
      const { user, checking } = useAuth();
      return <p>{checking ? "checking" : user?.name || "signed out"}</p>;
    }
    render(<AuthProvider><Who /></AuthProvider>);
    await tick(91000);
    expect(screen.getByText("Maya Verma")).toBeInTheDocument();
    expect(auth.getToken()).toBe("token");
  });
});
