import { useContext, useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AuthContext } from "../context/authContextValue";
import { Drawer } from "../ui/Dialog";
import Icon from "../ui/Icon";
import { APP_NAV, ADMIN_NAV } from "./nav";

/*
 * The one header for every signed-in page.
 *
 *   Wide screens   logo, the navigation in the middle with the current page marked, and the
 *                  account menu on the right.
 *   Narrow screens a menu button that opens the same navigation in a drawer, the logo, and
 *                  the account menu. Nothing is hidden in a strip that has to be scrolled.
 *
 * The account menu (the round button with the user's initial) holds Profile, Admin for
 * admins, and Log out. Admins also get an Admin link in the navigation. Hiding it from
 * everyone else is a convenience; the server refuses non-admins anyway.
 */
const linkClass = ({ isActive }) =>
  `shrink-0 whitespace-nowrap rounded-pill px-4 py-1.5 font-display text-sm font-medium transition-colors duration-200 ${
    isActive ? "bg-ink text-paper" : "text-ink-soft hover:bg-line/50 hover:text-ink"}`;

const drawerLinkClass = ({ isActive }) =>
  `flex min-h-12 items-center justify-between rounded-control px-4 font-display text-base transition-colors duration-150 ${
    isActive ? "bg-ink font-medium text-paper" : "text-ink hover:bg-paper-dim"}`;

function AccountMenu({ user, isAdmin, onLogout }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const button = useRef(null);
  const menuId = useId();
  const initial = (user?.name || user?.email || "A").trim().charAt(0).toUpperCase() || "A";

  useEffect(() => {
    if (!open) return undefined;
    wrap.current?.querySelector('[role="menuitem"]')?.focus();
    const outside = (event) => { if (!wrap.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  function onKeyDown(event) {
    if (!open) return;
    if (event.key === "Escape") { setOpen(false); button.current?.focus(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const items = [...wrap.current.querySelectorAll('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  const item = "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm text-ink hover:bg-paper-dim";
  return (
    <div ref={wrap} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button} type="button" data-testid="user-avatar"
        aria-label="Your account" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        title="Profile, admin and log out"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-ink font-display text-sm font-medium text-paper transition-opacity duration-200 hover:opacity-85"
      >
        {initial}
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Your account"
             className="fade-in absolute right-0 top-full mt-2 w-64 rounded-card border border-line bg-surface p-2 shadow-3">
          <div className="border-b border-line px-3 pb-3 pt-2">
            <p className="truncate font-display text-sm font-medium text-ink">{user?.name || "Signed in"}</p>
            {user?.email && <p className="truncate font-mono text-xs text-ink-soft">{user.email}</p>}
          </div>
          <div className="pt-2">
            <Link role="menuitem" to="/app/profile" onClick={() => setOpen(false)} className={item}>
              <Icon name="user" className="h-4 w-4 text-ink-soft" /> Profile
            </Link>
            {isAdmin && (
              <Link role="menuitem" to="/app/admin" onClick={() => setOpen(false)} className={item}>
                <Icon name="shield" className="h-4 w-4 text-ink-soft" /> Administration
              </Link>
            )}
            <button role="menuitem" type="button" onClick={() => { setOpen(false); onLogout(); }} className={item}>
              <Icon name="logout" className="h-4 w-4 text-ink-soft" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppHeader() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = auth?.user;
  const isAdmin = user?.role === "admin";
  const items = isAdmin ? [...APP_NAV, ADMIN_NAV] : APP_NAV;
  const current = items.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)));

  // Going to another page closes the drawer.
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  function logout() {
    auth?.logout?.();
    navigate("/login");
  }

  return (
    <header
      style={{ zIndex: "var(--z-sticky)" }}
      className="sticky top-0 flex w-full items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur-md md:px-10"
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button" aria-label="Open the menu" aria-haspopup="dialog" aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-paper-dim lg:hidden"
        >
          <Icon name="menu" />
        </button>
        <Link
          to="/app" aria-label="SkillDNA.AI"
          className="flex shrink-0 items-baseline gap-2 font-display text-lg font-semibold tracking-tight text-ink transition-opacity hover:opacity-85"
        >
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-github align-baseline" aria-hidden="true" />
          <span>SkillDNA<span className="text-github-text">.AI</span></span>
        </Link>
        {/* On a narrow screen the navigation is in the drawer, so the header names the page you are on. */}
        {current && (
          <span data-testid="current-page" aria-hidden="true" className="ml-1 truncate border-l border-line pl-3 font-display text-sm text-ink-soft lg:hidden">
            {current.label}
          </span>
        )}
      </div>

      <nav aria-label="Main" className="hidden min-w-0 items-center justify-center gap-1 lg:flex xl:gap-4">
        {items.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>{item.label}</NavLink>
        ))}
      </nav>

      <div className="flex shrink-0 items-center justify-end">
        {user && <AccountMenu user={user} isAdmin={isAdmin} onLogout={logout} />}
      </div>

      <Drawer side="left" open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <nav aria-label="Menu">
          <ul className="space-y-1">
            {items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} onClick={() => setMenuOpen(false)} className={drawerLinkClass}>
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {isActive && <span className="font-mono text-[11px] uppercase tracking-widest opacity-80">You are here</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {user && (
          <div className="mt-6 border-t border-line pt-4">
            <p className="truncate px-4 font-display text-sm font-medium">{user.name || "Signed in"}</p>
            {user.email && <p className="truncate px-4 font-mono text-xs text-ink-soft">{user.email}</p>}
            <button type="button" onClick={() => { setMenuOpen(false); logout(); }}
                    className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-control px-4 text-left font-display text-base text-ink hover:bg-paper-dim">
              <Icon name="logout" className="h-5 w-5 text-ink-soft" /> Log out
            </button>
          </div>
        )}
      </Drawer>
    </header>
  );
}
