import type { CancelReason, ChallengeKind, ChallengeStatus, DisputeReason, OrderRow, Outcome, ParticipantStatus, RejectReason } from "@/lib/app/challenges";
import type { League } from "@/lib/app/rating";
import { rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Sfide in the admin panel (docs/sql/55, section 9): the list by filter, one challenge with everything, approve with the
 * five checks, refuse with the reason, cancel, decide a finishing order. Every action is in the activity log (the
 * database writes it). The names are cast because the functions are newer than the generated types.
 */
const call = async <T,>(name: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await rpc(name as DbFunction, args);
  if (error) throw error;
  return data as T;
};

export type AdminChallengeFilter = "to_review" | "rejected" | "upcoming" | "results" | "past" | "all";
export const ADMIN_CHALLENGE_FILTERS: AdminChallengeFilter[] = ["to_review", "upcoming", "results", "rejected", "past", "all"];
export type AdminChallengeRow = {
  id: string; title: string; kind: ChallengeKind; status: ChallengeStatus; starts_at: string; sent_at: string; revision: number; rejections: number;
  places: number; open_city: boolean; city: string | null; meeting_place: string; accepted: number;
  creator: { user_id: string | null; username: string | null; bib_number: number | null; suspended: boolean };
  reports: number; disputes: number; rated: boolean | null; counted: number | null;
};
export type AdminChallengeParticipant = {
  user_id: string; username: string | null; bib_number: number | null; league: League | null; rating: number | null; status: ParticipantStatus;
  via: string | null; counts: boolean; checked_in_at: string | null; outcome: Outcome | null; place: number | null; confirmed_at: string | null;
  dispute_reason: DisputeReason | null; dispute_text: string | null; disputed_at: string | null; counted: boolean | null; rated: boolean | null;
  capped: boolean | null; rating_before: number | null; rating_after: number | null; league_before: League | null; league_after: League | null;
  promoted: boolean | null; xp: number | null;
};
export type AdminChallengeAlert = {
  user_id: string; username: string | null; bib_number: number | null; challenges: number; gain: number;
  opponents: { user_id: string; username: string | null; wins: number }[];
};
export type AdminChallengeDetail = {
  id: string; kind: ChallengeKind; discipline: "run" | "bike"; title: string; message: string | null; meeting_place: string; route_url: string | null;
  distance_m: number; laps: number | null; starts_at: string; places: number; open_city: boolean; center_rating: number | null; city: string | null;
  status: ChallengeStatus; revision: number; rejections: number; sent_at: string; approved_at: string | null; cancel_reason: CancelReason | null;
  resolution_note: string | null; confirm_until: string | null; applied_at: string | null; rated: boolean | null; counted: number | null; created_at: string;
  creator: {
    user_id: string; username: string | null; bib_number: number | null; rating: number | null; league: League | null; created_at: string; suspended: boolean;
    peaq_races: number; challenges: { created: number; approved: number; rejections: number; cancelled: number };
  } | null;
  participants: AdminChallengeParticipant[];
  reviews: { decision: "approved" | "rejected"; reason: RejectReason | null; note: string | null; checks: Record<string, boolean> | null; revision: number; admin: string | null; at: string }[];
  reports: { id: string; status: string; reason: string | null; details: string | null; reporter: string | null; at: string }[];
  alerts: AdminChallengeAlert[];
};
/** The five checks before approving (docs/06): during the day, at least 3 days ahead, public place, measured and safe route, texts. */
export const APPROVE_CHECKS = ["day", "early", "place", "route", "texts"] as const;
export type ApproveCheck = (typeof APPROVE_CHECKS)[number];
export const REJECT_REASONS: RejectReason[] = ["place", "time", "route", "texts", "other"];
/** The days the alerts look back at (game rules v5, challenges.alert.days). */
export const ALERT_DAYS = 90;

export type AdminChallengeError = "forbidden" | "notFound" | "notPending" | "changed" | "tooLate" | "checks" | "reason" | "note" | "notCancellable" | "notOpen" | "order" | "generic";
export function adminChallengeError(e: unknown): AdminChallengeError {
  const m = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  if (/forbidden/.test(m)) return "forbidden";
  if (/not_pending/.test(m)) return "notPending";
  if (/\bchanged\b/.test(m)) return "changed";
  if (/too_late/.test(m)) return "tooLate";
  if (/checks_missing/.test(m)) return "checks";
  if (/invalid_reason/.test(m)) return "reason";
  if (/invalid_note/.test(m)) return "note";
  if (/not_cancellable/.test(m)) return "notCancellable";
  if (/not_open|not_ready/.test(m)) return "notOpen";
  if (/invalid_order|invalid_outcome|not_checked_in|missing_participants|too_few|invalid_places/.test(m)) return "order";
  if (/not_found/.test(m)) return "notFound";
  return "generic";
}

export const adminChallenges = {
  async list(filter: AdminChallengeFilter): Promise<AdminChallengeRow[]> { return (await call<AdminChallengeRow[] | null>("admin_challenges", { _filter: filter })) ?? []; },
  async detail(id: string): Promise<AdminChallengeDetail> { return call("admin_challenge_detail", { _id: id }); },
  async approve(id: string, revision: number, checks: Record<ApproveCheck, boolean>) { await call("admin_approve_challenge", { _id: id, _revision: revision, _checks: checks }); },
  async reject(id: string, revision: number, reason: RejectReason, note: string): Promise<{ rejections: number; final: boolean }> {
    return call("admin_reject_challenge", { _id: id, _revision: revision, _reason: reason, _note: note.trim() });
  },
  async cancel(id: string, note: string) { await call("admin_cancel_challenge", { _id: id, _note: note.trim() }); },
  /** Without rows the finishing order stays as it is and counts now; with rows PEAQ writes it again. */
  async resolve(id: string, rows: OrderRow[] | null, note: string) { await call("admin_resolve_challenge", { _id: id, _rows: rows, _note: note.trim() || null }); },
  async alerts(): Promise<AdminChallengeAlert[]> { return (await call<AdminChallengeAlert[] | null>("admin_challenge_alerts")) ?? []; },
  /** A report on a challenge is a content report like those of the clubs (docs/sql/22): handled, dismissed, reopened. */
  async reviewReport(id: string, status: "reviewed" | "dismissed" | "open") { await call("admin_review_content_report", { _id: id, _status: status }); },
};
