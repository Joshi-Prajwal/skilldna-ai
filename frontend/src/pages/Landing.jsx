import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import Helix from "../components/Helix";
import TryDemo from "../components/TryDemo";
import { scrollToSection } from "../components/landing/scrollToSection";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import { Drawer } from "../ui/Dialog";

// Below the fold: fetched after the hero is on screen.
const LandingSections = lazy(() => import("../components/landing/LandingSections"));

const LINKS = [["product", "Product"], ["how-it-works", "How it works"], ["faq", "FAQ"]];

function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-github" />
      <span>SkillDNA<span className="text-github-text">.AI</span></span>
    </span>
  );
}

export default function Landing() {
  const [menu, setMenu] = useState(false);
  // close the menu first: the page cannot scroll while it is open
  const go = (id) => {
    setMenu(false);
    setTimeout(() => scrollToSection(id), 0);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-paper font-body text-ink">
      <header className="band-dark sticky top-0 border-b border-line" style={{ zIndex: "var(--z-sticky)" }}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-10">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
            {LINKS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => scrollToSection(id)} className="rounded text-sm text-ink-soft hover:text-ink">
                {label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2 md:gap-4">
            <Link to="/login" className="hidden rounded text-sm text-ink-soft hover:text-ink md:inline">Sign in</Link>
            <Button as={Link} to="/app" variant="primary" size="sm" className="!min-h-11 md:!min-h-9">Get my SkillDNA</Button>
            <button type="button" aria-label="Menu" aria-haspopup="dialog" onClick={() => setMenu(true)}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-line md:hidden">
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>

      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu">
        <ul className="space-y-1">
          {LINKS.map(([id, label]) => (
            <li key={id}>
              <button type="button" onClick={() => go(id)} className="block min-h-11 w-full rounded-control px-3 text-left hover:bg-paper-dim">{label}</button>
            </li>
          ))}
          <li><Link to="/login" className="flex min-h-11 items-center rounded-control px-3 hover:bg-paper-dim">Sign in</Link></li>
        </ul>
      </Drawer>

      <main className="!pb-0">
        <section aria-labelledby="hero-title" className="band-dark px-5 pb-16 pt-14 text-center md:px-10 md:pt-24">
          <div className="mx-auto max-w-4xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-github-text sm:tracking-[0.2em]">Resume · GitHub · LinkedIn · Certificates</p>
            <h1 id="hero-title" className="mt-5 font-display text-5xl font-medium leading-[1.05] tracking-tight sm:text-6xl md:text-8xl">
              Your skills, <em className="font-accent">verified</em>.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg text-ink-soft">
              Upload what you have. SkillDNA checks each skill against a second source and shows you what holds up.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
              <Button as={Link} to="/app" variant="primary" size="lg">Get my SkillDNA</Button>
              <button type="button" onClick={() => scrollToSection("how-it-works")} className="min-h-11 rounded text-sm underline underline-offset-4">
                See how it works
              </button>
            </div>
            {/* the space is kept, so the picture below does not jump when the server answers */}
            <div className="mt-3 min-h-11"><TryDemo /></div>
          </div>
          <figure className="mx-auto mt-12 max-w-sm [&_svg]:h-64 md:[&_svg]:h-96">
            {/* the strands fade out at both ends instead of stopping in a point */}
            <div className="[mask-image:linear-gradient(transparent,black_12%,black_88%,transparent)]">
              <Helix variant="hero" height={400} width={320} spin speed={0.55} />
            </div>
            <figcaption className="mt-4 flex justify-center gap-6 font-mono text-[11px] text-ink-soft">
              <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-resume" />claimed</span>
              <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-github" />verified</span>
            </figcaption>
          </figure>
        </section>

        <Suspense fallback={<div role="status" aria-label="Loading the rest of the page" className="min-h-screen" />}>
          <LandingSections />
        </Suspense>
      </main>

      <footer className="border-t border-line px-5 pb-24 pt-8 md:px-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 text-xs text-ink-soft lg:flex-row lg:items-center lg:justify-between">
          <p>SkillDNA AI · A project from Basaveshwar Engineering College Bagalkote, DISE, 22UIS717P</p>
          <p>Built with FastAPI, React and Tesseract OCR · <a href="https://github.com/Joshi-Prajwal/skilldna-ai/issues" target="_blank" rel="noreferrer" className="rounded underline underline-offset-4">Report an issue</a></p>
        </div>
      </footer>
    </div>
  );
}
