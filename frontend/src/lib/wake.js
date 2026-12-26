/*
 * The free server sleeps after a quiet spell and takes up to a minute to start again. Before the
 * first request (and again after a long pause, or after a failed one) we ask /health until it
 * answers, so the real request is sent once, to a server that is awake. Nothing is ever repeated
 * that could change data.
 *
 * phase: "idle"  nothing to show (not asked yet, or the server is awake)
 *        "waking" slow or failing: say so, with how far through the wait we are
 *        "failed" gave up: say so and offer Retry
 */
const SHOW_AFTER_MS = 3000;
export const GIVE_UP_AFTER_MS = 90000;
const ATTEMPT_TIMEOUT_MS = 15000;
const BACKOFF_MS = [1000, 2000, 4000, 8000];
// the host sleeps after 15 idle minutes, so check again a little before that
const STALE_AFTER_MS = 14 * 60 * 1000;
export const UNREACHABLE = "We could not reach the server. Check your connection and try again.";

let state = { phase: "idle", startedAt: 0 };
let awakeAt = 0;
let pending = null;
const listeners = new Set();

export const getWake = () => state;
export function subscribeWake(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function set(next) {
  state = next;
  listeners.forEach((listener) => listener());
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function healthy(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) return false;
    // a host's own "starting up" page can answer 200, so check it is our server speaking
    return (await res.json())?.status === "healthy";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function wake(url) {
  const startedAt = Date.now();
  const show = setTimeout(() => set({ phase: "waking", startedAt }), SHOW_AFTER_MS);
  try {
    for (let attempt = 0; ; attempt += 1) {
      if (await healthy(url)) {
        awakeAt = Date.now();
        set({ phase: "idle", startedAt: 0 });
        return;
      }
      // it answered and failed: that is already worth saying, without waiting
      set({ phase: "waking", startedAt });
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      if (Date.now() - startedAt + delay >= GIVE_UP_AFTER_MS) break;
      await sleep(delay);
    }
    set({ phase: "failed", startedAt });
    throw Object.assign(new Error(UNREACHABLE), { status: 503 });
  } finally {
    clearTimeout(show);
  }
}

/** Resolves once the server is known to be awake. Requests made meanwhile share one check. */
export function ensureAwake(baseUrl) {
  if (awakeAt && Date.now() - awakeAt < STALE_AFTER_MS) return Promise.resolve();
  pending ||= wake(`${baseUrl}/health`).finally(() => { pending = null; });
  return pending;
}

/** A request got through: the server is awake now. */
export function markAwake() {
  awakeAt = Date.now();
}

/** A request failed as a sleeping server's would: check again before the next one. */
export function markAsleep() {
  awakeAt = 0;
}

export function resetWake() {
  awakeAt = 0;
  pending = null;
  set({ phase: "idle", startedAt: 0 });
}
