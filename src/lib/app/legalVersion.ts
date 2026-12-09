/**
 * The version of Terms and Privacy the athlete accepts: the date of the text, as `accept_legal` wants it (AAAA-MM-GG,
 * docs/sql/17). When the texts change, this date changes too, and whoever accepted an older one is asked again in the app.
 */
export const LEGAL_VERSION = "2026-12-08";

type SignupUser = { user_metadata?: Record<string, unknown> | null; app_metadata?: Record<string, unknown> | null } | null | undefined;

/**
 * The version of Terms and Privacy ticked at sign-up, as the account tells it. The email sign-up keeps it on the account
 * (`legal`, written by `authService.signUp`). Apple and Google have their box right before leaving, and come back to the
 * sign-up at once: the version of now. null when unknown, e.g. an account made by the old site, whose box was an older
 * text: the first step then saves nothing, and the Terms and Privacy screen of the app asks for the current version.
 */
export function legalAtSignup(user: SignupUser): string | null {
  const v = user?.user_metadata?.["legal"];
  if (typeof v === "string") return v;
  const provider = user?.app_metadata?.["provider"];
  return provider === "apple" || provider === "google" ? LEGAL_VERSION : null;
}
