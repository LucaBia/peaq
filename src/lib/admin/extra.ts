import { supabase } from "@/integrations/supabase/client";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import { EVENT_IMAGES, type EventRow } from "@/lib/app/events";
import type { AppDict } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import { RACE_TZ, toRomeInput } from "./time";

/**
 * Admin pages added on the `Giometto` branch: overview, races with their athletes and starts, athlete card, moderation,
 * activity log. Database side: docs/sql/08, 09, 10 and 12 (every `admin_…` function checks `has_role` itself).
 * Function names are checked against the generated types (regenerated on 29 November, after docs/sql/12).
 */
const fn = (name: DbFunction) => name;
const run = async (name: DbFunction, args?: Record<string, unknown>) => {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data;
};
/** A write that touched no row (the race was deleted meanwhile, or the id is wrong) is a failure, not a silent success. */
const touched = ({ data, error }: { data: unknown[] | null; error: unknown }) => {
  if (error) throw error;
  if (!data?.length) throw new Error("not_found");
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Overview = {
  athletes: number; athletes_week: number; signups_incomplete: number; events_upcoming: number;
  registrations_upcoming: number; documents_pending: number; reports_open: number; admins: number;
};
export type ReportStatus = "open" | "reviewed" | "dismissed";
export type Report = {
  id: string; created_at: string; status: ReportStatus;
  /** Null once that account was deleted (docs/sql/17): the report stays, without a name. */
  reporter_username: string | null;
  reported_id: string | null; reported_username: string | null; reported_bib: number | null; reports_on_athlete: number;
};
export type Activity = {
  id: number; created_at: string; actor_username: string | null; action: string;
  target_type: string | null; target_id: string | null; target_username: string | null; details: Record<string, unknown> | null;
};

/** A race as the admin sees it: the row plus its starts, in order. */
export type WaveRow = { number: number; leagues: League[]; starts_at: string | null };
/**
 * Elevation gain and kind of course (docs/sql/40, scheme decided on 9 December together with the athlete page): optional
 * columns, absent from the row until the script is on the database.
 */
export type Terrain = "piatto" | "ondulato" | "salita";
export const TERRAINS: readonly Terrain[] = ["piatto", "ondulato", "salita"];
export type CourseColumns = { elevation_m?: number | null; terrain?: Terrain | null };
export type AdminEvent = EventRow & CourseColumns & { event_waves: WaveRow[] };
/**
 * The columns the race form writes. The payment link and the two dates of the registrations (docs/sql/19) are sent
 * only for a race with full signup: for the other races they are left as they are in the database.
 */
export type EventInput = Pick<EventRow,
  "title" | "description" | "discipline" | "starts_at" | "date_tbd" | "city_id" | "location" | "meeting_point" | "capacity" | "min_participants" |
  "invite_only" | "price_cents" | "format" | "distance_m" | "lap_m" | "laps" | "briefing" | "image_path" | "signup_mode"> & { route_url: string | null }
  & Partial<{ payment_url: string | null; registration_opens_at: string | null; registration_closes_at: string | null }> & CourseColumns;
export type EventStatus = "draft" | "published" | "cancelled";
export type WaveInput = { leagues: League[]; starts_at: string | null };

/** The statuses an admin can write; `finished`, `dnf` and `dns` are written by the results and can only be read here. */
export type RegistrationStatus = "confirmed" | "checked_in" | "cancelled_by_admin";
export type Registration = {
  user_id: string; email: string; username: string | null; bib_number: number | null; first_name: string | null; last_name: string | null;
  emergency_contact_name: string | null; emergency_contact_phone: string | null; league: League | null; status: string; source: string;
  created_at: string; checked_in_at: string | null;
  /** True when the athlete agreed to race photos (docs/sql/12). */
  photo_consent: boolean | null;
  /** Declared run time and bike W/kg (docs/sql/15). */
  run_distance_km?: number | null; run_time_seconds?: number | null; bike_wkg?: number | null;
};
/** The declared run time brought to 5 km (a 10 km time divided by 2.085, as in the rules), in seconds, or null. */
export const declared5k = (r: Pick<Registration, "run_distance_km" | "run_time_seconds">) =>
  r.run_time_seconds ? Math.round(r.run_distance_km === 10 ? r.run_time_seconds / 2.085 : r.run_time_seconds) : null;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export type Counts = { event_id: string; confirmed: number; checked_in: number };
/** True for the statuses that hold a spot in the race. */
export const inRace = (status: string) => status === "confirmed" || status === "checked_in" || status === "finished" || status === "dnf";
/** True while an admin can still check in, move or remove the athlete: once a result is in, the registration is locked. */
export const canEdit = (status: string): status is "confirmed" | "checked_in" => status === "confirmed" || status === "checked_in";
/**
 * True while an admin can take the athlete out of the race (decision of 9 December): who is in it, and also who still
 * has to pay, holds an offered spot or is on the waiting list. For these three the database needs docs/sql/44.
 */
export const canRemove = (status: string) => canEdit(status) || status === "pending_payment" || status === "offered" || status === "waiting";
/** True when athletes get in from the app: the free confirmation, or the full signup of docs/sql/19. */
export const signupFromApp = (e: Pick<EventRow, "signup_mode">) => e.signup_mode === "choose_league" || e.signup_mode === "register";
/**
 * Confirmations (or registrations) are really open only on a published race athletes get into from the app. The
 * database forces the column off in the other cases (docs/sql/12); checking here too keeps rows saved before that
 * trigger honest. A race with full signup also has its own dates of opening and closing (lib/admin/payments.ts).
 */
export const signupIsOpen = (e: Pick<EventRow, "status" | "signup_mode" | "signup_open">) =>
  e.status === "published" && signupFromApp(e) && e.signup_open;

const STATUS_KEY = {
  confirmed: "stConfirmed", checked_in: "stCheckedIn", cancelled_by_user: "stCancelledUser", cancelled_by_admin: "stCancelledAdmin",
  finished: "stFinished", dnf: "stDnf", dns: "stDns",
  // Full signup (docs/sql/19): payment awaited, waiting list, a spot offered for 12 hours, an offer or a payment that ran out, race cancelled.
  pending_payment: "stToPay", waiting: "stWaiting", offered: "stOffered", expired: "stExpired", cancelled_event: "stCancelledEvent",
} as const;
/** A registration status in the admin's language; one the panel doesn't know yet shows as it is. */
export const registrationStatus = (status: string, tr: AppDict["admin"]["roster"]) => {
  const key = STATUS_KEY[status as keyof typeof STATUS_KEY] as (typeof STATUS_KEY)[keyof typeof STATUS_KEY] | undefined;
  return key ? tr[key] : status;
};

export type AthleteDetail = {
  user_id: string; email: string; email_confirmed: boolean; last_sign_in_at: string | null; username: string | null; bib_number: number | null;
  discipline: string | null; nationality: string | null; city: string | null; created_at: string; onboarding_completed_at: string | null;
  date_of_birth: string | null; gender: string | null; first_name: string | null; last_name: string | null;
  emergency_contact_name: string | null; emergency_contact_phone: string | null; is_admin: boolean;
  xp: number | null; stage: number | null; events_completed: number | null;
  ratings: { discipline: "run" | "bike"; rating: number; league: League; provisional: boolean; races: number }[];
  documents: { type: string; status: string; expires_on: string | null }[];
  registrations: { event_id: string; title: string; status: string; league: League | null }[];
  followers: number; following: number; reports: number;
};

/** A certificate or card rejected or expired more than 30 days ago (docs/sql/17): to delete, file and row. */
export type DocumentToDelete = {
  id: string; user_id: string; username: string | null; doc_type: string; status: string;
  storage_path: string | null; expires_on: string | null; reviewed_at: string | null;
};
const DOCS = "athlete-documents";

const EVENT_SELECT = "*, event_waves(number, leagues, starts_at)";
const sortWaves = (e: AdminEvent): AdminEvent => ({ ...e, event_waves: [...(e.event_waves ?? [])].sort((a, b) => a.number - b.number) });

export const adminExtra = {
  async overview(): Promise<Overview | null> {
    return (await rows<Overview>(fn("admin_overview")))[0] ?? null;
  },

  // Races. Rows are written straight to `events` (admin RLS policies, as Luca's page did); a trigger logs every change.
  async events(): Promise<AdminEvent[]> {
    const { data, error } = await supabase.from("events").select(EVENT_SELECT).order("starts_at", { ascending: false });
    if (error) throw error;
    // The generated types say `leagues: string[]`; the database only accepts the six league names (check on event_waves).
    return ((data ?? []) as unknown as AdminEvent[]).map(sortWaves);
  },
  async event(id: string): Promise<AdminEvent | null> {
    // An address typed by hand ("/admin/events/abc") is a race that doesn't exist, not a database error.
    if (!UUID.test(id)) return null;
    const { data, error } = await supabase.from("events").select(EVENT_SELECT).eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? sortWaves(data as unknown as AdminEvent) : null;
  },
  /** Creates the race (as a draft) or updates it; returns its id. */
  async saveEvent(id: string | null, input: EventInput): Promise<string> {
    if (id) {
      touched(await supabase.from("events").update({ ...input, updated_at: new Date().toISOString() } as never).eq("id", id).select("id"));
      return id;
    }
    const { data, error } = await supabase.from("events").insert({ ...input, status: "draft" } as never).select("id").single();
    if (error) throw error;
    return data.id;
  },
  /** Throws "not_found" when the race is gone. `signup_open` stays off unless the race is published with confirmation from the app. */
  async patchEvent(id: string, patch: Partial<{ status: EventStatus; signup_open: boolean }>): Promise<void> {
    touched(await supabase.from("events").update({ ...patch, updated_at: new Date().toISOString() } as never).eq("id", id).select("id"));
  },
  /** Fails when the race has athletes: those are kept on purpose (docs/sql/04), cancel the race instead. Throws "not_found" when nothing was deleted. */
  async deleteEvent(id: string): Promise<void> {
    touched(await supabase.from("events").delete().eq("id", id).select("id"));
  },
  /** True when the race has published results: then it can't be withdrawn or cancelled (docs/sql/17, "has_published_results"). */
  async hasPublishedResults(eventId: string): Promise<boolean> {
    const { data, error } = await supabase.from("results").select("id").eq("event_id", eventId).eq("state", "published").limit(1);
    if (error) throw error;
    return (data ?? []).length > 0;
  },
  /** Replaces the starts of a race, in order. Throws "league_in_use" (a league with athletes was removed) or "has_results". */
  async setWaves(eventId: string, waves: WaveInput[]): Promise<void> {
    await run("admin_set_event_waves", { _event_id: eventId, _waves: waves });
  },
  /** Uploads a race photo to the public folder and returns its path (to store in `image_path`). */
  async uploadImage(file: File): Promise<string> {
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(EVENT_IMAGES).upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (error) throw error;
    return path;
  },

  // Athletes of a race
  counts: () => rows<Counts>(fn("admin_registration_counts")),
  registrations: (eventId: string) => rows<Registration>(fn("admin_list_registrations"), { _event_id: eventId }),
  /**
   * Adds by hand, checks in, undoes the check-in ("confirmed"), moves to another league (same status, new league) or
   * removes. Throws "full", "invalid_league", "locked" (the athlete already has a result) or "not_onboarded".
   */
  async setRegistration(eventId: string, userId: string, status: RegistrationStatus, league?: League): Promise<void> {
    await run("admin_set_registration", { _event_id: eventId, _user_id: userId, _status: status, ...(league ? { _league: league } : {}) });
  },

  // Athletes
  async athlete(userId: string): Promise<AthleteDetail> {
    return (await run("admin_athlete_detail", { _user_id: userId })) as AthleteDetail;
  },
  /** Gives an athlete another bib (docs/sql/09). Throws "taken" when another athlete has it, "invalid" outside 1–9999. */
  async setBib(userId: string, number: number): Promise<void> {
    await run("admin_set_bib", { _user_id: userId, _number: number });
  },

  // Moderation (reports on athlete profiles)
  reports: () => rows<Report>(fn("admin_list_reports")),
  async reviewReport(id: string, status: ReportStatus): Promise<void> {
    await run("admin_review_report", { _id: id, _status: status });
  },

  // Documents to delete (docs/sql/17). Not in the generated types yet.
  documentsToDelete: () => rows<DocumentToDelete>("admin_documents_to_delete" as DbFunction),
  /**
   * The file first, then the row: a row without its file is harmless, a file without its row would stay forever.
   * remove() answers without an error even when it removed nothing (file already gone, or the storage rule for admins
   * missing): then the folder is read, and a file still there stops everything.
   */
  async deleteDocument(d: Pick<DocumentToDelete, "id" | "storage_path">): Promise<void> {
    if (d.storage_path) {
      const bucket = supabase.storage.from(DOCS);
      const { data, error } = await bucket.remove([d.storage_path]);
      if (error) throw error;
      if (!data?.length) {
        const cut = d.storage_path.lastIndexOf("/");
        const dir = d.storage_path.slice(0, Math.max(cut, 0)), name = d.storage_path.slice(cut + 1);
        const left = await bucket.list(dir, { search: name });
        if (left.error) throw left.error;
        if ((left.data ?? []).some((f) => f.name === name)) throw new Error("file_not_removed");
      }
    }
    await run("admin_delete_document" as DbFunction, { _id: d.id });
  },

  // Activity log
  activity: (limit = 200) => rows<Activity>(fn("admin_list_activity"), { _limit: limit }),
};

/** The message of a database error, to tell "full", "taken"… apart. */
export const errorCode = (e: unknown) => (e as { message?: string } | null)?.message ?? "";

/** A phone number as athletes write it: a leading "+" or "-" there is not a formula. */
const PHONE = /^\+?[\d ()./-]+$/;
/** A leading =, +, -, @, tab or carriage return would be read as a formula by a spreadsheet: keep it as text. */
const cell = (v: string | number | null) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) && !PHONE.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
/** "10/12/2026 20:00": a moment as Excel in Italian reads a date and time, on a clock in Italy (the database keeps UTC). */
export function csvMoment(iso: string | null | undefined): string | null {
  const s = iso ? toRomeInput(iso) : "";
  return s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11)}` : null;
}
/**
 * A phone as Excel keeps it. Written with digits only (+393331234567, 0491234567) Excel turns it into a number and
 * loses the + or the leading 0 (3,93333E+11, 491234567): a space after the prefix keeps it text, with the same digits.
 * A phone already written with spaces or other signs stays as it is.
 */
export function csvPhone(v: string | null | undefined): string | null {
  const m = /^(\+\d{2}|\d{3})(\d{4,})$/.exec((v ?? "").trim());
  return m ? `${m[1]} ${m[2]}` : v ?? null;
}

/**
 * One line per athlete who is in the race, ready for the race-day sheet. Made for Excel in Italian: ";" between the
 * columns and a BOM in front, or accented names come out broken; phones kept as text, the day of the signup in Italian
 * time, as Excel reads it. `text` gives the words in the admin's language.
 */
export function registrationsCsv(list: Registration[], text: { status: (s: string) => string; league: (l: League) => string; yes: string; no: string }): string {
  const head = ["pettorale", "nome_utente", "nome", "cognome", "email", "lega", "stato", "contatto_emergenza", "telefono_emergenza", "consenso_foto", "tempo_5km_dichiarato", "iscritto_il"];
  const lines = list.filter((r) => inRace(r.status)).map((r) =>
    [r.bib_number, r.username, r.first_name, r.last_name, r.email, r.league ? text.league(r.league) : null, text.status(r.status),
      r.emergency_contact_name, csvPhone(r.emergency_contact_phone), r.photo_consent == null ? null : r.photo_consent ? text.yes : text.no, declared5k(r) == null ? null : clock(declared5k(r)!), csvMoment(r.created_at)].map(cell).join(";"));
  return `\uFEFF${[head.join(";"), ...lines].join("\r\n")}`;
}

/**
 * The list for printing the bibs: only bib, username, declared 5 km time and league, nothing private. Fastest declared
 * time first, who didn't declare one at the end (who runs more km a week first, then by bib). Same format as
 * `registrationsCsv`. `weekly` (docs/sql/46) adds the column «km_a_settimana» for who answered «Non lo so».
 */
export function bibsCsv(list: Registration[], text: { league: (l: League) => string }, weekly?: { text: (userId: string) => string | null; band: (userId: string) => number }): string {
  const head = ["pettorale", "nome_utente", "tempo_5km_dichiarato", ...(weekly ? ["km_a_settimana"] : []), "lega"];
  const order = (r: Registration) => declared5k(r) ?? Number.POSITIVE_INFINITY;
  const band = (r: Registration) => (declared5k(r) == null && weekly ? weekly.band(r.user_id) : 0);
  const lines = list.filter((r) => inRace(r.status))
    .sort((a, b) => order(a) - order(b) || band(b) - band(a) || (a.bib_number ?? Number.MAX_SAFE_INTEGER) - (b.bib_number ?? Number.MAX_SAFE_INTEGER))
    .map((r) => { const s = declared5k(r); return [r.bib_number, r.username, s == null ? null : clock(s), ...(weekly ? [s == null ? weekly.text(r.user_id) : null] : []), r.league ? text.league(r.league) : null].map(cell).join(";"); });
  return `\uFEFF${[head.join(";"), ...lines].join("\r\n")}`;
}

/** Day and time in the admin's language, short, as on a clock in Italy (where the races are). */
export function when(iso: string, lang: string) {
  return new Date(iso).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: RACE_TZ });
}
/** Just the day (in Italy). */
export function day(iso: string, lang: string) {
  return new Date(iso).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: RACE_TZ });
}
