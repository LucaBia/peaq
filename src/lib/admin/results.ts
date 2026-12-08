import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import type { League } from "@/lib/app/rating";

/**
 * Results of a race in the admin panel: enter them, see what they do to rating, league, XP and Stage, publish.
 * The calculation lives in the database (docs/sql/11-sistema-di-punteggio.sql; rules version 4 since docs/sql/29): preview
 * and publication run the same function, so what the admin sees is what gets published. A published race can be corrected
 * on its own (docs/sql/29): it is recalculated from the state before it, and later races stay as they are.
 */
const fn = (name: DbFunction) => name;
const run = async (name: DbFunction, args: Record<string, unknown>) => {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data;
};

export type Outcome = "finished" | "dnf" | "dns" | "dsq";
export type XpLine = { k: "finished" | "dnf" | "km" | "podium" | "rating" | "first_race" | "promotion"; xp: number };
/** One athlete of the race: what was entered and, next to it, the calculation (preview until published). */
export type ResultRow = {
  user_id: string; username: string | null; bib_number: number | null; start_league: League | null; wave_number: number | null; registration_status: string;
  status: Outcome | null; entered_place: number | null; eliminated_lap: number | null;
  place: number | null; km: number | null; classified: number | null; rated: boolean | null;
  rating_before: number | null; rating_after: number | null; league_before: League | null; league_after: League | null; promoted: boolean | null;
  xp: number | null; xp_lines: XpLine[] | null; stage_after: number | null; published: boolean;
};
/** What the admin types for one athlete. `place` is a place given by hand (classic race, or the podium of an elimination race). */
export type ResultInput = { user_id: string; status: Outcome; place: number | null; eliminated_lap: number | null };

/**
 * Where the results of a race stand and what was done to them (docs/sql/25-admin.sql): whether the publication can be
 * undone (it can't once an athlete has a later published race), which races stand in the way, and the history taken
 * from the activity log.
 */
export type ResultsHistory = {
  published: boolean; published_at: string | null; athletes: number;
  /** Athletes of this race with a later published race in the same sport; 0 = the publication can be undone. */
  blocked_athletes: number; blocking: { event_id: string; title: string; athletes: number }[];
  history: {
    at: string; actor: string | null;
    action: "results.save" | "results.publish" | "results.unpublish" | "results.correct" | "results.correction_save" | "results.correction_discard" | (string & {});
    details: { rows?: number; athletes?: number; changed?: number; later_unchanged?: number; note?: string | null } | null;
  }[];
};

/**
 * One athlete of a correction (docs/sql/29, `admin_correction_preview`): the published result (`old_…`) and the new
 * calculation of this race alone, plus what happens to the rating the athlete has now. `later`: the athlete has a later
 * published race, which stays as it is; the rating of now then moves by the difference (new change − old change).
 */
export type CorrectionRow = {
  user_id: string; status: Outcome; entered_place: number | null; eliminated_lap: number | null; place: number | null; km: number | null;
  classified: number | null; rated: boolean; rating_before: number; rating_after: number; league_after: League; promoted: boolean;
  xp: number; xp_lines: XpLine[] | null; stage_after: number | null;
  old_status: Outcome; old_place: number | null; old_rating_after: number | null; old_league_after: League | null; old_xp: number;
  later: boolean; rating_now: number | null; rating_now_after: number | null; league_now_after: League | null;
};

/** The change of a rating, with its sign: "+12", "−4", "0". */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** What the correction changes for one athlete: nothing at all, or something (place, outcome, rating or XP). */
export const correctionChanges = (r: CorrectionRow) =>
  r.status !== r.old_status || r.place !== r.old_place || r.rating_after !== r.old_rating_after || r.xp !== r.old_xp;

export const adminCorrections = {
  /** The saved correction next to the published results; empty when there is none. Newer than the generated types. */
  preview: (eventId: string) => rows<CorrectionRow>("admin_correction_preview" as DbFunction, { _event_id: eventId }),
  /** Saves the corrected results (every athlete of the race), as a preview: nothing changes until it is published. */
  async save(eventId: string, list: ResultInput[]): Promise<void> {
    await run("admin_save_correction" as DbFunction, { _event_id: eventId, _rows: list });
  },
  /** Recalculates this race alone and writes it; later races stay. `note`: the reason, in the activity log. */
  async publish(eventId: string, note: string): Promise<number> {
    return (await run("admin_publish_correction" as DbFunction, { _event_id: eventId, _note: note.trim() || null })) as number;
  },
  /** Throws away the saved correction: the published results stay as they are. */
  async discard(eventId: string): Promise<void> {
    await run("admin_discard_correction" as DbFunction, { _event_id: eventId });
  },
};

export const adminResults = {
  /** Newer than the generated types: the cast goes away when they are regenerated. */
  async history(eventId: string): Promise<ResultsHistory> {
    return (await run("admin_results_history" as DbFunction, { _event_id: eventId })) as ResultsHistory;
  },
  /** `startFromLeague`: athletes at their first race start from the rating of the league they picked (Valle 150, Collina 250, Passo 350). */
  list: (eventId: string, startFromLeague: boolean) => rows<ResultRow>(fn("admin_results"), { _event_id: eventId, _start_from_league: startFromLeague }),
  /** Replaces what was entered before. Fails with "already_published" once the results are out. */
  async save(eventId: string, list: ResultInput[]): Promise<void> {
    await run("admin_save_results", { _event_id: eventId, _rows: list });
  },
  /** Writes rating, league, XP, Stage and history, and tells the athletes. Fails with "incomplete" or "no_results". */
  async publish(eventId: string, startFromLeague: boolean): Promise<void> {
    await run("admin_publish_results", { _event_id: eventId, _start_from_league: startFromLeague });
  },
  /** Puts every athlete back as before this race. Fails with "later_results" when one of them has a later published race. */
  async unpublish(eventId: string): Promise<void> {
    await run("admin_unpublish_results", { _event_id: eventId });
  },
};
