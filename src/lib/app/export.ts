import { supabase } from "@/integrations/supabase/client";
import { accountService } from "@/lib/app/account";
import { socialService } from "@/lib/app/social";

/**
 * «Scarica i miei dati» (Figma B4.11): a JSON file with what the app holds about the signed-in athlete, built in the
 * browser from what the athlete can already read (their own rows; the database lets nobody read someone else's).
 * The files of the documents are not in it: only their rows (type, status, dates).
 */
export type ExportFile = { app: "PEAQ Race"; exported_at: string; user_id: string; email: string | null; not_read: string[]; data: Record<string, unknown> };

/** Puts the parts together. A part that could not be read (an Error) is left out and named in `not_read`: never an empty list in its place. */
export function buildExport(userId: string, email: string | null, parts: Record<string, unknown>, now = new Date()): ExportFile {
  const data: Record<string, unknown> = {}, notRead: string[] = [];
  for (const [k, v] of Object.entries(parts)) { if (v instanceof Error) notRead.push(k); else data[k] = v ?? null; }
  return { app: "PEAQ Race", exported_at: now.toISOString(), user_id: userId, email, not_read: notRead, data };
}

/** "peaq-elenab-2026-12-07.json": only letters, digits, dots, dashes and underscores of the username. */
export const exportFileName = (username: string | null | undefined, now = new Date()) => `peaq-${(username ?? "").replace(/[^a-zA-Z0-9._-]/g, "") || "dati"}-${now.toISOString().slice(0, 10)}.json`;

/** The tables where the athlete reads their own rows by `user_id`: the part of the file is named after the table. */
const OWN = ["athlete_profiles", "athlete_private", "athlete_performance", "athlete_ratings", "athlete_progression", "athlete_documents", "athlete_settings",
  "notification_preferences", "registrations", "results", "rating_history", "payments", "race_credits", "invite_codes", "notifications", "membership_requests",
  "discount_redemptions", "club_members", "club_join_requests", "club_outing_participants"] as const;
/**
 * Own rows found by another column: the invites sent and the one received, and the posts written in a club. A post can
 * be read only while one is a member of its club and it is not hidden: the others are not in the file, and the page
 * says so (`acc.downloadDone`), as it does for the lobby chats and the reports, which an athlete can't read back.
 */
const BY = [["invites_sent", "invites", "inviter_id"], ["invited_by", "invites", "invited_user_id"], ["club_posts", "club_posts", "author_id"]] as const;
const PARTS = [...OWN.map((t) => [t, t, "user_id"] as const), ...BY];

export const exportService = {
  /** Reads every part, each on its own: one that fails doesn't stop the others. */
  async collect(userId: string, email: string | null): Promise<ExportFile> {
    const safe = async (fn: () => PromiseLike<unknown>) => { try { return await fn(); } catch (e) { return e instanceof Error ? e : new Error("not_read"); } };
    // The same query for every table: typed on one of them, since only the rows as they are go in the file.
    const own = (table: string, column: string) => safe(async () => {
      const { data, error } = await supabase.from(table as "athlete_ratings").select("*").eq(column as "user_id", userId);
      if (error) throw new Error(error.message);
      return data;
    });
    const names = (list: { username: string }[]) => list.map((a) => a.username);
    const [tables, details, following, followers, blocked] = await Promise.all([
      Promise.all(PARTS.map(([, table, column]) => own(table, column))), safe(() => accountService.details()),
      safe(async () => names(await socialService.following(userId))), safe(async () => names(await socialService.followers(userId))), safe(async () => names(await socialService.blocked())),
    ]);
    return buildExport(userId, email, { ...Object.fromEntries(PARTS.map(([key], i) => [key, tables[i]])), athlete_details: details, following, followers, blocked });
  },
  /** Hands the file to the browser, which saves it in the downloads. */
  download(file: ExportFile, name: string) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
