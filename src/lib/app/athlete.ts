import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { rpc, type DbFunction } from "@/lib/app/rpc";

type T = Database["public"]["Tables"];
export type Profile = T["athlete_profiles"]["Row"];
export type Rating = T["athlete_ratings"]["Row"];
export type Progression = T["athlete_progression"]["Row"];
/** The weekly bands of «Non lo so» (docs/sql/23) are not in the generated types yet. */
export type Performance = T["athlete_performance"]["Row"] & { run_weekly_band?: number | null; bike_weekly_band?: number | null };
export type PrivateInfo = T["athlete_private"]["Row"];
/** `sport` (docs/sql/28): which medical certificate (run = athletics, bike = cycling); not in the generated types yet. */
export type DocumentRow = T["athlete_documents"]["Row"] & { sport?: "run" | "bike" | null };
export type City = T["cities"]["Row"];
export type Discipline = "run" | "bike" | "both";
/** The four switches added by docs/sql/23 (Figma B4.6): off until the athlete turns them on. */
export const NOTIF_EXTRA = ["rank_passes", "friends_signup", "weekly_summary", "news_offers"] as const;
/** The two switches added by docs/sql/28 (Figma B4.6: chat, club): off until the athlete turns them on, like those of 23. */
export const NOTIF_28 = ["chat_messages", "club_posts"] as const;
/** The switch added by docs/sql/37 («Nuove gare», Figma B4.6): on until the athlete turns it off, like in the database. */
export const NOTIF_37 = ["new_races"] as const;
type Extra = (typeof NOTIF_EXTRA)[number] | (typeof NOTIF_28)[number] | (typeof NOTIF_37)[number];
/** The notification switches. `new_followers` (docs/sql/17) and those of docs/sql/23 and 28 are not in the generated types yet. */
export type NotifChoices = { new_events: boolean; lobby_opening: boolean; results: boolean; new_followers: boolean } & Record<Extra, boolean>;

/** Error codes raised by our database functions. */
export function errorCode(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? "";
  const m = msg.match(/[a-z_]+/g)?.find((x) => KNOWN.has(x));
  return m ?? "network";
}
const KNOWN = new Set(["city_locked", "invalid_band", "blocked_word", "username_taken", "invalid_username", "underage", "username_locked", "taken", "reserved", "invalid_number", "already_assigned", "implausible_run", "implausible_bike", "invalid_run", "incomplete_profile", "profile_missing", "invalid_name", "invalid_contact", "invalid_phone"]);

/**
 * The city changes at most once every 6 months after the sign-up (docs/sql/31; the first change is free). From the last
 * change (`athlete_profiles.city_changed_at`, not in the generated types yet): the day it can change again, as
 * AAAA-MM-GG, or null when it can change now.
 */
export function cityLockedUntil(changedAt: string | null | undefined, now = Date.now()): string | null {
  if (!changedAt) return null;
  const d = new Date(changedAt);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCMonth(d.getUTCMonth() + 6);
  return d.getTime() > now ? d.toISOString().slice(0, 10) : null;
}
/** The day in the `city_locked` refusal of the database (its detail), when there is one. */
export const lockedDay = (e: unknown): string | null => {
  const d = String((e as { details?: unknown } | null)?.details ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
};

const ok = <D,>(r: { data: D; error: unknown }) => { if (r.error) throw r.error; return r.data; };

export const athleteService = {
  async loadAll(userId: string) {
    const [profile, priv, perf, ratings, prog, progress, docs] = await Promise.all([
      supabase.from("athlete_profiles").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("athlete_private").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("athlete_performance").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("athlete_ratings").select("*").eq("user_id", userId),
      supabase.from("athlete_progression").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("onboarding_progress").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("athlete_documents").select("*").eq("user_id", userId).order("created_at"),
    ]);
    return {
      profile: ok(profile), priv: ok(priv), perf: ok(perf) as Performance | null, ratings: ok(ratings) ?? [], progression: ok(prog),
      progress: ok(progress), documents: ok(docs) ?? [],
    };
  },
  async city(id: string | null) {
    if (!id) return null;
    return ok(await supabase.from("cities").select("*").eq("id", id).maybeSingle());
  },
  async searchCities(q: string) {
    let req = supabase.from("cities").select("*").order("name").limit(40);
    if (q.trim()) req = req.ilike("name", `%${q.trim()}%`);
    return ok(await req) ?? [];
  },
  async usernameAvailable(u: string) {
    return ok(await supabase.rpc("username_available", { _username: u })) as boolean;
  },
  async setDiscipline(d: Discipline) { ok(await supabase.rpc("set_discipline", { _discipline: d })); },
  async bibStatus(n: number) { return ok(await supabase.rpc("bib_status", { _number: n })) as "available" | "taken" | "reserved" | "invalid"; },
  async claimBib(n: number) { return ok(await supabase.rpc("claim_bib", { _number: n })) as number; },
  async savePerformance(runKm: number | null, runSec: number | null, wkg: number | null) {
    ok(await supabase.rpc("save_performance", { _run_distance_km: runKm as number, _run_time_seconds: runSec as number, _bike_wkg: wkg as number }));
  },
  /**
   * «Non lo so» (docs/sql/23): the km done in a week, as a band from 1 to 4 for each sport; null takes the answer away.
   * A time or W/kg saved with `savePerformance` counts more than the band.
   */
  async saveWeeklyVolume(runBand: number | null, bikeBand: number | null) {
    const { error } = await rpc("save_weekly_volume" as DbFunction, { _run_band: runBand, _bike_band: bikeBand });
    if (error) throw error;
  },
  async completeOnboarding() { ok(await supabase.rpc("complete_onboarding")); },
  async saveProgress(userId: string, step: number, draft: Record<string, unknown>) {
    ok(await supabase.from("onboarding_progress").upsert({ user_id: userId, current_step: step, draft: draft as never, updated_at: new Date().toISOString() }));
  },
  /** Called only once the athlete has ticked the consent box: the moment is saved with the document. */
  /**
   * `sport` (docs/sql/28) says which certificate it is: athletics for running, cycling for the bike. Until 28 is in the
   * database the column is missing: an athletics certificate is saved without it (no sport reads as athletics), a
   * cycling one is refused, so it never passes for the other.
   */
  async uploadDocument(userId: string, v: { type: "medical_certificate" | "membership_card"; sport?: "run" | "bike"; file?: File | null; expiresOn: string; organization?: string; cardNumber?: string }) {
    // The expiry is required for every document (decided by Giovanni on 9 December, P80): a row without it would never count.
    if (!v.expiresOn) throw new Error("expiry_required");
    let path: string | null = null;
    if (v.file) {
      const ext = v.file.name.split(".").pop()?.toLowerCase() ?? "pdf";
      path = `${userId}/${v.type}-${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("athlete-documents").upload(path, v.file, { contentType: v.file.type });
      if (up.error) throw up.error;
    }
    // consent_at (docs/sql/17): the athlete ticked the consent box to send it. Not in the generated types yet.
    const base = {
      user_id: userId, doc_type: v.type, storage_path: path, expires_on: v.expiresOn || null,
      organization: v.organization || null, card_number: v.cardNumber?.trim() || null, consent_at: new Date().toISOString(),
    };
    const sport = v.type === "medical_certificate" ? v.sport ?? "run" : null;
    let r = await supabase.from("athlete_documents").insert((sport ? { ...base, sport } : base) as never).select().single();
    if (r.error && sport === "run" && /sport/.test(r.error.message) && /column|schema cache/i.test(r.error.message)) r = await supabase.from("athlete_documents").insert(base as never).select().single();
    if (r.error) { if (path) await supabase.storage.from("athlete-documents").remove([path]); throw r.error; }
    return r.data as DocumentRow;
  },
  /**
   * Removes a document: the row first, and its file only once the row is really gone. The database lets an athlete
   * delete only a document still in review: when it refuses, the file must stay, or the row would point to nothing.
   * Can be called again after a failure: a row already deleted at the first try is not an error, the file goes now.
   */
  async removeDocument(doc: DocumentRow) {
    const gone = ok(await supabase.from("athlete_documents").delete().eq("id", doc.id).select("id")) ?? [];
    if (!gone.length && ok(await supabase.from("athlete_documents").select("id").eq("id", doc.id).maybeSingle())) throw new Error("document_not_removed");
    if (!doc.storage_path) return;
    // remove() answers { error } instead of throwing: unchecked, a certificate could stay in storage without anyone knowing.
    const { error } = await supabase.storage.from("athlete-documents").remove([doc.storage_path]);
    if (error) throw error;
  },
  /**
   * Deletes the signed-in athlete for good (docs/sql/06): first the document files, which only the Storage API can
   * remove, then rows and user in one database function. Race results stay, without a name.
   * The files can't come back, so they are touched only once the database is known to accept the deletion (it refuses
   * admins), and every step has to succeed: any failure throws and the account stays, to try again.
   */
  async deleteAccount(userId: string) {
    const roles = await supabase.from("user_roles").select("role").eq("user_id", userId);
    if (roles.error) throw roles.error;
    if ((roles.data ?? []).some((r) => r.role === "admin")) throw new Error("admin_cannot_delete");
    // A checked document's file can't be removed while its row exists (docs/sql/15): the rows go first (docs/sql/16).
    const forget = await supabase.rpc("forget_my_documents" as never);
    if (forget.error) throw forget.error;
    // The folder is listed instead of trusting the rows in cache: a file whose row was never saved must go too.
    // list() gives one page at a time and remove() can do nothing without an error (storage rules): the folder is read
    // again until it is empty, a few times at most.
    const bucket = supabase.storage.from("athlete-documents");
    for (let pass = 0; ; pass++) {
      const { data, error } = await bucket.list(userId, { limit: 100 });
      if (error) throw error;
      if (!data?.length) break;
      if (pass === 5) throw new Error("documents_not_removed");
      const rm = await bucket.remove(data.map((f) => `${userId}/${f.name}`));
      if (rm.error) throw rm.error;
    }
    const { error } = await supabase.rpc("delete_my_account");
    if (error) throw error;
  },
  /** `new_followers` (docs/sql/17) is on when nothing was saved yet, as in the database; those of docs/sql/23 and 28 are off. */
  async loadNotifications(userId: string): Promise<NotifChoices> {
    const p = ok(await supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle()) as Partial<Record<keyof NotifChoices, boolean | null>> | null;
    const extra = Object.fromEntries([...NOTIF_EXTRA, ...NOTIF_28].map((k) => [k, p?.[k] ?? false])) as Record<Extra, boolean>;
    extra.new_races = p?.new_races ?? true;
    if (!p) return { new_events: false, lobby_opening: false, results: false, new_followers: true, ...extra };
    return { new_events: !!p.new_events, lobby_opening: !!p.lobby_opening, results: !!p.results, new_followers: p.new_followers ?? true, ...extra };
  },
  /**
   * Without `new_followers` (the sign-up step) the saved value stays as it is. Until docs/sql/28 (or 23) is in the
   * database its switches can't be saved: the others are saved without them, and turning one of those on is an error.
   */
  async saveNotifications(userId: string, p: Pick<NotifChoices, "new_events" | "lobby_opening" | "results"> & Partial<NotifChoices>) {
    const row = (v: object) => ({ user_id: userId, ...v, decided_at: new Date().toISOString() }) as never;
    const missing = (e: { message: string }) => /column|schema cache/i.test(e.message);
    const without = (keys: readonly string[]) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.includes(k)));
    // Changing a switch the database doesn't know yet is an error: turning on the ones that are off by default,
    // turning off «Nuove gare» (on by default, docs/sql/37).
    const lost = (keys: readonly string[]) => keys.some((k) => p[k as keyof NotifChoices] === (k === "new_races" ? false : true));
    const first = await supabase.from("notification_preferences").upsert(row(p));
    if (!first.error) return;
    const tiers: (readonly string[])[] = [NOTIF_37, [...NOTIF_37, ...NOTIF_28], [...NOTIF_37, ...NOTIF_28, ...NOTIF_EXTRA]];
    if (!missing(first.error) || !tiers[2]!.some((k) => k in p)) throw first.error;
    // First without the newest switch (37), then also without those of 28 (the database may have 23 only), then of 23 too.
    for (const drop of tiers) {
      const r = await supabase.from("notification_preferences").upsert(row(without(drop)));
      if (!r.error) { if (lost(drop)) throw first.error; return; }
      if (!missing(r.error)) throw r.error;
    }
    throw first.error;
  },
};
