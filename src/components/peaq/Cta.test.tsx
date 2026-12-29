import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({ Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className}>{children}</a> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } } }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function mainLink() {
  const { MainLink } = await import("./Cta");
  const { LangProvider } = await import("@/lib/i18n");
  render(<LangProvider><MainLink label="Crea il pettorale" className="x" /></LangProvider>);
  return screen.getByRole("link");
}

describe("pulsante principale del sito", () => {
  it("senza indirizzo dell'App Store porta alla registrazione, come oggi", async () => {
    vi.stubEnv("VITE_APP_STORE_URL", "");
    const a = await mainLink();
    expect(a.getAttribute("href")).toBe("/signup");
    expect(a.textContent).toBe("Crea il pettorale");
  });

  it("con l'indirizzo dell'App Store diventa «Scarica l'app» e porta allo store", async () => {
    vi.stubEnv("VITE_APP_STORE_URL", "https://apps.apple.com/it/app/peaq-race/id1234567890");
    const a = await mainLink();
    expect(a.getAttribute("href")).toBe("https://apps.apple.com/it/app/peaq-race/id1234567890");
    expect(a.textContent).toMatch(/Scarica l'app|Download the app/);
  });

  it("un indirizzo che non è dell'App Store viene ignorato", async () => {
    vi.stubEnv("VITE_APP_STORE_URL", "https://esempio.it/app");
    expect((await mainLink()).getAttribute("href")).toBe("/signup");
  });
});
