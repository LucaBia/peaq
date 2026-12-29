import { supabase } from "@/integrations/supabase/client";
import { safeNext } from "@/lib/app/validation";
import { detectLang } from "@/lib/app/i18n";
import { LEGAL_VERSION } from "@/lib/app/legalVersion";
import { clearSignupDrafts } from "@/lib/app/signupDraft";
import { siteOrigin } from "@/lib/app/platform";
import { pushDevices } from "@/lib/app/push";

// The address written in the links of the emails and of the Apple and Google sign-in: the public site inside the iPhone app.
const origin = () => siteOrigin();

const lang = () => detectLang();
export type AuthErrorKey = "errCredentials" | "errNotConfirmed" | "errExists" | "errRate" | "errWeak" | "errSamePassword" | "errUnexpected" | "network";

export function mapAuthError(e: { message?: string; code?: string; status?: number; name?: string } | null): AuthErrorKey {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`.toLowerCase();
  if (m.includes("not confirmed") || m.includes("email_not_confirmed")) return "errNotConfirmed";
  if (m.includes("invalid login") || m.includes("invalid_credentials")) return "errCredentials";
  // "email_exists" / "…has already been registered" is what a change of email answers when the address is taken.
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user_already_exists") || m.includes("email_exists")) return "errExists";
  if (m.includes("rate") || e?.status === 429) return "errRate";
  if (m.includes("same_password") || m.includes("should be different")) return "errSamePassword";
  if (m.includes("weak") || m.includes("pwned")) return "errWeak";
  // Only a request that did not reach the server (or found it down) is a connection problem; any other refusal says so.
  if (!e || e.name === "AuthRetryableFetchError" || e.status === 0 || e instanceof TypeError || m.includes("fetch")) return "network";
  return "errUnexpected";
}

export type OAuthProvider = "apple" | "google";

/** Social logins shown in the app. Listed in VITE_OAUTH_PROVIDERS (e.g. "apple,google") only once
 *  the provider is enabled in the Supabase project, so the live site never shows a broken button. */
export const oauthProviders: OAuthProvider[] = String(import.meta.env["VITE_OAUTH_PROVIDERS"] ?? "")
  .split(",").map((s) => s.trim().toLowerCase())
  .filter((s): s is OAuthProvider => s === "apple" || s === "google")
  .sort((a, b) => (a === "apple" ? -1 : b === "apple" ? 1 : 0));

const NEXT_KEY = "peaq-next";
const NEXT_HOURS = 24;

/** The app page someone asked for before logging in (a race link, say): kept in this browser for a day. */
export function rememberNext(path: string) {
  if (!safeNext(path) || path === "/app") return;
  try { localStorage.setItem(NEXT_KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* no storage: the app opens on the profile */ }
}
/** The page waiting after login, left in place: null when there is none, it is older than a day or it is not an app page. */
export function peekNext(): string | null {
  try {
    const raw = localStorage.getItem(NEXT_KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    return typeof at === "number" && Date.now() - at < NEXT_HOURS * 3_600_000 ? safeNext(path) : null;
  } catch { return null; }
}
/** The page waiting after login, once (it is taken away). */
export function takeNext(): string | null {
  const next = peekNext();
  try { localStorage.removeItem(NEXT_KEY); } catch { /* no storage: nothing was kept */ }
  return next;
}
/**
 * The confirmation email is often opened in another browser (a race link from WhatsApp, the email in Gmail): the page
 * waiting rides along in the link of the email (`next`), and the confirmation page keeps it in the new browser.
 */
const confirmUrl = () => {
  const next = peekNext();
  return `${origin()}/confirm?lang=${lang()}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
};
/** On the confirmation page: keep the page that came with the email link (only an app page, as rememberNext checks). */
export function keepNextFromLink(search: string) {
  const next = new URLSearchParams(search).get("next");
  if (next) rememberNext(next);
}

export const authService = {
  /** Sign up or log in with Apple/Google: same call for both. Leaves the page; comes back on /confirm. */
  async signInWithProvider(provider: OAuthProvider) {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${origin()}/confirm?lang=${lang()}&via=oauth` } });
    if (error) throw error;
  },
  /** `invite`: the code of the sign-up link, kept on the new account so it counts even if the email is opened in another browser. */
  async signUp(email: string, password: string, invite?: string | null) {
    // `lang` picks the language of the access emails (docs/email): the confirmation one is written right after this call.
    // `legal`: the version of Terms and Privacy of the box ticked here, saved by the onboarding only if it is still the current one.
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: confirmUrl(), data: { lang: lang(), legal: LEGAL_VERSION, ...(invite ? { invite_code: invite } : {}) } } });
    if (error) throw error;
    // Supabase hides existing accounts by returning a user with no identities.
    if (data.user && data.user.identities?.length === 0) throw { code: "user_already_exists" };
    return data;
  },
  async signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  },
  async resendConfirmation(email: string) {
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: confirmUrl() } });
    if (error) throw error;
  },
  async requestReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${origin()}/reset-password?lang=${lang()}` });
    if (error) throw error;
  },
  /** Sends a confirmation link to the new address: the email changes only when it is opened. The link comes back to /confirm, as the sign-up one does. */
  async updateEmail(email: string) {
    const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${origin()}/confirm?lang=${lang()}` });
    if (error) throw error;
  },
  /**
   * The language of the access emails (docs/email) is kept on the account as `lang`: a password reset asked from the
   * login page then arrives in the language last used in the app (accounts made before, or with Apple and Google, get
   * it at their next visit). Written only when it changes; a failure is harmless (the email stays in Italian).
   */
  async keepEmailLang() {
    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      const l = lang();
      if (!user || user.user_metadata?.["lang"] === l) return;
      await supabase.auth.updateUser({ data: { lang: l } });
    } catch { /* no network or no session: tried again at the next visit */ }
  },
  async updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },
  /**
   * Logs out. The normal sign-out also closes the sessions on the other devices, but needs the server: without network
   * it answers an error and leaves this device logged in. Then the local one runs, which removes the session from this
   * device before asking anything. Never throws: who taps "Esci" is always out.
   */
  async signOut() {
    clearSignupDrafts();
    try { localStorage.removeItem(NEXT_KEY); } catch { /* no storage: nothing kept */ }
    // Inside the iPhone app: this phone stops receiving my notifications (does nothing on the website).
    await pushDevices.unregister();
    try { const { error } = await supabase.auth.signOut(); if (!error) return; } catch { /* same as an error: go local */ }
    try { await supabase.auth.signOut({ scope: "local" }); } catch { /* the session is removed before the request that can fail */ }
  },
};
