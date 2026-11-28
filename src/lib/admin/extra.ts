import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import type { PilotStart } from "@/lib/app/events";

/**
 * Admin pages added on the `Giometto` branch: overview, pilot race, moderation, activity log.
 * Database side: docs/sql/08-admin-panoramica-pilota-moderazione-registro.sql (every function checks `has_role` itself).
 * The generated types don't know these functions yet, hence the cast; drop it once types.ts is regenerated.
 */
const fn = (name: string) => name as DbFunction;

export type Overview = {
  athletes: number; athletes_week: number; signups_incomplete: number; events_upcoming: number;
  pilot_confirmed: number; documents_pending: number; reports_open: number; admins: number;
};
export type PilotConfirmation = { user_id: string; email: string; username: string | null; bib_number: number | null; start_league: PilotStart; confirmed_at: string };
export type ReportStatus = "open" | "reviewed" | "dismissed";
export type Report = {
  id: string; created_at: string; status: ReportStatus; reporter_username: string | null;
  reported_id: string; reported_username: string | null; reported_bib: number | null; reports_on_athlete: number;
};
export type Activity = {
  id: number; created_at: string; actor_username: string | null; action: string;
  target_type: string | null; target_id: string | null; target_username: string | null; details: Record<string, unknown> | null;
};

/** Spots at the pilot race: the same limit the database enforces in `confirm_pilot_presence`. */
export const PILOT_SPOTS = 40;

export const adminExtra = {
  async overview(): Promise<Overview | null> {
    return (await rows<Overview>(fn("admin_overview")))[0] ?? null;
  },

  // Pilot race
  pilotConfirmations: () => rows<PilotConfirmation>("admin_list_pilot_confirmations"),
  async pilotIsOpen(): Promise<boolean> {
    const { data, error } = await rpc(fn("pilot_is_open"));
    if (error) throw error;
    return data === true;
  },
  /** Opens or closes confirmations for everyone, at once: no deploy needed. */
  async setPilotOpen(open: boolean): Promise<void> {
    const { error } = await rpc(fn("admin_set_pilot_open"), { _open: open });
    if (error) throw error;
  },

  /** Gives an athlete another bib (docs/sql/09). Throws "taken" when another athlete has it, "invalid" outside 1–9999. */
  async setBib(userId: string, number: number): Promise<void> {
    const { error } = await rpc(fn("admin_set_bib"), { _user_id: userId, _number: number });
    if (error) throw error;
  },

  // Moderation (reports on athlete profiles)
  reports: () => rows<Report>(fn("admin_list_reports")),
  async reviewReport(id: string, status: ReportStatus): Promise<void> {
    const { error } = await rpc(fn("admin_review_report"), { _id: id, _status: status });
    if (error) throw error;
  },

  // Activity log
  activity: (limit = 200) => rows<Activity>(fn("admin_list_activity"), { _limit: limit }),
};

/** One line per confirmed athlete, ready for the race-day sheet. */
export function pilotCsv(list: PilotConfirmation[]): string {
  // A leading =, +, - or @ would be read as a formula by a spreadsheet: keep it as text.
  const cell = (v: string | number | null) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const head = ["pettorale", "nome_utente", "email", "partenza", "confermato_il"];
  const lines = list.map((c) => [c.bib_number, c.username, c.email, c.start_league, c.confirmed_at].map(cell).join(","));
  return [head.join(","), ...lines].join("\n");
}

/** Day and time in the admin's language, short. */
export function when(iso: string, lang: string) {
  return new Date(iso).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
