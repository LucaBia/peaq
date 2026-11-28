import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

// Database functions of docs/sql/06 and 07: not in the generated types.ts yet, hence the cast. Drop it after regenerating.
const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };

export type Details = { first_name: string | null; last_name: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null };
export type Privacy = { public_profile: boolean; show_in_rankings: boolean; accept_followers: boolean; photo_consent: boolean };
export type AppNotification = { id: string; kind: string; actor_id: string | null; actor_username: string | null; unread: boolean; created_at: string };

const INVITE_KEY = "peaq-invite";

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
  /** Remembers the code of a sign-up link until the new athlete has a profile. */
  rememberInvite(code: string) { try { if (/^[a-z0-9]{6,12}$/.test(code)) localStorage.setItem(INVITE_KEY, code); } catch { /* private mode */ } },
  /** Links the new athlete to who invited them, once. Silent: an invite must never block the app. */
  async redeemInvite() {
    let code: string | null = null;
    try { code = localStorage.getItem(INVITE_KEY); } catch { return; }
    if (!code) return;
    try { await run("accept_invite", { _code: code }); localStorage.removeItem(INVITE_KEY); } catch { /* try again next time */ }
  },
};
