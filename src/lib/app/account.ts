import { supabase } from "@/integrations/supabase/client";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

// Database functions of docs/sql/06 and 07: not in the generated types.ts yet, hence the cast. Drop it after regenerating.
const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };

export type Details = { first_name: string | null; last_name: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null };
export type Privacy = { public_profile: boolean; show_in_rankings: boolean; accept_followers: boolean; photo_consent: boolean };
/**
 * A row of the bell. `kind` decides which columns are filled: "new_follower" has the actor (one row per follower),
 * "race_result" has the event (its results were published). Other kinds can arrive before the app knows them.
 */
export type AppNotification = {
  id: string; kind: "new_follower" | "race_result" | (string & {}); actor_id: string | null; actor_username: string | null;
  event_id: string | null; event_title: string | null; unread: boolean; created_at: string;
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

const INVITE_KEY = "peaq-invite";
const INVITE_DAYS = 30;
const CODE_RE = /^[a-z0-9]{6,12}$/;

/** The invite code waiting in this browser, or null. Older than 30 days it no longer counts and is thrown away. */
function waitingInvite(): string | null {
  const raw = localStorage.getItem(INVITE_KEY);
  if (!raw) return null;
  let saved: unknown = null;
  try { saved = JSON.parse(raw); } catch { /* a code saved before the date was added: plain text */ }
  if (!saved || typeof saved !== "object") {
    // Saved before the date was added, so a few days ago at most: it gets today's date and counts from now.
    if (!CODE_RE.test(raw)) { localStorage.removeItem(INVITE_KEY); return null; }
    localStorage.setItem(INVITE_KEY, JSON.stringify({ code: raw, at: Date.now() }));
    return raw;
  }
  const { code, at } = saved as { code?: unknown; at?: unknown };
  if (typeof code === "string" && CODE_RE.test(code) && typeof at === "number" && Date.now() - at < INVITE_DAYS * 86_400_000) return code;
  localStorage.removeItem(INVITE_KEY);
  return null;
}

/** The address people outside reach the app at: never this browser's own (localhost in development, a preview elsewhere). */
const PUBLIC_URL = (() => { const v = String(import.meta.env["VITE_PUBLIC_URL"] ?? "").trim().replace(/\/+$/, ""); return /^https:\/\/[^/]/.test(v) ? v : "https://peaqrace.com"; })();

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
  /** Name and emergency contact: only the athlete and the admins can read them. */
  async details(): Promise<Details> { return (await rows<Details>(fn("my_details")))[0] ?? { first_name: null, last_name: null, emergency_contact_name: null, emergency_contact_phone: null }; },
  async saveDetails(d: Details) { await run("save_details", { _first_name: d.first_name ?? "", _last_name: d.last_name ?? "", _emergency_name: d.emergency_contact_name ?? "", _emergency_phone: d.emergency_contact_phone ?? "" }); },
  /** The database enforces these: a hidden profile can't be opened or followed, and can stay out of the rankings. */
  async privacy(): Promise<Privacy> { return (await rows<Privacy>(fn("my_privacy")))[0] ?? { public_profile: true, show_in_rankings: true, accept_followers: true, photo_consent: false }; },
  async savePrivacy(p: Privacy) { await run("save_privacy", { _public_profile: p.public_profile, _show_in_rankings: p.show_in_rankings, _accept_followers: p.accept_followers, _photo_consent: p.photo_consent }); },
  async notifications(): Promise<AppNotification[]> { return rows<AppNotification>(fn("my_notifications")); },
  async markNotificationsRead() { await run("mark_notifications_read"); },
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
  /** Links the new athlete to who invited them, once. Silent: an invite must never block the app. */
  async redeemInvite() {
    let code: string | null = null;
    try { code = waitingInvite(); } catch { return; }
    if (!code) return;
    // No error means the database has decided, yes or no (it answers false to who has already raced): the code is done.
    try { await run("accept_invite", { _code: code }); localStorage.removeItem(INVITE_KEY); } catch { /* try again next time */ }
  },
};
