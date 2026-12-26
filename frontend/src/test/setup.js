import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach } from "vitest";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cleanup } from "@testing-library/react";

// jsdom has no matchMedia. GSAP's ScrollTrigger and the motion helpers need it.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}

afterEach(() => cleanup());

// ScrollTrigger keeps a 250 ms interval running once registered. If it ticks after a test
// file's jsdom is torn down it throws "requestAnimationFrame is not defined", and the run
// fails at random. Stop it when each file finishes.
afterAll(() => {
  try {
    ScrollTrigger.disable();
  } catch {
    // never registered in this file: there is nothing to stop
  }
});
