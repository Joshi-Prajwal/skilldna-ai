import { useEffect, useState, useSyncExternalStore } from "react";
import { getWake, subscribeWake, ensureAwake, resetWake, GIVE_UP_AFTER_MS } from "../lib/wake";
import { BASE_URL } from "../lib/api";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";

/*
 * A full-width bar at the foot of every page while the server is starting. It says what is
 * happening once (polite), moves a progress bar, and ends in an error with a Retry button.
 */
export default function WakeBanner({ reload = () => window.location.reload() }) {
  const { phase, startedAt } = useSyncExternalStore(subscribeWake, getWake);
  const [now, setNow] = useState(() => Date.now());

  // Ask as soon as the app opens, so the server is waking while the visitor reads.
  useEffect(() => { ensureAwake(BASE_URL).catch(() => {}); }, []);

  useEffect(() => {
    if (phase !== "waking") return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  // the helper button sits where this bar does
  useEffect(() => {
    document.body.toggleAttribute("data-waking", phase !== "idle");
    return () => document.body.removeAttribute("data-waking");
  }, [phase]);

  const retry = () => {
    resetWake();
    // whatever failed on this page is asked for again once the server answers
    ensureAwake(BASE_URL).then(reload).catch(() => {});
  };

  const percent = Math.min(95, Math.round(((now - startedAt) / GIVE_UP_AFTER_MS) * 100));

  return (
    <>
      {/* always in the page, so screen readers hear what is put into it */}
      <p className="sr-only" aria-live="polite">
        {phase === "waking" ? "Waking up the server, this can take up to a minute on the free plan." : ""}
        {phase === "failed" ? "The server did not answer. A Retry button is at the bottom of the page." : ""}
      </p>
      {phase !== "idle" && (
        <div role="region" aria-label="Server status"
             className="reveal fixed inset-x-0 bottom-0 border-t border-line bg-surface px-5 py-4 text-ink shadow-3"
             style={{ zIndex: "var(--z-toast)", paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
          <div className="mx-auto max-w-3xl">
            {phase === "waking" ? (
              <>
                <p className="flex items-start gap-3 text-sm font-medium">
                  <Spinner />
                  <span>Waking up the server, this can take up to a minute on the free plan.</span>
                </p>
                <div role="progressbar" aria-label="Waiting for the server" aria-valuemin={0} aria-valuemax={100}
                     aria-valuenow={Math.max(0, percent)} className="mt-3 h-1.5 overflow-hidden rounded-pill bg-line">
                  <div className="h-full rounded-pill bg-github transition-[width] duration-1000 ease-linear"
                       style={{ width: `${Math.max(3, percent)}%` }} />
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gap-text">The server did not answer. It may still be starting, or your connection may be down.</p>
                <Button variant="ink" size="sm" onClick={retry}>Retry</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
