/* The landing page: what it says, what it lets you do, and that it does not promise more than the app does. */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Landing from "../pages/Landing";
import HelixDemo from "../components/landing/HelixDemo";
import { noisyOr } from "../lib/evidence";

const open = async () => {
  render(<MemoryRouter><Landing /></MemoryRouter>);
  await screen.findByRole("table", {}, { timeout: 5000 });
};

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });

describe("the scoring demo", () => {
  it("uses the server's rule", () => {
    // the same values as backend/app/services/scoring_engine._noisy_or
    expect(noisyOr([])).toBe(0);
    expect(noisyOr([0.5])).toBe(50);
    expect(noisyOr([0.5, 0.7])).toBe(85);
    expect(noisyOr([0.5, 0.7, 0.4, 0.6])).toBe(96.4);
    expect(noisyOr([0.55, 0.45, 0.6])).toBe(90.1);
  });

  it("turns a claim into a verified skill as sources are added", () => {
    render(<HelixDemo />);
    expect(screen.getByText("Example")).toBeInTheDocument();
    expect(screen.getByText("A claim")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "GitHub" }));
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("(1 − (1 − 0.50) × (1 − 0.70)) × 100 = 85")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    fireEvent.click(screen.getByRole("button", { name: "GitHub" }));
    expect(screen.getByText("Not shown yet")).toBeInTheDocument();
  });
});

describe("the page", () => {
  it("has one headline and the sections in the planned order", async () => {
    await open();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your skills, verified.");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Skills hide in four places.",
      "One source is a claim. Two is evidence.",
      "See where every skill stands.",
      "What a second source changes.",
      "Built for where you are.",
      "What we keep, and who sees it.",
      "Questions people ask.",
      "Find out what your evidence says about you.",
    ]);
  });

  it("opens one source card at a time", async () => {
    await open();
    const button = screen.getByRole("button", { name: "More about GitHub" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/do not check that the username is yours/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More about Resume" }));
    expect(screen.queryByText(/do not check that the username is yours/)).not.toBeInTheDocument();
  });

  it("switches audiences, answers eight questions and states the limits", async () => {
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Placement cells" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("no batches or bulk invites yet");
    const faq = document.getElementById("faq");
    expect(within(faq).getAllByRole("button")).toHaveLength(8);
    fireEvent.click(within(faq).getByRole("button", { name: "Is it free?" }));
    expect(within(faq).getByText("Yes. There are no paid plans.")).toBeVisible();
    expect(screen.getByText(/no self-service delete yet/)).toBeInTheDocument();
  });

  it("labels the screenshot as sample data and describes it", async () => {
    await open();
    expect(screen.getByText("Sample data: a made-up demo account.")).toBeInTheDocument();
    for (const image of screen.getAllByRole("img", { name: /demo account/ })) {
      expect(image).toHaveAttribute("loading", "lazy");
    }
  });

  it("scrolls to a section without changing the route", async () => {
    await open();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: "FAQ" }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(document.getElementById("faq")).toHaveFocus();
  });

  it("has a menu for narrow screens that closes before scrolling", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(within(menu).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    fireEvent.click(within(menu).getByRole("button", { name: "How it works" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(document.getElementById("how-it-works")).toHaveFocus());
  });
});
