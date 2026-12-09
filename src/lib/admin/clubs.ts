import { supabase } from "@/integrations/supabase/client";
import { CLUB_LOGOS } from "@/lib/app/clubLogos";
import type { ClubColor, ClubEntry, ClubRole, ClubSport, ClubStatus, RankSport, ReportReason } from "@/lib/app/clubs";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Clubs in the admin panel (Figma F19, F19b), through the admin functions of docs/sql/22-club.sql. Every change asks
 * for a reason and is written in the activity log. The names are cast because the functions are newer than the
 * generated types.
 */
export type AdminClub = {
  club_id: string; name: string; slug: string | null; city: string | null; sport: ClubSport; entry_mode: ClubEntry; status: ClubStatus; created_at: string;
  captain_id: string | null; captain_username: string | null; members: number; score: number | null; rank: number | string | null; open_reports: number; pending_requests: number;
};
export type AdminClubMember = { user_id: string; username: string | null; bib: number | null; role: ClubRole; joined_at: string; run: number | null; bike: number | null };
export type AdminClubPost = { id: string; author: string | null; body: string; pinned: boolean; hidden: boolean; created_at: string; open_reports: number };
export type ContentReportStatus = "open" | "reviewed" | "dismissed";
export type AdminClubReport = { id: string; target_type: "club" | "club_post"; target_id: string; reason: ReportReason | null; details: string | null; status: ContentReportStatus; created_at: string; reporter: string | null };
export type AdminClubDetail = {
  id: string; name: string; slug: string | null; color: ClubColor; sport: ClubSport; entry_mode: ClubEntry; status: ClubStatus; city: string | null; created_at: string; created_by: string | null;
  instagram_url: string | null; strava_url: string | null; whatsapp_url: string | null; min_members: number; finish_points: number; pending_requests: number;
  members: AdminClubMember[]; posts: AdminClubPost[]; reports: AdminClubReport[];
  scores: { discipline: RankSport; best: number; finishes: number; score: number | null; rank: number | string | null }[];
  /** The logo in the «club-logos» folder, whatever the status of the club (docs/sql/48). Missing before that script. */
  logo_path?: string | null;
  /** The identity of the club (docs/sql/52): missing before that script. The cover is a «cover-…» file in the same folder as the logo. */
  description?: string | null; website_url?: string | null; cover_path?: string | null;
};
/** The files of a club's folder that are covers (docs/sql/52): the others are logos. */
const isCoverFile = (name: string) => name.startsWith("cover-");
/** Removes some files of the public bucket; false when one stayed (storage answers with the files it deleted). */
async function removeFiles(clubId: string, keep: (name: string) => boolean): Promise<boolean> {
  const bucket = supabase.storage.from(CLUB_LOGOS);
  const listed = await bucket.list(clubId).catch((e: unknown) => ({ data: null, error: e }));
  if (listed.error || !listed.data) return false;
  const paths = listed.data.filter((f) => keep(f.name)).map((f) => `${clubId}/${f.name}`);
  if (!paths.length) return true;
  const { data, error } = await bucket.remove(paths).catch((e: unknown) => ({ data: null, error: e }));
  return !error && (data?.length ?? 0) === paths.length;
}
/**
 * Does the club have a logo the admin can take off? Since docs/sql/48 the club itself says so, also when it is
 * suspended or closed; before that script only the list of the active clubs can (`listed`: the logo read from there).
 */
export const clubHasLogo = (c: Pick<AdminClubDetail, "logo_path">, listed: string | null): boolean => (c.logo_path === undefined ? !!listed : !!c.logo_path);

export type ClubFilter = "all" | "run" | "bike" | "under" | "reported" | "closed";
/** The filters of the list (Figma F19). «run» and «bike» include the clubs of both sports; «under» only looks at active clubs. */
export function filterClubs(list: AdminClub[], filter: ClubFilter, q: string, minMembers = 3): AdminClub[] {
  const s = q.trim().toLowerCase();
  return list.filter((c) =>
    (filter === "all" || (filter === "run" && c.sport !== "bike") || (filter === "bike" && c.sport !== "run") || (filter === "under" && c.status === "active" && c.members < minMembers)
      || (filter === "reported" && c.open_reports > 0) || (filter === "closed" && c.status !== "active"))
    && (!s || c.name.toLowerCase().includes(s) || (c.captain_username ?? "").toLowerCase().includes(s)));
}

/** A leading =, +, -, @, tab or carriage return would be read as a formula by a spreadsheet: keep it as text. */
const cell = (v: string | number | null) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
/** The list of clubs for Excel in Italian: «;» between the columns and a BOM in front. Nothing private: no members, no links. */
export function clubsCsv(list: AdminClub[], text: { sport: (s: ClubSport) => string; entry: (e: ClubEntry) => string; status: (s: ClubStatus) => string }): string {
  const head = ["club", "citta", "sport", "capitano", "membri", "punteggio", "ingresso", "stato", "segnalazioni_aperte", "creato_il"];
  const lines = list.map((c) => [c.name, c.city, text.sport(c.sport), c.captain_username, c.members, c.score, text.entry(c.entry_mode), text.status(c.status), c.open_reports, c.created_at].map(cell).join(";"));
  return `\uFEFF${[head.join(";"), ...lines].join("\r\n")}`;
}

const fn = (name: string) => name as DbFunction;
const run = async (name: string, args: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };

export const adminClubs = {
  list: (): Promise<AdminClub[]> => rows<AdminClub>(fn("admin_clubs")),
  /** null when the club doesn't exist. */
  async detail(clubId: string): Promise<AdminClubDetail | null> { return ((await run("admin_club_detail", { _club_id: clubId })) as AdminClubDetail | null) ?? null; },
  /** active = visible, hidden = suspended, closed = closed for good. Members keep ratings and XP. */
  async setStatus(clubId: string, status: ClubStatus, reason: string): Promise<void> { await run("admin_set_club_status", { _club_id: clubId, _status: status, _reason: reason }); },
  /**
   * Takes the logo off a club (docs/sql/39), with a reason, then removes the logos from the club's own folder of the
   * public bucket (not the cover, which lives in the same folder: docs/sql/52): the club has no logo any more, so every
   * logo left there is an old one, and whoever has its address stops seeing it. The folder is listed (the admin's
   * right to read it comes with docs/sql/43), so it works also when the logo could not be read before, and for a
   * suspended club. Returns false when a file is still there: the logo is off the club anyway, nothing is undone.
   */
  async removeLogo(clubId: string, reason: string): Promise<boolean> {
    await run("admin_remove_club_logo", { _club_id: clubId, _reason: reason });
    return removeFiles(clubId, (name) => !isCoverFile(name));
  },
  /** The same for the cover picture (docs/sql/52): off the club with a reason, then every cover file of its folder is removed. */
  async removeCover(clubId: string, reason: string): Promise<boolean> {
    await run("admin_remove_club_cover", { _club_id: clubId, _reason: reason });
    return removeFiles(clubId, isCoverFile);
  },
  async rename(clubId: string, name: string, reason: string): Promise<void> { await run("admin_rename_club", { _club_id: clubId, _name: name, _reason: reason }); },
  async setCaptain(clubId: string, userId: string, reason: string): Promise<void> { await run("admin_set_club_captain", { _club_id: clubId, _user_id: userId, _reason: reason }); },
  async hidePost(postId: string, hidden: boolean, reason: string): Promise<void> { await run("admin_set_club_post_hidden", { _post_id: postId, _hidden: hidden, _reason: reason }); },
  async reviewReport(id: string, status: ContentReportStatus): Promise<void> { await run("admin_review_content_report", { _id: id, _status: status }); },
  /** The outings of the club (docs/sql/26), newest first. Read only: they are the club's own business. */
  outings: (clubId: string): Promise<AdminClubOuting[]> => rows<AdminClubOuting>(fn("admin_club_outings"), { _club_id: clubId }),
};
export type AdminClubOuting = { id: string; title: string; starts_at: string; meeting_point: string; sport: RankSport; status: "scheduled" | "cancelled"; going: number; created_by: string | null; created_at: string };
