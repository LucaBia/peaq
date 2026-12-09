import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// The language of the phone decides the first language (9 December): the tests are written in Italian, so the fake phone is Italian.
Object.defineProperty(window.navigator, "languages", { configurable: true, get: () => ["it-IT", "it"] });
Object.defineProperty(window.navigator, "language", { configurable: true, get: () => "it-IT" });
