/**
 * What an athlete typed in the sign-up form before opening the rules («Leggi ›»), kept in memory only (never in the
 * browser's storage) and given back once. One entry per race; emptied at sign-out, so the next person who logs in on
 * the same device never finds someone else's name or emergency contact.
 */
export const signupDrafts = new Map<string, unknown>();
export const clearSignupDrafts = () => signupDrafts.clear();
