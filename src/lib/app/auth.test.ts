import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { fn: string; args: unknown }[] = [];
const session: { user: { user_metadata: Record<string, unknown> } | null } = { user: null };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    signUp: async (args: unknown) => { calls.push({ fn: "signUp", args }); return { data: { user: { identities: [{}] } }, error: null }; },
    resend: async (args: unknown) => { calls.push({ fn: "resend", args }); return { error: null }; },
    getSession: async () => ({ data: { session: session.user ? { user: session.user } : null } }),
    updateUser: async (args: unknown) => { calls.push({ fn: "updateUser", args }); return { data: {}, error: null }; },
  } },
}));

import { authService, keepNextFromLink, peekNext, rememberNext, takeNext } from "./auth";
import { LEGAL_VERSION, legalAtSignup } from "./legalVersion";

const redirect = (i: number) => (calls[i]!.args as { options: { emailRedirectTo: string } }).options.emailRedirectTo;
const GARA = "/app/events/431dd231-6d5a-4d22-99e7-b68c03f0eb5f";

/**
 * Gara pilota: l'invito arriva su WhatsApp e l'email di conferma si apre spesso in un altro browser (Gmail, Mail).
 * La gara aperta prima della registrazione viaggia nel link dell'email, così alla fine si riapre lo stesso.
 */
describe("il link della gara viaggia nell'email di conferma", () => {
  beforeEach(() => { calls.length = 0; localStorage.clear(); });

  it("senza una pagina in attesa il link è quello di sempre", async () => {
    await authService.signUp("elena@example.com", "unaPasswordLunga1");
    expect(redirect(0)).toBe(`${window.location.origin}/confirm?lang=it`);
  });

  it("con la gara in attesa il link la porta con sé, e qui resta in attesa", async () => {
    rememberNext(GARA);
    await authService.signUp("elena@example.com", "unaPasswordLunga1");
    await authService.resendConfirmation("elena@example.com");
    const atteso = `${window.location.origin}/confirm?lang=it&next=${encodeURIComponent(GARA)}`;
    expect(redirect(0)).toBe(atteso);
    expect(redirect(1)).toBe(atteso);
    expect(peekNext()).toBe(GARA);
  });

  it("nell'altro browser la pagina di conferma tiene la gara per la fine della registrazione, una volta sola", () => {
    keepNextFromLink(`?lang=it&next=${encodeURIComponent(GARA)}`);
    expect(takeNext()).toBe(GARA);
    expect(takeNext()).toBeNull();
  });

  it("la registrazione salva la lingua sull'account, per l'email di conferma (docs/email)", async () => {
    localStorage.setItem("peaq-lang", "en");
    await authService.signUp("elena@example.com", "unaPasswordLunga1", "ABC123");
    // Anche la versione di Termini e Privacy della casella spuntata: la registrazione la salva solo se è ancora quella di adesso.
    expect((calls[0]!.args as { options: { data: unknown } }).options.data).toEqual({ lang: "en", legal: LEGAL_VERSION, invite_code: "ABC123" });
    calls.length = 0;
    localStorage.removeItem("peaq-lang");
    await authService.signUp("luca@example.com", "unaPasswordLunga1");
    expect((calls[0]!.args as { options: { data: unknown } }).options.data).toEqual({ lang: "it", legal: LEGAL_VERSION });
  });

  it("la lingua delle email segue quella dell'app: si scrive sull'account solo quando cambia", async () => {
    session.user = { user_metadata: { lang: "it" } };
    await authService.keepEmailLang();
    expect(calls).toEqual([]);
    localStorage.setItem("peaq-lang", "en");
    await authService.keepEmailLang();
    expect(calls).toEqual([{ fn: "updateUser", args: { data: { lang: "en" } } }]);
    session.user = null; calls.length = 0;
    await authService.keepEmailLang();
    expect(calls).toEqual([]);
  });

  it("la versione dei Termini spuntata alla registrazione: quella salvata sull'account, quella di adesso con Apple e Google, altrimenti non si sa", () => {
    expect(legalAtSignup({ user_metadata: { lang: "it", legal: LEGAL_VERSION }, app_metadata: { provider: "email" } })).toBe(LEGAL_VERSION);
    expect(legalAtSignup({ user_metadata: { legal: "2026-12-02" }, app_metadata: { provider: "email" } })).toBe("2026-12-02");
    // Un account fatto dal sito vecchio (main) non ha la versione: la casella era un testo più vecchio.
    expect(legalAtSignup({ user_metadata: {}, app_metadata: { provider: "email" } })).toBeNull();
    expect(legalAtSignup({ user_metadata: { full_name: "Elena" }, app_metadata: { provider: "google" } })).toBe(LEGAL_VERSION);
    expect(legalAtSignup(null)).toBeNull();
  });

  it("un indirizzo fuori dall'app, o il solo profilo, non viene tenuto", () => {
    keepNextFromLink(`?lang=it&next=${encodeURIComponent("https://esempio.com/app")}`);
    expect(peekNext()).toBeNull();
    keepNextFromLink("?lang=it&next=%2Fapp");
    expect(takeNext()).toBeNull();
  });
});
