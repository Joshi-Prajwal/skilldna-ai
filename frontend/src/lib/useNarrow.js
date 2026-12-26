import { useSyncExternalStore } from "react";

// The width below which .data-table rows become cards (index.css).
const QUERY = "(max-width: 1023px)";

function subscribe(onChange) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener?.("change", onChange);
  return () => media?.removeEventListener?.("change", onChange);
}

export function useNarrow() {
  return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(QUERY).matches), () => false);
}
