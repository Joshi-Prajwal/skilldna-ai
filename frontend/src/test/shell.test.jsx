/* The app shell (design step 4): the header on narrow and wide screens, the account menu, the helper button. */
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import AppHeader from "../layout/AppHeader";
import { AuthContext } from "../context/authContextValue";

const SRC = join(process.cwd(), "src");
const css = readFileSync(join(SRC, "index.css"), "utf8");
const USER = { id: 2, name: "Uma User", email: "uma@gmail.com", role: "user" };
const ADMIN = { id: 1, name: "Ada Admin", email: "ada@gmail.com", role: "admin" };

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderHeader(user = USER, path = "/app/plan", logout = vi.fn()) {
  render(
    <AuthContext.Provider value={{ user, logout }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<><AppHeader /><Where /></>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return logout;
}

const where = () => screen.getByTestId("where").textContent;

describe("header: narrow screens", () => {
  it("has a menu button, hidden on wide screens, and names the current page", () => {
    renderHeader();
    const button = screen.getByRole("button", { name: "Open the menu" });
    expect(button.className).toContain("lg:hidden");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("current-page")).toHaveTextContent("Improve plan");
    expect(screen.getByRole("navigation", { name: "Main" }).className).toContain("hidden");
    expect(screen.getByRole("navigation", { name: "Main" }).className).toContain("lg:flex");
  });

  it("the menu is a dialog listing every page, with the current one marked", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    const drawer = screen.getByRole("dialog", { name: "Menu" });
    expect(drawer).toHaveAttribute("aria-modal", "true");
    const links = within(within(drawer).getByRole("navigation", { name: "Menu" })).getAllByRole("link");
    expect(links.map((a) => a.textContent.replace("You are here", ""))).toEqual(
      ["Dashboard", "Report", "Improve plan", "Daily challenge", "Practice", "Profile"]);
    const current = links[2];
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveTextContent("You are here");
    expect(links[0]).not.toHaveAttribute("aria-current");
    expect(links.every((a) => a.className.includes("min-h-12"))).toBe(true); // comfortable to tap
    expect(drawer.contains(document.activeElement)).toBe(true);
  });

  it("choosing a page goes there and closes the menu", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Daily challenge" }));
    expect(where()).toBe("/app/daily");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("current-page")).toHaveTextContent("Daily challenge");
  });

  it("Escape closes the menu and returns focus to the menu button", () => {
    renderHeader();
    const button = screen.getByRole("button", { name: "Open the menu" });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("shows who is signed in and lets them log out from the menu", () => {
    const logout = renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    const drawer = screen.getByRole("dialog");
    expect(within(drawer).getByText("Uma User")).toBeInTheDocument();
    expect(within(drawer).getByText("uma@gmail.com")).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Log out" }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(where()).toBe("/login");
  });

  it("admins get the Admin page in the menu; nobody else does", () => {
    renderHeader(ADMIN, "/app/admin");
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    const admin = within(screen.getByRole("dialog")).getByRole("link", { name: /Admin/ });
    expect(admin).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("current-page")).toHaveTextContent("Admin");
  });

  it("a normal user's menu has no Admin page", () => {
    renderHeader(USER);
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    expect(within(screen.getByRole("dialog")).queryByRole("link", { name: /Admin/ })).not.toBeInTheDocument();
  });
});

describe("header: account menu", () => {
  it("is a menu button with the user's initial", () => {
    renderHeader();
    const button = screen.getByRole("button", { name: "Your account" });
    expect(button).toHaveTextContent("U");
    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("opens with the name, email, Profile and Log out, and focus on the first item", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    const menu = screen.getByRole("menu", { name: "Your account" });
    expect(screen.getByRole("button", { name: "Your account" })).toHaveAttribute("aria-expanded", "true");
    expect(within(menu).getByText("Uma User")).toBeInTheDocument();
    expect(within(menu).getByText("uma@gmail.com")).toBeInTheDocument();
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent.trim())).toEqual(["Profile", "Log out"]);
    expect(within(menu).getByRole("menuitem", { name: "Profile" })).toHaveFocus();
  });

  it("admins also get Administration", () => {
    renderHeader(ADMIN);
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent.trim())).toEqual(["Profile", "Administration", "Log out"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Administration" }));
    expect(where()).toBe("/app/admin");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("arrow keys move through the items and wrap", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    const menu = screen.getByRole("menu");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "Log out" })).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "Profile" })).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(screen.getByRole("menuitem", { name: "Log out" })).toHaveFocus();
    fireEvent.keyDown(menu, { key: "Home" });
    expect(screen.getByRole("menuitem", { name: "Profile" })).toHaveFocus();
  });

  it("closes on Escape (focus back on the button) and on a click outside", () => {
    renderHeader();
    const button = screen.getByRole("button", { name: "Your account" });
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.mouseDown(screen.getByTestId("where"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("Profile goes to the profile; Log out signs out and goes to sign in", () => {
    const logout = renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Profile" }));
    expect(where()).toBe("/app/profile");
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(where()).toBe("/login");
  });

  it("is not shown when nobody is signed in", () => {
    renderHeader(null, "/app/mock");
    expect(screen.queryByRole("button", { name: "Your account" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open the menu" })).toBeInTheDocument();
  });
});

describe("header: wide screens", () => {
  it("marks the current page in the navigation", () => {
    renderHeader(USER, "/app/daily");
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Daily challenge" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Daily challenge" }).className).toContain("bg-ink");
    expect(within(nav).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("the logo text passes contrast and the bar stays above the page", () => {
    renderHeader();
    const logo = screen.getByRole("link", { name: "SkillDNA.AI" });
    expect(logo.innerHTML).toContain("text-github-text");
    expect(logo.innerHTML).not.toContain("text-helix-teal");
    expect(screen.getByRole("banner").getAttribute("style")).toContain("var(--z-sticky)");
  });
});

describe("helper button", () => {
  const rule = (selector) => new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css)?.[1] || "";

  it("sits in the bottom-right corner on every screen size, clear of the phone's safe area", () => {
    const helpbot = rule("\\n\\.helpbot");
    expect(helpbot).toMatch(/position:\s*fixed/);
    expect(helpbot).toMatch(/right:\s*max\(1rem, env\(safe-area-inset-right\)\)/);
    expect(helpbot).toMatch(/bottom:\s*max\(1rem, env\(safe-area-inset-bottom\)\)/);
    expect(helpbot).not.toMatch(/left:/);
    const source = readFileSync(join(SRC, "components", "HelpBot.jsx"), "utf8");
    expect(source).not.toMatch(/left-5|md:left-auto/);
  });

  it("is above the page and below drawers, dialogs and toasts", () => {
    expect(rule("\\n\\.helpbot")).toMatch(/z-index:\s*var\(--z-fab\)/);
    const z = (name) => Number(new RegExp(`--z-${name}:\\s*(\\d+)`).exec(css)[1]);
    expect(z("sticky")).toBeLessThan(z("fab"));
    expect(z("fab")).toBeLessThan(z("drawer"));
    expect(z("fab")).toBeLessThan(z("modal"));
    expect(z("fab")).toBeLessThan(z("toast"));
  });

  it("every page leaves room to scroll its last line clear of the button, except during an exam", () => {
    expect(css).toMatch(/body:not\(\[data-focus-mode\]\) main\s*\{\s*padding-bottom:\s*6rem;/);
    expect(css).toMatch(/body\[data-focus-mode\] \.helpbot\s*\{\s*display:\s*none;/);
  });

  it("is smaller on a phone and uses the AA action colour", () => {
    const source = readFileSync(join(SRC, "components", "HelpBot.jsx"), "utf8");
    expect(source).toMatch(/h-12 w-12[^"]*md:h-14 md:w-14/);
    expect(source).toContain("bg-action text-on-action");
  });
});
