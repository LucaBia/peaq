import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type T = Database["public"]["Tables"];
export type Profile = T["athlete_profiles"]["Row"];
export type Rating = T["athlete_ratings"]["Row"];
export type Progression = T["athlete_progression"]["Row"];
export type Performance = T["athlete_performance"]["Row"];
export type PrivateInfo = T["athlete_private"]["Row"];
export type DocumentRow = T["athlete_documents"]["Row"];
export type City = T["cities"]["Row"];
export type Discipline = "run" | "bike" | "both";
/** The notification switches. `new_followers` (docs/sql/17) is not in the generated types yet. */
export type NotifChoices = { new_events: boolean; lobby_opening: boolean; results: boolean; new_followers: boolean };

/** Error codes raised by our database functions. */
export function errorCode(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? "";
  const m = msg.match(/[a-z_]+/g)?.find((x) => KNOWN.has(x));
  return m ?? "network";
}
const KNOWN = new Set(["username_taken", "invalid_username", "underage", "username_locked", "taken", "reserved", "invalid_number", "already_assigned", "implausible_run", "implausible_bike", "invalid_run", "incomplete_profile", "profile_missing", "invalid_name", "invalid_contact", "invalid_phone"]);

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
      profile: ok(profile), priv: ok(priv), perf: ok(perf), ratings: ok(ratings) ?? [], progression: ok(prog),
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
  async savePersonal(v: { username: string; dob: string; gender: string; nationality: string; cityId: string }) {
    ok(await supabase.rpc("save_personal_info", { _username: v.username, _dob: v.dob, _gender: v.gender, _nationality: v.nationality, _city_id: v.cityId }));
  },
  async setDiscipline(d: Discipline) { ok(await supabase.rpc("set_discipline", { _discipline: d })); },
  async bibStatus(n: number) { return ok(await supabase.rpc("bib_status", { _number: n })) as "available" | "taken" | "reserved" | "invalid"; },
  async randomBib() { return ok(await supabase.rpc("random_available_bib")) as number; },
  async claimBib(n: number) { return ok(await supabase.rpc("claim_bib", { _number: n })) as number; },
  async savePerformance(runKm: number | null, runSec: number | null, wkg: number | null) {
    ok(await supabase.rpc("save_performance", { _run_distance_km: runKm as number, _run_time_seconds: runSec as number, _bike_wkg: wkg as number }));
  },
  async completeOnboarding() { ok(await supabase.rpc("complete_onboarding")); },
  async saveProgress(userId: string, step: number, draft: Record<string, unknown>) {
    ok(await supabase.from("onboarding_progress").upsert({ user_id: userId, current_step: step, draft: draft as never, updated_at: new Date().toISOString() }));
  },
  /** Called only once the athlete has ticked the consent box: the moment is saved with the document. */
  async uploadDocument(userId: string, v: { type: "medical_certificate" | "membership_card"; file?: File | null; expiresOn?: string; organization?: string; cardNumber?: string }) {
    let path: string | null = null;
    if (v.file) {
      const ext = v.file.name.split(".").pop()?.toLowerCase() ?? "pdf";
      path = `${userId}/${v.type}-${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("athlete-documents").upload(path, v.file, { contentType: v.file.type });
      if (up.error) throw up.error;
    }
    // consent_at (docs/sql/17): the athlete ticked the consent box to send it. Not in the generated types yet.
    const r = await supabase.from("athlete_documents").insert({
      user_id: userId, doc_type: v.type, storage_path: path, expires_on: v.expiresOn || null,
      organization: v.organization || null, card_number: v.cardNumber?.trim() || null, consent_at: new Date().toISOString(),
    } as never).select().single();
    if (r.error) { if (path) await supabase.storage.from("athlete-documents").remove([path]); throw r.error; }
    return r.data;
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
  /** `new_followers` (docs/sql/17) is on when nothing was saved yet, as in the database. */
  async loadNotifications(userId: string): Promise<NotifChoices> {
    const p = ok(await supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle()) as (Omit<NotifChoices, "new_followers"> & { new_followers?: boolean | null }) | null;
    if (!p) return { new_events: false, lobby_opening: false, results: false, new_followers: true };
    return { new_events: p.new_events, lobby_opening: p.lobby_opening, results: p.results, new_followers: p.new_followers ?? true };
  },
  /** Without `new_followers` (the sign-up step) the saved value stays as it is. */
  async saveNotifications(userId: string, p: Omit<NotifChoices, "new_followers"> & { new_followers?: boolean }) {
    ok(await supabase.from("notification_preferences").upsert({ user_id: userId, ...p, decided_at: new Date().toISOString() } as never));
  },
};
