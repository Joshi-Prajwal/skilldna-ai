/* The ui/ primitives and their states (docs/design/DESIGN_PLAN.md, section 4). */
import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import Accordion from "../ui/Accordion";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import DataTable from "../ui/DataTable";
import { Drawer, Modal } from "../ui/Dialog";
import EmptyState from "../ui/EmptyState";
import { Checkbox, PasswordField, SelectField, TextArea, TextField } from "../ui/Field";
import ProgressRing from "../ui/ProgressRing";
import ScoreGauge from "../ui/ScoreGauge";
import SourceCard from "../ui/SourceCard";
import SourceChip from "../ui/SourceChip";
import Stepper from "../ui/Stepper";
import Tabs, { TabPanel } from "../ui/Tabs";
import { ToastProvider } from "../ui/Toast";
import Tooltip from "../ui/Tooltip";
import { useToast } from "../ui/useToast";
import DesignGuide from "../pages/DesignGuide";
import { SOURCES, SOURCE_ORDER, sourceMeta } from "../lib/sources";
import { SOURCE_SERIES, seriesColor } from "../lib/chartTheme";

const ROOT = process.cwd();
const css = readFileSync(join(ROOT, "src", "index.css"), "utf8");

describe("Button", () => {
  it("primary has the pressable bottom edge and an AA face; other variants do not have the edge", () => {
    render(<><Button variant="primary">Go</Button><Button variant="ink">Ink</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Delete</Button></>);
    const primary = screen.getByRole("button", { name: "Go" });
    expect(primary.className).toContain("btn-edge");
    expect(primary.className).toContain("bg-action");
    expect(primary.className).toContain("text-on-action");
    for (const name of ["Ink", "Ghost", "Delete"]) expect(screen.getByRole("button", { name }).className).not.toContain("btn-edge");
    expect(screen.getByRole("button", { name: "Delete" }).className).toContain("bg-gap-text");
  });

  it("the edge is 4 px (3 px when small), presses down on click, and never moves the layout", () => {
    expect(css).toMatch(/\.btn-edge\s*\{[^}]*box-shadow:\s*0 4px 0 var\(--color-action-edge\)/);
    expect(css).toMatch(/\.btn-edge\.btn-sm\s*\{[^}]*box-shadow:\s*0 3px 0/);
    expect(css).toMatch(/\.btn-edge:active[^{]*\{[^}]*transform:\s*translateY\(3px\);[^}]*box-shadow:\s*0 1px 0/);
    expect(css).toMatch(/\.btn-edge:disabled\s*\{\s*box-shadow:\s*none/);
    render(<Button variant="primary" size="sm">Small</Button>);
    expect(screen.getByRole("button", { name: "Small" }).className).toContain("btn-sm");
  });

  it("has three sizes with touch-friendly heights", () => {
    render(<><Button size="sm">S</Button><Button size="md">M</Button><Button size="lg">L</Button></>);
    expect(screen.getByRole("button", { name: "S" }).className).toContain("min-h-9");
    expect(screen.getByRole("button", { name: "M" }).className).toContain("min-h-11");
    expect(screen.getByRole("button", { name: "L" }).className).toContain("min-h-13");
  });

  it("disabled cannot be clicked and is styled as plainly unavailable, not as loading", () => {
    const onClick = vi.fn();
    render(<Button variant="primary" disabled onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(button.className).toContain("disabled:bg-line");
    expect(button.className).toContain("disabled:text-ink-soft");
  });

  it("loading keeps the label, shows a spinner, says it is busy, and ignores clicks", () => {
    const onClick = vi.fn();
    render(<Button variant="primary" loading onClick={onClick}>Saving</Button>);
    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button.querySelector("svg.spin")).not.toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("can be a link", () => {
    render(<Button as="a" href="/x" variant="ghost">Link</Button>);
    const link = screen.getByRole("link", { name: "Link" });
    expect(link).toHaveAttribute("href", "/x");
    expect(link).not.toHaveAttribute("type");
  });
});

describe("Card and Badge", () => {
  it("card has a tone per source, keeps the older tone names, and can lift on hover", () => {
    const { container } = render(<><Card tone="linkedin">a</Card><Card tone="teal">b</Card><Card interactive>c</Card><Card tone="nonsense">d</Card></>);
    const [linkedin, teal, interactive, unknown] = container.querySelectorAll("section");
    expect(linkedin.className).toContain("bg-linkedin-soft");
    expect(teal.className).toContain("bg-github-soft");
    expect(interactive.className).toContain("hover:shadow-2");
    expect(unknown.className).toContain("bg-surface");
    for (const card of [linkedin, teal, interactive]) expect(card.className).toContain("rounded-card");
  });

  it("badge text uses the AA text shade of its colour", () => {
    render(<><Badge tone="gap">2 gaps</Badge><Badge tone="coral">old name</Badge><Badge tone="github">verified</Badge><Badge tone="certificate">cert</Badge></>);
    expect(screen.getByText("2 gaps").className).toContain("text-gap-text");
    expect(screen.getByText("old name").className).toContain("text-gap-text");
    expect(screen.getByText("verified").className).toContain("text-github-text");
    expect(screen.getByText("cert").className).toContain("text-certificate-text");
  });

  it("a locked badge shows a lock and muted text; an icon badge shows its icon", () => {
    render(<><Badge locked>Full picture</Badge><Badge tone="certificate" icon="flame">5 day streak</Badge></>);
    const locked = screen.getByText("Full picture");
    expect(locked.className).toContain("border-dashed");
    expect(locked.querySelector("svg")).not.toBeNull();
    expect(screen.getByText("5 day streak").querySelector("svg")).not.toBeNull();
  });
});

describe("SourceCard and SourceChip", () => {
  it("uses one colour, icon and name per source", () => {
    expect(SOURCE_ORDER).toEqual(["resume", "github", "linkedin", "certificate"]);
    expect(new Set(Object.values(SOURCES).map((s) => s.soft)).size).toBe(5);
    expect(sourceMeta("nonsense")).toBe(SOURCES.gap);
    expect(SOURCE_ORDER.reduce((sum, key) => sum + SOURCES[key].max, 0)).toBe(100);
  });

  it("empty: the round + button adds the source", () => {
    const onAdd = vi.fn();
    render(<SourceCard source="github" state="empty" onAdd={onAdd} />);
    const card = screen.getByRole("article", { name: "GitHub: Not added" });
    expect(card.className).toContain("bg-github-soft");
    fireEvent.click(within(card).getByRole("button", { name: "Add GitHub" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("loading: says what is happening and hides the button", () => {
    render(<SourceCard source="resume" state="loading" onAdd={() => {}} />);
    const card = screen.getByRole("article", { name: "Resume: Reading" });
    expect(card).toHaveAttribute("aria-busy", "true");
    expect(within(card).getByRole("status", { name: "Reading your resume" })).toBeInTheDocument();
    expect(within(card).queryByRole("button")).not.toBeInTheDocument();
  });

  it("counted: shows the points out of that source's maximum", () => {
    render(<SourceCard source="linkedin" state="counted" points={19.4} detail="5 skills read" onAdd={() => {}} />);
    const card = screen.getByRole("article", { name: "LinkedIn: Counted" });
    expect(card).toHaveTextContent("19.4 / 25 points");
    expect(card).toHaveTextContent("5 skills read");
    expect(within(card).getByRole("button", { name: "Add another LinkedIn" })).toBeInTheDocument();
  });

  it("not counted and error: the reason is in words, in the gap colour, with a way forward", () => {
    render(<><SourceCard source="certificate" state="not_counted" detail="The name on it is not yours." onAdd={() => {}} />
             <SourceCard source="resume" state="error" detail="This PDF is password-protected." onAdd={() => {}} /></>);
    expect(screen.getByText("The name on it is not yours.").className).toContain("text-gap-text");
    expect(screen.getByRole("article", { name: "Certificates: Not counted" })).toBeInTheDocument();
    const failed = screen.getByRole("article", { name: "Resume: Could not read" });
    expect(within(failed).getByRole("button", { name: "Try Resume again" })).toBeInTheDocument();
  });

  it("replaced, and a disabled + button", () => {
    render(<><SourceCard source="github" state="replaced" onAdd={() => {}} /><SourceCard source="linkedin" state="empty" onAdd={() => {}} disabled /></>);
    expect(screen.getByRole("article", { name: "GitHub: Replaced" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add LinkedIn" })).toBeDisabled();
  });

  it("chip names the source in words and says whether it backs the skill", () => {
    render(<><SourceChip source="resume" /><SourceChip source="github" active={false} /></>);
    expect(screen.getByText("Resume").closest("span")).toHaveTextContent("Resume: backs this skill");
    const off = screen.getByText("GitHub").closest("span");
    expect(off).toHaveTextContent("GitHub: not shown here");
    expect(off.className).toContain("text-ink-soft");
  });
});

describe("Tabs", () => {
  function Demo() {
    const [value, setValue] = useState("a");
    return (
      <>
        <Tabs id="t" label="Sections" value={value} onChange={setValue}
              tabs={[{ id: "a", label: "Alpha" }, { id: "b", label: "Bravo", disabled: true }, { id: "c", label: "Charlie" }]} />
        <TabPanel tabsId="t" value={value}>Panel {value}</TabPanel>
      </>
    );
  }

  it("marks the selected tab and ties it to its panel", () => {
    render(<Demo />);
    const alpha = screen.getByRole("tab", { name: "Alpha" });
    expect(alpha).toHaveAttribute("aria-selected", "true");
    expect(alpha).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Charlie" })).toHaveAttribute("tabindex", "-1");
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", alpha.id);
    expect(alpha).toHaveAttribute("aria-controls", panel.id);
  });

  it("arrow keys, Home and End move between tabs, skipping disabled ones and wrapping", () => {
    render(<Demo />);
    const list = screen.getByRole("tablist", { name: "Sections" });
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Charlie" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Charlie" })).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Panel c");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(list, { key: "End" });
    expect(screen.getByRole("tab", { name: "Charlie" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(list, { key: "Home" });
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Bravo" })).toBeDisabled();
  });

  it("has a pill variant", () => {
    render(<Tabs variant="pill" label="Audience" value="x" onChange={() => {}} tabs={[{ id: "x", label: "Students" }]} />);
    expect(screen.getByRole("tab", { name: "Students" }).className).toContain("rounded-pill");
  });
});

describe("Accordion", () => {
  const items = [{ id: "a", title: "First question", content: "First answer" }, { id: "b", title: "Second question", content: "Second answer" }];

  it("opens and closes a panel from a real button", () => {
    render(<Accordion items={items} />);
    const first = screen.getByRole("button", { name: "First question" });
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("First answer")).not.toBeVisible();
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "First question" })).toBeVisible();
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "false");
  });

  it("can keep several open, or only one", () => {
    const { unmount } = render(<Accordion items={items} defaultOpen={["a"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Second question" }));
    expect(screen.getByRole("button", { name: "First question" })).toHaveAttribute("aria-expanded", "true");
    unmount();
    render(<Accordion items={items} single defaultOpen={["a"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Second question" }));
    expect(screen.getByRole("button", { name: "First question" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Second question" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("Stepper", () => {
  const steps = [{ id: "a", label: "Format" }, { id: "b", label: "Role" }, { id: "c", label: "Agree" }];

  it("marks the current step and makes finished steps links back", () => {
    const onStepClick = vi.fn();
    render(<Stepper steps={steps} current={1} onStepClick={onStepClick} label="Exam set-up" />);
    const nav = screen.getByRole("navigation", { name: "Exam set-up" });
    expect(within(nav).getByText("Step 2 of 3")).toBeInTheDocument();
    const items = within(nav).getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]).not.toHaveAttribute("aria-current");
    fireEvent.click(within(nav).getByRole("button", { name: /Format/ }));
    expect(onStepClick).toHaveBeenCalledWith(0);
    expect(within(items[2]).queryByRole("button")).not.toBeInTheDocument();
    expect(items[0]).toHaveTextContent("(done)");
  });

  it("says in words when a step needs attention", () => {
    render(<Stepper steps={[steps[0], { ...steps[1], error: "Choose a role" }, steps[2]]} current={2} />);
    expect(screen.getByText(/needs attention: Choose a role/)).toBeInTheDocument();
  });
});

describe("Modal and Drawer", () => {
  function Demo({ Kind = Modal, ...props }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>Open</button>
        <button type="button">Outside</button>
        <Kind open={open} onClose={() => setOpen(false)} title="Delete this user?" description="This cannot be undone."
              footer={<><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="button">Delete</button></>} {...props}>
          <input aria-label="Reason" />
        </Kind>
      </>
    );
  }

  it("is a labelled modal dialog, and focus moves inside when it opens", () => {
    render(<Demo />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this user?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("keeps focus inside: Tab wraps from the last control to the first, and back", () => {
    render(<Demo />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog");
    const close = within(dialog).getByRole("button", { name: "Close" });
    const last = within(dialog).getByRole("button", { name: "Delete" });
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    screen.getByRole("button", { name: "Outside" }).focus();   // focus that escaped is pulled back in
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape, on the close button and on a click outside, and returns focus to the opener", () => {
    render(<Demo />);
    const opener = screen.getByRole("button", { name: "Open" });
    for (const closeIt of [
      () => fireEvent.keyDown(document, { key: "Escape" }),
      () => fireEvent.click(screen.getByRole("button", { name: "Close" })),
      () => fireEvent.click(screen.getByTestId("dialog-backdrop")),
    ]) {
      opener.focus();
      fireEvent.click(opener);
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      closeIt();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
      expect(document.body.style.overflow).toBe("");
    }
  });

  it("drawer is the same dialog, as a side panel or a bottom sheet", () => {
    render(<Demo Kind={Drawer} />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const drawer = screen.getByRole("dialog", { name: "Delete this user?" });
    expect(drawer.className).toContain("slide-up");
    expect(drawer.className).toContain("md:slide-in-right");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("a left drawer is for navigation", () => {
    render(<Drawer side="left" open onClose={() => {}} label="Menu"><a href="#x">Dashboard</a></Drawer>);
    expect(screen.getByRole("dialog", { name: "Menu" }).className).toContain("slide-in-left");
  });
});

describe("DataTable", () => {
  const columns = [
    { key: "name", header: "User", sortable: true, primary: true },
    { key: "role", header: "Role" },
    { key: "docs", header: "Documents", sortable: true, align: "right", render: (row) => `${row.docs} files` },
  ];
  const rows = [{ id: 1, name: "Asha", role: "admin", docs: 4 }, { id: 2, name: "Ben", role: "user", docs: 2 }];

  it("renders rows with a label on every cell, for the card layout on narrow screens", () => {
    render(<DataTable label="Users" columns={columns} rows={rows} />);
    const table = screen.getByRole("table", { name: "Users" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["User", "Role", "Documents"]);
    const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells.map((c) => c.textContent)).toEqual(["Asha", "admin", "4 files"]);
    expect(cells.map((c) => c.dataset.label)).toEqual(["User", "Role", "Documents"]);
    expect(cells[0]).toHaveAttribute("data-primary");
    expect(css).toMatch(/@media \(max-width: 1023px\)[\s\S]*\.data-table td::before\s*\{\s*content:\s*attr\(data-label\)/);
  });

  it("sortable headers are buttons that report the sort direction", () => {
    const onSort = vi.fn();
    render(<DataTable label="Users" columns={columns} rows={rows} sort={{ key: "name", order: "asc" }} onSort={onSort} />);
    const [user, role, docs] = screen.getAllByRole("columnheader");
    expect(user).toHaveAttribute("aria-sort", "ascending");
    expect(docs).toHaveAttribute("aria-sort", "none");
    expect(role).not.toHaveAttribute("aria-sort");
    fireEvent.click(within(docs).getByRole("button", { name: "Documents" }));
    expect(onSort).toHaveBeenCalledWith("docs");
    expect(within(role).queryByRole("button")).not.toBeInTheDocument();
  });

  it("loading: skeleton rows of the same shape, announced", () => {
    render(<DataTable label="Users" columns={columns} rows={[]} loading skeletonRows={3} />);
    expect(screen.getByRole("table", { name: "Users" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("empty and error states", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<DataTable label="Users" columns={columns} rows={[]} empty={{ title: "No users found", body: "Try another name." }} />);
    expect(screen.getByText("No users found")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    rerender(<DataTable label="Users" columns={columns} rows={rows} error="Server unavailable" onRetry={onRetry} />);
    expect(screen.getByText("Could not load this list")).toBeInTheDocument();
    expect(screen.getByText("Server unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("Input", () => {
  it("has a visible label tied to the field, and a hint tied to it for screen readers", () => {
    render(<TextField label="Name" hint="Use the name on your resume." placeholder="Your full name" />);
    const input = screen.getByLabelText("Name");
    expect(input).toHaveAccessibleDescription("Use the name on your resume.");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input.className).toContain("h-12");
  });

  it("error: written in words, announced, marked invalid, and replaces the hint", () => {
    render(<TextField label="Email" hint="A Gmail address." error="Enter a Gmail address." />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a Gmail address.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a Gmail address.");
    expect(screen.queryByText("A Gmail address.")).not.toBeInTheDocument();
    expect(input.className).toContain("border-gap");
  });

  it("loading and disabled", () => {
    render(<><TextField label="Username" loading /><TextField label="Locked" disabled defaultValue="x" /></>);
    expect(screen.getByRole("status", { name: "Checking" })).toBeInTheDocument();
    expect(screen.getByLabelText("Locked")).toBeDisabled();
  });

  it("password can be shown and hidden", () => {
    render(<PasswordField label="Password" defaultValue="secret" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  });

  it("select, textarea and checkbox are labelled the same way", () => {
    render(<>
      <SelectField label="Role" defaultValue="b"><option value="a">A</option><option value="b">B</option></SelectField>
      <TextArea label="Answer" error="Type an answer first." />
      <Checkbox label="Email me a reminder" hint="Off unless you turn it on." />
    </>);
    expect(screen.getByLabelText("Role")).toHaveValue("b");
    expect(screen.getByLabelText("Answer")).toHaveAttribute("aria-invalid", "true");
    const box = screen.getByRole("checkbox", { name: "Email me a reminder" });
    expect(box).toHaveAccessibleDescription("Off unless you turn it on.");
    fireEvent.click(box);
    expect(box).toBeChecked();
  });
});

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function Trigger() {
    const toast = useToast();
    return (<><button type="button" onClick={() => toast.show("Saved", "success")}>ok</button><button type="button" onClick={() => toast.show("Failed", "error")}>bad</button></>);
  }

  it("success goes away by itself; an error stays until dismissed", () => {
    render(<ToastProvider><Trigger /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "ok" }));
    fireEvent.click(screen.getByRole("button", { name: "bad" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");
    act(() => { vi.advanceTimersByTime(60000); });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("pauses while the pointer is on it", () => {
    render(<ToastProvider><Trigger /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "ok" }));
    fireEvent.mouseEnter(screen.getByRole("status"));
    act(() => { vi.advanceTimersByTime(10000); });
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByRole("status"));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("EmptyState, ProgressRing, ScoreGauge, Tooltip", () => {
  it("empty state has an error variant", () => {
    const { container } = render(<EmptyState tone="error" title="Could not load" body="Try again." />);
    expect(container.firstChild.className).toContain("border-gap");
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("progress ring reports its value, or that it is loading", () => {
    render(<><ProgressRing value={33} label="1 of 3 tasks" /><ProgressRing label="Reading your resume" /><ProgressRing value={140} /></>);
    const [third, clamped] = screen.getAllByRole("progressbar");
    expect(third).toHaveAttribute("aria-valuenow", "33");
    expect(third).toHaveAccessibleName("1 of 3 tasks");
    expect(clamped).toHaveAttribute("aria-valuenow", "100");
    const loading = screen.getByRole("status", { name: "Reading your resume" });
    expect(loading.querySelector("svg").getAttribute("class")).toContain("spin");
  });

  it("score gauge shows the API's numbers and one segment per source that earned points", () => {
    const { container } = render(<ScoreGauge score={49.2} tier="Developing" sources={{ resume: 18, github: 0, linkedin: 19.4, certificate: 11.8 }} />);
    const image = screen.getByRole("img");
    expect(image).toHaveAccessibleName("SkillDNA score 49.2 out of 100, Developing. Resume 18 of 30, GitHub 0 of 30, LinkedIn 19.4 of 25, Certificates 11.8 of 15.");
    expect(screen.getByText("49.2")).toBeInTheDocument();
    expect(screen.getByText("Developing")).toBeInTheDocument();
    expect(container.querySelectorAll("circle.ring-draw")).toHaveLength(3); // GitHub earned nothing
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent.replace(/\s+/g, " ").trim())).toEqual(
      ["Resume18 /of 30", "GitHub0 /of 30", "LinkedIn19.4 /of 25", "Certificates11.8 /of 15"]);
    expect(rows.every((row) => row.getAttribute("tabindex") === "0")).toBe(true);
  });

  it("focusing a row picks out its segment", () => {
    const { container } = render(<ScoreGauge score={40} sources={{ resume: 20, github: 20 }} />);
    fireEvent.focus(screen.getAllByRole("listitem")[0]);
    const [resume, github] = container.querySelectorAll("circle.ring-draw");
    expect(resume.getAttribute("opacity")).toBe("1");
    expect(github.getAttribute("opacity")).toBe("0.3");
    fireEvent.blur(screen.getAllByRole("listitem")[0]);
    expect(container.querySelectorAll("circle.ring-draw")[1].getAttribute("opacity")).toBe("1");
  });

  it("score gauge with no data shows an empty track and a prompt", () => {
    const { container } = render(<ScoreGauge score={null} sources={{}} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("No score yet");
    expect(screen.getByText("Add evidence to see your score")).toBeInTheDocument();
    expect(container.querySelectorAll("circle.ring-draw")).toHaveLength(0);
  });

  it("tooltip appears at once on focus, after a moment on hover, and hides on Escape", () => {
    vi.useFakeTimers();
    render(<Tooltip content="Two sources agree."><button type="button">Verified</button></Tooltip>);
    const button = screen.getByRole("button", { name: "Verified" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Two sources agree.");
    expect(button).toHaveAccessibleDescription("Two sources agree.");
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(button.parentElement);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(350); });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.mouseLeave(button.parentElement);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("chart theme and motion", () => {
  it("colours series by source, with tokens", () => {
    expect(Object.keys(SOURCE_SERIES)).toEqual(["resume", "github", "linkedin", "certificate", "gap"]);
    expect(seriesColor("linkedin")).toBe("var(--color-linkedin)");
    expect(seriesColor("unknown")).toBe("var(--color-ink-soft)");
  });

  it("arrival animations end in their final state and are instant with reduced motion", () => {
    for (const name of ["reveal", "fade-in", "slide-up", "grow-x", "ring-draw"]) {
      expect(css, name).toMatch(new RegExp(`\\.${name}\\s*\\{[^}]*\\bboth\\b`));
    }
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css)[1];
    expect(reduced).toMatch(/animation-duration:\s*0\.01ms !important/);
    expect(reduced).toMatch(/animation-delay:\s*0ms !important/);
    expect(reduced).toMatch(/animation-iteration-count:\s*1 !important/);
  });

  it("one focus ring everywhere, in the focus colour", () => {
    expect(css).toMatch(/:focus-visible\s*\{\s*outline:\s*2px solid var\(--color-focus\);\s*outline-offset:\s*2px/);
    expect(css).not.toMatch(/:focus-visible\s*\{[^}]*helix-teal/);
  });
});

describe("Framer Motion is gone", () => {
  it("is not a dependency and is not imported anywhere", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect({ ...pkg.dependencies, ...pkg.devDependencies }["framer-motion"]).toBeUndefined();
    const walk = (dir) => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : /\.jsx?$/.test(name) ? [path] : [];
    });
    const offenders = walk(join(ROOT, "src")).filter((path) => !/ui_primitives\.test\.jsx$/.test(path))
      .filter((path) => /from ["']framer-motion["']/.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("the style guide", () => {
  it("renders every component section without errors", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ToastProvider><MemoryRouter><DesignGuide /></MemoryRouter></ToastProvider>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Every component, every state");
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "Colour", "Type", "Button", "Card", "SourceCard and SourceChip", "Badge", "Tabs", "Accordion", "Stepper",
      "Modal and Drawer", "DataTable", "Input", "Toast", "Skeleton", "EmptyState", "ProgressRing", "ScoreGauge", "Tooltip", "Chart theme"]);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("opens a modal and a toast from its demo buttons", () => {
    render(<ToastProvider><MemoryRouter><DesignGuide /></MemoryRouter></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open modal" }));
    expect(screen.getByRole("dialog", { name: "Delete this user?" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Error" }));
    // the guide also shows field errors, which are alerts too
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toContain("That change did not go through.");
  });

  it("is a route, and is not linked from the app's navigation", () => {
    const appSource = readFileSync(join(ROOT, "src", "App.jsx"), "utf8");
    expect(appSource).toContain('path="/design"');
    const nav = readFileSync(join(ROOT, "src", "layout", "nav.js"), "utf8");
    expect(nav).not.toContain("/design");
  });
});
