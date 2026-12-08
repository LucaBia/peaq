import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import type { Outcome } from "./results";

/**
 * People in the admin panel, through the functions of docs/sql/25-admin.sql: what the athlete card was missing
 * (Figma «Admin» F8b), the single search (F17) and the numbers from 1 to 100 (F8c). The functions are newer than the
 * generated types: the casts go away when the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data;
};

// ── Athlete card
export type AthleteCredit = {
  id: string; kind: "free" | "half_price"; source: "invite" | "stage_reward" | "invited_first_race"; stage: number | null;
  created_at: string; expires_at: string | null; used_at: string | null; used_event: string | null;
};
export type AthleteExtra = {
  results: { event_id: string; discipline: "run" | "bike"; status: Outcome; place: number | null; rating_before: number | null; rating_after: number | null; xp: number | null; published_at: string | null }[];
  payments: { id: string; event_id: string | null; event_title: string | null; amount_cents: number; refunded_cents: number; status: string; method_label: string | null; created_at: string }[];
  credits: AthleteCredit[];
  invite: { code: string | null; invited_by: string | null; invited: { user_id: string; username: string | null; status: "signed_up" | "raced" | "credited"; created_at: string }[] };
  /** What the athlete declared at sign-up; null when they skipped the question. */
  answers: { run_distance_km: number | null; run_time_seconds: number | null; bike_wkg: number | null; run_weekly_band: number | null; bike_weekly_band: number | null } | null;
  start_ratings: Partial<Record<"run" | "bike", number | null>>;
};
/** A credit is spent once it is tied to a registration, gone once its date has passed, otherwise still to use. */
export const creditState = (c: Pick<AthleteCredit, "used_at" | "expires_at">, now = Date.now()): "used" | "expired" | "active" =>
  c.used_at ? "used" : c.expires_at && Date.parse(c.expires_at) <= now ? "expired" : "active";

// ── Search
export type SearchAthlete = { user_id: string; username: string | null; bib_number: number | null; email: string; first_name: string | null; last_name: string | null; city: string | null; onboarded: boolean };
export type SearchEvent = { event_id: string; title: string; starts_at: string; date_tbd: boolean; status: string; location: string | null };
export type SearchPayment = { id: string; event_id: string | null; event_title: string | null; user_id: string | null; username: string | null; bib_number: number | null; amount_cents: number; status: string; method_label: string | null; created_at: string };
export type SearchResult = { athletes: SearchAthlete[]; events: SearchEvent[]; payments: SearchPayment[] };
/** The most the database gives back for each group. */
export const SEARCH_LIMIT = 8;
/**
 * Is the text worth sending? The database answers nothing to less than 2 characters, unless it is a number (a bib);
 * "#" in front asks for that exact bib and needs the number.
 */
export function searchable(q: string): boolean {
  const s = q.trim();
  if (s.startsWith("#")) return /^#\d{1,4}$/.test(s);
  const plain = s.replace(/^@+/, "");
  return /^\d{1,4}$/.test(plain) || plain.length >= 2;
}

// ── Numbers from 1 to 100
export type ReservedNumber = { num: number; user_id: string | null; username: string | null; reason: string | null; noted_at: string | null };
export type NumberFilter = "all" | "given" | "held" | "free";
/** Given = an athlete has it; held = nobody has it but the team wrote a note on it; free = neither. */
export const numberState = (n: Pick<ReservedNumber, "user_id" | "reason">): Exclude<NumberFilter, "all"> => (n.user_id ? "given" : n.reason ? "held" : "free");
export const NOTE_MAX = 200;

export const adminPeople = {
  async athleteExtra(userId: string): Promise<AthleteExtra> {
    return (await run("admin_athlete_extra", { _user_id: userId })) as AthleteExtra;
  },
  async search(q: string): Promise<SearchResult> {
    return (await run("admin_search", { _q: q.trim() })) as SearchResult;
  },
  numbers: () => rows<ReservedNumber>(fn("admin_reserved_numbers")),
  /** Writes the note of a number, or takes it away with an empty text. Throws "invalid" (not 1–100) or "too_long". */
  async noteNumber(num: number, reason: string): Promise<void> {
    await run("admin_note_number", { _number: num, _reason: reason });
  },
};
