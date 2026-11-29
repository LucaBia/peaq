import { supabase } from "@/integrations/supabase/client";

const origin = () => window.location.origin;

const lang = () => { try { return localStorage.getItem("peaq-lang") === "en" ? "en" : "it"; } catch { return "it"; } };
export type AuthErrorKey = "errCredentials" | "errNotConfirmed" | "errExists" | "errRate" | "errWeak" | "network";

export function mapAuthError(e: { message?: string; code?: string; status?: number } | null): AuthErrorKey {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`.toLowerCase();
  if (m.includes("not confirmed") || m.includes("email_not_confirmed")) return "errNotConfirmed";
  if (m.includes("invalid login") || m.includes("invalid_credentials")) return "errCredentials";
  // "email_exists" / "…has already been registered" is what a change of email answers when the address is taken.
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user_already_exists") || m.includes("email_exists")) return "errExists";
  if (m.includes("rate") || e?.status === 429) return "errRate";
  if (m.includes("weak") || m.includes("pwned")) return "errWeak";
  return "network";
}

export type OAuthProvider = "apple" | "google";

/** Social logins shown in the app. Listed in VITE_OAUTH_PROVIDERS (e.g. "apple,google") only once
 *  the provider is enabled in the Supabase project, so the live site never shows a broken button. */
export const oauthProviders: OAuthProvider[] = String(import.meta.env["VITE_OAUTH_PROVIDERS"] ?? "")
  .split(",").map((s) => s.trim().toLowerCase())
  .filter((s): s is OAuthProvider => s === "apple" || s === "google")
  .sort((a, b) => (a === "apple" ? -1 : b === "apple" ? 1 : 0));

export const authService = {
  /** Sign up or log in with Apple/Google: same call for both. Leaves the page; comes back on /confirm. */
  async signInWithProvider(provider: OAuthProvider) {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${origin()}/confirm?lang=${lang()}&via=oauth` } });
    if (error) throw error;
  },
  async signUp(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${origin()}/confirm?lang=${lang()}` } });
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
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origin()}/confirm?lang=${lang()}` } });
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
  async updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },
  async currentUser() {
    const { data } = await supabase.auth.getUser();
    return data.user;
  },
  /**
   * Logs out. The normal sign-out also closes the sessions on the other devices, but needs the server: without network
   * it answers an error and leaves this device logged in. Then the local one runs, which removes the session from this
   * device before asking anything. Never throws: who taps "Esci" is always out.
   */
  async signOut() {
    try { const { error } = await supabase.auth.signOut(); if (!error) return; } catch { /* same as an error: go local */ }
    try { await supabase.auth.signOut({ scope: "local" }); } catch { /* the session is removed before the request that can fail */ }
  },
};
