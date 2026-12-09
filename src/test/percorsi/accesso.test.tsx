import type { ComponentType } from "react";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { peekNext, rememberNext } from "@/lib/app/auth";
import { Route as RottaRegistrazione } from "@/routes/_authenticated/onboarding";
import { Route as RottaConferma } from "@/routes/confirm";
import { mostraPagina } from "@/test/aiuti";
import { azzeraDb, tabella } from "@/test/dbFinto";
import { azzeraRotta, rotta } from "@/test/routerFinto";

// Il database finto, più la sessione di chi ha già fatto l'accesso in questo browser (per la pagina di conferma).
const accesso = vi.hoisted(() => ({ sessione: null as unknown }));
vi.mock("@/integrations/supabase/client", async () => {
  const { supabase } = await import("@/test/dbFinto");
  return { supabase: { ...supabase, auth: { ...supabase.auth,
    getSession: async () => ({ data: { session: accesso.sessione } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
  } } };
});
vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

/**
 * Accesso: la pagina del link di conferma dell'email (routes/confirm.tsx) e la ripresa della registrazione
 * (routes/_authenticated/onboarding.tsx), con il database finto.
 */
const Conferma = RottaConferma.options.component as ComponentType, Registrazione = RottaRegistrazione.options.component as ComponentType;
const GARA = "/app/events/431dd231-6d5a-4d22-99e7-b68c03f0eb5f";
/** Il link dell'email aperto oltre l'ora di validità: Supabase rimanda con l'errore dopo il «#». */
const linkScaduto = () => window.history.replaceState({}, "", `/confirm?lang=it&next=${encodeURIComponent(GARA)}#error_code=otp_expired&error=access_denied`);

beforeEach(() => { azzeraDb(); azzeraRotta(); accesso.sessione = null; localStorage.clear(); });
afterEach(() => { window.history.replaceState({}, "", "/"); localStorage.clear(); });

describe("conferma dell'email · link scaduto", () => {
  it("tiene la gara del link: l'email mandata di nuovo da qui la porta con sé", async () => {
    linkScaduto();
    mostraPagina(<Conferma />);
    expect(await screen.findByRole("heading", { name: "Questo link è scaduto o è già stato usato." })).toBeTruthy();
    expect(peekNext()).toBe(GARA);
    expect(rotta.navigazioni).toEqual([]);
  });

  it("con l'accesso già fatto qui (il pulsante dell'email toccato due volte) la registrazione va avanti", async () => {
    linkScaduto();
    accesso.sessione = { user: { id: "io" } };
    mostraPagina(<Conferma />);
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/onboarding", replace: true }]));
    expect(screen.queryByText("Questo link è scaduto o è già stato usato.")).toBeNull();
  });
});

describe("registrazione · ripresa", () => {
  const profilo = (fatta: boolean) => ({ user_id: "io", username: "elenab", discipline: "run", bib_number: 236, city_id: null, onboarding_completed_at: fatta ? "2026-12-01T10:00:00Z" : null });

  it("a registrazione finita (passo 5 fatto) non riparte dal tutorial anche se era stata chiusa lì: apre l'app", async () => {
    tabella("athlete_profiles", [profilo(true)]);
    tabella("onboarding_progress", [{ user_id: "io", current_step: 7, draft: {} }]);
    mostraPagina(<Registrazione />);
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ to: "/app", replace: true }]));
    expect(screen.queryByRole("button", { name: "Non ora" })).toBeNull();
  });

  it("…oppure la gara aperta prima dell'accesso", async () => {
    rememberNext(GARA);
    tabella("athlete_profiles", [profilo(true)]);
    tabella("onboarding_progress", [{ user_id: "io", current_step: 8, draft: {} }]);
    mostraPagina(<Registrazione />);
    await waitFor(() => expect(rotta.navigazioni).toEqual([{ href: GARA, replace: true }]));
  });

  it("una registrazione non finita riprende dal passo dove era rimasta", async () => {
    tabella("athlete_profiles", [profilo(false)]);
    tabella("onboarding_progress", [{ user_id: "io", current_step: 4, draft: {} }]);
    mostraPagina(<Registrazione />);
    expect((await screen.findByRole("progressbar")).getAttribute("aria-label")).toBe("Passo 4 di 5");
    expect(rotta.navigazioni).toEqual([]);
  });
});
