import { PUBLIC_URL } from "@/lib/app/platform";
import { supabase } from "@/integrations/supabase/client";
import { eventsService, hasStarted, type SignupMode } from "@/lib/app/events";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import { CHALLENGES_OPEN, challengesService, type RejectReason } from "@/lib/app/challenges";

// Database functions of docs/sql/06, 07 and 12; their names are checked against the generated types.
// Those of docs/sql/17 (accept_legal) are not in the generated types yet: they go through a cast.
const fn = (name: DbFunction) => name;
const run = async (name: DbFunction, args?: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };

export type Details = { first_name: string | null; last_name: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null };
export type Privacy = { public_profile: boolean; show_in_rankings: boolean; accept_followers: boolean; photo_consent: boolean };
/**
 * A row of the bell. `kind` decides which columns are filled: "new_follower" has the actor (one row per follower),
 * "race_result" has the event (its results were published), "waitlist_offer" has the event where a spot was offered
 * to me for 12 hours (docs/sql/19), "new_stage" has nothing more (a new Stage was reached, docs/sql/23),
 * "lobby_open" has the event whose lobby just opened and "new_race" the event just opened for registration (docs/sql/37),
 * "membership_done" / "membership_rejected" neither (the PEAQ membership request was handled, docs/sql/31).
 * Other kinds can arrive before the app knows them.
 */
export type AppNotification = {
  id: string; kind: "new_follower" | "race_result" | "waitlist_offer" | "new_stage" | "event_message" | "membership_done" | "membership_rejected" | (string & {}); actor_id: string | null; actor_username: string | null;
  event_id: string | null; event_title: string | null; unread: boolean; created_at: string;
  /** Only for `event_message`: the text an admin wrote to the athletes of a race (docs/sql/25). */
  body?: string | null;
  /**
   * Only for the notices of a challenge (`challenge_…`, docs/sql/55), and only while the challenges are open: the
   * challenge and the text of the notice (PEAQ's reason, what changed, why it was cancelled).
   */
  challenge?: { id: string; title: string; starts_at: string; body: string | null; reason: RejectReason | null };
};

/** The phone rule of `save_details`: digits with the usual separators, an optional + in front, six digits at least; 30 characters is what the column holds. */
export const isPhone = (v: string) => /^\+?[0-9 ()./-]{6,30}$/.test(v.trim()) && v.trim().length <= 30 && v.replace(/[^0-9]/g, "").length >= 6;

/**
 * What `save_details` would refuse, checked before sending: first and last name go together, and so do the name and
 * the phone of the emergency contact (both filled or both empty). Returns the field to fix, or null.
 */
export function detailsProblem(d: { first: string; last: string; emName: string; emPhone: string }): "first" | "last" | "emName" | "emPhone" | "phone" | null {
  const [first, last, emName, emPhone] = [d.first, d.last, d.emName, d.emPhone].map((x) => x.trim() !== "");
  if (first !== last) return first ? "last" : "first";
  if (emName !== emPhone) return emName ? "emPhone" : "emName";
  return emPhone && !isPhone(d.emPhone) ? "phone" : null;
}

/** A race that stops «Elimina account» (docs/sql/35): one of mine, not started yet or with the date to be announced. */
export type DeleteBlockRace = { id: string; title: string; startsAt: string | null; status: string; signup: SignupMode };
/**
 * What stops the deletion of the account (docs/sql/35, decided by Giovanni on 9 Dec 2026): the races still to run where
 * I hold or wait for a spot, to cancel first with the usual rules, and a refund PEAQ still has to make (without the
 * account the staff would no longer know who to send it to).
 */
export type DeleteBlocks = { races: DeleteBlockRace[]; refund: boolean };
/** Registrations that stop the deletion: a spot held or being paid, the waiting list, an offered spot not run out. */
const DELETE_BLOCKING = new Set(["pending_payment", "confirmed", "checked_in", "waiting", "offered"]);
/** The refusal of delete_my_account and forget_my_documents (docs/sql/35), or null for any other error. */
export function deleteRefusal(e: unknown): "future_registrations" | "refund_pending" | null {
  const m = (e as { message?: string } | null)?.message ?? "";
  return /\bfuture_registrations\b/.test(m) ? "future_registrations" : /\brefund_pending\b/.test(m) ? "refund_pending" : null;
}

const INVITE_KEY = "peaq-invite";
const INVITE_DAYS = 30;
const CODE_RE = /^[a-z0-9]{6,12}$/;
export const isInviteCode = (code: string) => CODE_RE.test(code);

/** The invite code waiting in this browser with the time it was saved, or null. Older than 30 days it no longer counts and is thrown away. */
function waitingInvite(): { code: string; at: number } | null {
  const raw = localStorage.getItem(INVITE_KEY);
  if (!raw) return null;
  let saved: unknown = null;
  try { saved = JSON.parse(raw); } catch { /* a code saved before the date was added: plain text */ }
  if (!saved || typeof saved !== "object") {
    // Saved before the date was added, so a few days ago at most: it gets today's date and counts from now.
    if (!CODE_RE.test(raw)) { localStorage.removeItem(INVITE_KEY); return null; }
    const at = Date.now();
    localStorage.setItem(INVITE_KEY, JSON.stringify({ code: raw, at }));
    return { code: raw, at };
  }
  const { code, at } = saved as { code?: unknown; at?: unknown };
  if (typeof code === "string" && CODE_RE.test(code) && typeof at === "number" && Date.now() - at < INVITE_DAYS * 86_400_000) return { code, at };
  localStorage.removeItem(INVITE_KEY);
  return null;
}

/** The address people outside reach the app at: never this browser's own (localhost in development, a preview elsewhere). */

/**
 * The sign-up link of an invite code. The router reads the values of an address as JSON: an old code like "1e234567"
 * would become the number Infinity and be rewritten before the page opens. Those few go between quotes, which is the
 * router's own way to write "this is text"; the sign-up page takes the quotes off.
 */
export function inviteLink(code: string) {
  let plain = true;
  try { plain = String(JSON.parse(code)) === code; } catch { /* not JSON: stays as it is */ }
  return `${PUBLIC_URL}/signup?invite=${plain ? code : encodeURIComponent(JSON.stringify(code))}`;
}

export const accountService = {
  /**
   * Personal details from the sign-up and from Dati personali. The nationality is no longer asked (Giovanni, 2 Dec
   * 2026): null goes to the database, which accepts it from docs/sql/17.
   */
  async savePersonal(v: { username: string; dob: string; gender: string; cityId: string }) {
    await run("save_personal_info", { _username: v.username, _dob: v.dob, _gender: v.gender, _nationality: null, _city_id: v.cityId });
  },
  /**
   * The version of Terms and Privacy the athlete accepted last (docs/sql/17), or null if none. A failed read never asks the athlete anything.
   */
  async legalVersion(userId: string): Promise<string | null> {
    const { data, error } = await supabase.from("athlete_settings").select("legal_version").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return (data as { legal_version?: string | null } | null)?.legal_version ?? null;
  },
  /** Saves that the athlete accepts Terms and Privacy in this version, with the time (the profile must exist). */
  async acceptLegal(version: string) { await run("accept_legal" as DbFunction, { _version: version }); },
  /** Name and emergency contact: only the athlete and the admins can read them. */
  async details(): Promise<Details> { return (await rows<Details>(fn("my_details")))[0] ?? { first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null }; },
  async saveDetails(d: Details) { await run("save_details", { _first_name: d.first_name ?? "", _last_name: d.last_name ?? "", _emergency_name: d.emergency_contact_name ?? "", _emergency_phone: d.emergency_contact_phone ?? "" }); },
  /** The database enforces these: a hidden profile can't be opened or followed, and can stay out of the rankings. */
  async privacy(): Promise<Privacy> { return (await rows<Privacy>(fn("my_privacy")))[0] ?? { public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }; },
  /**
   * «Mostra la mia prossima gara» (docs/sql/31): on when nothing was saved. null when it can't be read (before script 31
   * the column is missing): the switch is then not shown.
   */
  async nextRaceShown(userId: string): Promise<boolean | null> {
    const { data, error } = await (supabase.from("athlete_settings").select("show_next_race" as "user_id").eq("user_id", userId).maybeSingle() as unknown as PromiseLike<{ data: { show_next_race?: boolean | null } | null; error: unknown }>);
    if (error) return null;
    return data?.show_next_race ?? true;
  },
  async setNextRaceShown(on: boolean) { await run("set_show_next_race" as DbFunction, { _on: on }); },
  /**
   * Whether the signed-in athlete is suspended (docs/sql/31), and since when; null when not. A failed read (or a database
   * without script 31) never blocks the app: it reads as not suspended.
   */
  async suspension(): Promise<{ since: string } | null> {
    const { data, error } = await rpc("my_suspension" as DbFunction);
    return error || !data ? null : (data as { since: string });
  },
  async savePrivacy(p: Privacy) { await run("save_privacy", { _public_profile: p.public_profile, _show_in_rankings: p.show_in_rankings, _accept_followers: p.accept_followers, _photo_consent: p.photo_consent }); },
  /**
   * What stops «Elimina account» (docs/sql/35), read with the services of «Le mie gare»: my published races not started
   * yet (the date to be announced too) where I hold or wait for a spot, and whether a refund is still to make. The
   * database decides the same way and also counts a race withdrawn from the panel, which the app can't read: that one
   * shows up only as the refusal of the deletion. Plain reads, so it works the same before docs/sql/35 is run.
   */
  async deleteBlocks(userId: string): Promise<DeleteBlocks> {
    const [events, mine, refunds] = await Promise.all([
      eventsService.listPublished(),
      eventsService.myEvents(userId),
      supabase.from("payments").select("id").eq("user_id", userId).eq("status", "to_refund").limit(1),
    ]);
    if (refunds.error) throw refunds.error;
    const races = events.filter((e) => DELETE_BLOCKING.has(mine[e.id] ?? "") && !hasStarted(e))
      .map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt, status: mine[e.id]!, signup: e.signup }));
    return { races, refund: (refunds.data ?? []).length > 0 };
  },
  /** The text of a message from PEAQ comes from its own function: without it (database before docs/sql/25) the list still loads. */
  async notifications(): Promise<AppNotification[]> {
    const [list, texts, notices] = await Promise.all([
      rows<AppNotification>(fn("my_notifications")), rows<{ id: string; body: string | null }>("my_event_messages" as DbFunction).catch(() => []),
      // The notices of the challenges (docs/sql/55), asked only while they are open (CHALLENGES_OPEN).
      CHALLENGES_OPEN ? challengesService.notices().catch(() => []) : Promise.resolve([]),
    ]);
    const body = new Map(texts.map((m) => [m.id, m.body]));
    const challenge = new Map(notices.map((c) => [c.id, c]));
    return list.flatMap((n): AppNotification[] => {
      // A notice of a challenge only with its challenge, and never while the challenges are closed (not even in the count of the bell).
      if (n.kind.startsWith("challenge_")) {
        const c = challenge.get(n.id);
        return c ? [{ ...n, challenge: { id: c.challenge_id, title: c.title, starts_at: c.starts_at, body: c.body, reason: c.reason } }] : [];
      }
      return [n.kind === "event_message" ? { ...n, body: body.get(n.id) ?? null } : n];
    });
  },
  async markNotificationsRead() { await run("mark_notifications_read"); },
  /**
   * The newest «Nuova Tappa» notice not read yet (docs/sql/23), or null. Read from the athlete's own notifications,
   * because the Stage reached is a column `my_notifications` doesn't give. Never an error: without it the Profile opens as usual.
   */
  async stageNotice(userId: string): Promise<{ id: string; stage: number; xp?: number; race?: string; alsoRead?: string[] } | null> {
    type Row = { id: string; stage: number | null; xp_gained?: number | null; event_id?: string | null };
    const read = (cols: string) => supabase.from("notifications").select(cols as "id").eq("user_id", userId).eq("kind", "new_stage").is("read_at", null).order("created_at", { ascending: false }).order("stage", { ascending: false }).limit(20) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
    // With the XP and the race that gave them (docs/sql/37); before that script the columns aren't there: read as before.
    let res = await read("id, stage, xp_gained, event_id");
    if (res.error) res = await read("id, stage");
    // Two Stages reached in the same publication have the same time: the highest one is shown, and «Grande!» marks
    // read also the lower ones still unread (controllo del 9 dicembre, P30).
    const n = res.error ? null : res.data?.[0];
    if (!n || !n.stage) return null;
    const out: { id: string; stage: number; xp?: number; race?: string; alsoRead?: string[] } = { id: n.id, stage: n.stage };
    const lower = (res.data ?? []).slice(1).filter((r) => r.stage != null && r.stage <= n.stage!).map((r) => r.id);
    if (lower.length) out.alsoRead = lower;
    if (n.xp_gained && n.xp_gained > 0) {
      out.xp = n.xp_gained;
      if (n.event_id) {
        // The race title comes from the public list of races; if it can't be read the notice shows the XP alone.
        const ev = await Promise.resolve(supabase.from("events").select("title").eq("id", n.event_id).maybeSingle()).catch(() => null);
        const title = ev && !ev.error ? (ev.data as { title: string } | null)?.title : null;
        if (title) out.race = title;
      }
    }
    return out;
  },
  /** Marks one notification as read (docs/sql/23); the others stay as they are. */
  async markNotificationRead(id: string) { await run("mark_notification_read" as DbFunction, { _id: id }); },
  /** The athlete's personal invite code, created the first time it is asked for. */
  async inviteCode(): Promise<string> { return (await run("my_invite_code")) as string; },
  /**
   * Remembers the code of a sign-up link, with today's date, until the new athlete has a profile. Not when someone is
   * already logged in here: the link is for who signs up, and the code would otherwise be used for the athlete who
   * only opened it.
   */
  async rememberInvite(code: string) {
    if (!CODE_RE.test(code)) return;
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) localStorage.setItem(INVITE_KEY, JSON.stringify({ code, at: Date.now() }));
    } catch { /* no storage here (private mode): the invite is lost, the sign-up goes on */ }
  },
  /**
   * Links the new athlete to who invited them, once. Silent: an invite must never block the app.
   * The code saved on the account at sign-up comes first: it also works when the confirmation email was opened in
   * another browser. The code waiting in this browser counts only for an account created after the link was opened
   * (ten minutes of margin for the phone's clock), so an older account that logs in here doesn't take a friend's invite.
   */
  async redeemInvite() {
    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) return;
      const doneKey = `${INVITE_KEY}-done-${user.id}`;
      const meta = user.user_metadata?.["invite_code"];
      const waiting = waitingInvite();
      const fromAccount = typeof meta === "string" && CODE_RE.test(meta) && !localStorage.getItem(doneKey) ? meta : null;
      const fromBrowser = waiting && Date.parse(user.created_at) >= waiting.at - 10 * 60_000 ? waiting.code : null;
      const code = fromAccount ?? fromBrowser;
      if (!code) return;
      // No error means the database has decided, yes or no (it answers false to who has already raced): the code is done.
      await run("accept_invite", { _code: code });
      localStorage.setItem(doneKey, "1");
      if (waiting && (fromBrowser || waiting.code === code)) localStorage.removeItem(INVITE_KEY);
    } catch { /* no storage or no connection: try again next time */ }
  },
};
