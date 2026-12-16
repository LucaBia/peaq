import { RACE_TZ, romeToUtc, toRomeInput } from "@/lib/admin/time";
import { komootTour, normalizeKomootLink } from "@/lib/app/komoot";
import { siteOrigin } from "@/lib/app/platform";
import type { League } from "@/lib/app/rating";
import { rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Sfide tra atleti (decided on 15 December 2026, rules in docs/01 «Sfide tra atleti», database in docs/sql/55).
 *
 * Two switches, both turned on by Giovanni on 16 December 2026 (docs/sql/56):
 * - here, `CHALLENGES_OPEN`: while false the app and the panel are exactly as before (no «Sfide» in Eventi, no pages,
 *   no notices, no line in «Da sistemare», no calls to the database);
 * - in the database, `peaq_challenges_on()`: while it says false `my_challenge_status` answers `{on: false}` and the
 *   app hides everything even with this switch on. To switch challenges off quickly, without publishing anything, the
 *   same line of docs/sql/56 with `select false`.
 */
export const CHALLENGES_OPEN = true;

const fn = (name: string) => name as DbFunction;
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc(fn(name), args);
  if (error) throw error;
  return data as T;
}

export type ChallengeKind = "friendly" | "rated";
/**
 * pending: PEAQ has not looked at it yet (also after a refusal, sent again) · rejected: refused, the creator can change
 * it and send it again (the others still see «pending») · approved · order: finishing order written, to confirm ·
 * disputed: «Non è giusto», PEAQ decides · done: result applied · cancelled · expired: never approved before the start ·
 * no_result: approved, but nobody wrote the finishing order in time.
 */
export type ChallengeStatus = "pending" | "rejected" | "approved" | "order" | "disputed" | "done" | "cancelled" | "expired" | "no_result";
export type CancelReason = "creator" | "admin" | "rejected" | "account_deleted";
export type ParticipantStatus = "invited" | "accepted" | "declined" | "left";
export type Outcome = "finished" | "dnf" | "dns";
export type RejectReason = "place" | "time" | "route" | "texts" | "other";
export type DisputeReason = "place" | "missing" | "other";
export type ChallengeReportReason = "offensive" | "spam" | "harassment" | "fake" | "other";
export const CHALLENGE_REPORT_REASONS: ChallengeReportReason[] = ["offensive", "spam", "harassment", "fake", "other"];
export const LIVE: ChallengeStatus[] = ["pending", "rejected", "approved"];

/** The numbers of the challenges in the game rules (version 5, key «challenges»). */
export type ChallengeRules = {
  k: number; min_counted: number; rated_per_month: number; band: number; xp_finished: number; xp_per_month: number;
  places: Record<ChallengeKind, [number, number]>; days_ahead: number; max_days_ahead: number; max_rejections: number;
  rating_window: number; confirm_hours: number; check_in_opens_min: number; check_in_closes_min: number; order_hours: number;
  max_invites: number; max_open_per_creator: number; reminder_hour: number;
};
/** Version 5 of the rules: used only if the database answers without them (it never should). */
export const RULES_V5: ChallengeRules = {
  k: 30, min_counted: 5, rated_per_month: 2, band: 50, xp_finished: 50, xp_per_month: 2, places: { friendly: [2, 20], rated: [5, 20] },
  days_ahead: 3, max_days_ahead: 90, max_rejections: 3, rating_window: 60, confirm_hours: 24, check_in_opens_min: 60,
  check_in_closes_min: 30, order_hours: 48, max_invites: 60, max_open_per_creator: 3, reminder_hour: 18,
};

/** `my_challenge_status`: whether challenges are on and what I can do. */
export type ChallengeHome = {
  rules: ChallengeRules; canCreate: boolean; canCreateRated: boolean; openCreated: number; ratedThisMonth: number; xpThisMonth: number;
  toConfirm: number; invites: number;
};
type StatusDb = { on: boolean; rules?: Partial<ChallengeRules> | null; can_create?: boolean; can_create_rated?: boolean; open_created?: number; rated_this_month?: number; xp_this_month?: number; to_confirm?: number; invites?: number } | null;

/** A row of «Le tue sfide» (`my_challenges`). */
export type MyChallenge = {
  id: string; kind: ChallengeKind; title: string; starts_at: string; meeting_place: string; status: ChallengeStatus; cancel_reason: CancelReason | null;
  mine: boolean; my_status: ParticipantStatus; places: number; accepted: number; creator_username: string | null; to_confirm: boolean;
  outcome: Outcome | null; place: number | null; rated: boolean | null; rating_before: number | null; rating_after: number | null; xp: number | null;
};
/** A challenge open to the athletes of my city with a rating close to mine (`open_challenges`). */
export type OpenChallenge = {
  id: string; kind: ChallengeKind; title: string; starts_at: string; meeting_place: string; distance_m: number; laps: number | null;
  places: number; accepted: number; creator_username: string | null; creator_league: League | null;
};
export type ChallengePerson = { user_id: string | null; username: string | null; bib_number: number | null; league: League | null };
export type ChallengeParticipant = ChallengePerson & {
  user_id: string; rating: number | null; status: ParticipantStatus; creator: boolean; counts: boolean; checked_in: boolean;
  outcome: Outcome | null; place: number | null; confirmed: boolean; rated: boolean | null; rating_before: number | null; rating_after: number | null; xp: number | null;
};
/** «In palio per te»: my rating change in every place, worked out by the database on who is in now. */
export type Stake = { counts: boolean; capped?: boolean; group?: number; rated_now?: boolean; places?: { place: number; delta: number }[] };
export type ChallengeMe = {
  status: ParticipantStatus | null; via: string | null; code: string | null; checked_in: boolean; outcome: Outcome | null; place: number | null;
  confirmed: boolean; disputed: boolean; counts: boolean; rated_this_month: number; xp_this_month: number;
  rated: boolean | null; capped: boolean | null; rating_before: number | null; rating_after: number | null; xp: number | null;
};
/** Everything the page of a challenge needs (`challenge_detail`). Fields marked «creator» are null for the others. */
export type ChallengeDetail = {
  id: string; kind: ChallengeKind; discipline: "run" | "bike"; title: string; message: string | null; meeting_place: string; route_url: string | null;
  distance_m: number; laps: number | null; starts_at: string; places: number; open_city: boolean; city: string | null;
  rating_from: number | null; rating_to: number | null; status: ChallengeStatus; cancel_reason: CancelReason | null;
  access: "creator" | "participant" | "link" | "city"; creator: ChallengePerson | null;
  accepted: number; counting: number; checked_in: number; min_counted: number;
  check_in_opens: string; check_in_closes: string; order_until: string; confirm_until: string | null; applied_at: string | null;
  rated: boolean | null; counted: number | null;
  /** creator */ revision: number | null; /** creator */ rejections: number | null; max_rejections: number;
  /** creator */ last_rejection: { reason: RejectReason; note: string | null; at: string } | null; /** creator */ invite_code: string | null;
  me: ChallengeMe; stake: Stake | null; hidden: boolean; reported: boolean; participants: ChallengeParticipant[];
};
export type InviteCandidate = { user_id: string; username: string | null; bib_number: number | null; league: League | null; source: "following" | "club" | "past"; status: ParticipantStatus | null };
export type CheckInResult = { user_id: string; username: string | null; bib_number: number | null; already: boolean };
/** The text of the notices of a challenge (`my_challenge_notices`), by notification id. */
export type ChallengeNotice = { id: string; challenge_id: string; title: string; starts_at: string; body: string | null; reason: RejectReason | null };
export type OrderRow = { user_id: string; outcome: Outcome; place: number | null };

/** The form of a new challenge, or of one to change. Day and time as on a clock in Italy. */
export type ChallengeInput = {
  kind: ChallengeKind; title: string; day: string; time: string; meetingPlace: string; distanceKm: string; places: number;
  openCity: boolean; route: string; message: string;
};
export const TITLE_MIN = 3, TITLE_MAX = 60, PLACE_MIN = 3, PLACE_MAX = 80, MESSAGE_MAX = 300, NOTE_MAX = 300;
export const emptyInput = (rules: ChallengeRules, kind: ChallengeKind = "friendly"): ChallengeInput => ({
  kind, title: "", day: "", time: "", meetingPlace: "", distanceKm: "", places: Math.max(rules.places[kind][0], kind === "rated" ? 6 : 4), openCity: false, route: "", message: "",
});
/** The form filled with a challenge (to change it, or for a rematch: then without day and time). */
export function inputOf(d: Pick<ChallengeDetail, "kind" | "title" | "starts_at" | "meeting_place" | "distance_m" | "places" | "open_city" | "route_url" | "message">, keepDate = true): ChallengeInput {
  const local = keepDate ? toRomeInput(d.starts_at) : "";
  return {
    kind: d.kind, title: d.title, day: local.slice(0, 10), time: local.slice(11, 16), meetingPlace: d.meeting_place,
    distanceKm: kmText(d.distance_m), places: d.places, openCity: d.open_city, route: d.route_url ?? "", message: d.message ?? "",
  };
}
/** "4,7" from 4700 m (one decimal, Italian comma). */
export const kmText = (m: number) => String(Math.round(m / 100) / 10).replace(".", ",");
/** 4700 from "4,7" or "4.7"; null when it is not a number. */
export function metresOf(km: string): number | null {
  const s = km.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 1000);
}
const clean = (s: string) => s.trim().replace(/\s+/g, " ");
/** "2027-02-13": the day of a moment on a clock in Italy. */
const raceDay = (at: string | number) => new Date(at).toLocaleDateString("en-CA", { timeZone: RACE_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
/** "2027-02-13" plus n days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** The first day a challenge created now can be on: today in Italy plus `days_ahead` calendar days. */
export const firstDay = (rules: ChallengeRules, now = Date.now()) => addDays(raceDay(now), rules.days_ahead);

export type ChallengeNeed = "title" | "day" | "time" | "tooSoon" | "tooFar" | "place" | "distance" | "route" | "message" | "places";
/** What is still missing or wrong in the form (the button says it), or null. The same checks as the database. */
export function challengeNeed(i: ChallengeInput, rules: ChallengeRules, now = Date.now()): ChallengeNeed | null {
  const t = clean(i.title).length;
  if (t < TITLE_MIN || t > TITLE_MAX) return "title";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.day)) return "day";
  if (!/^\d{2}:\d{2}$/.test(i.time)) return "time";
  const at = romeToUtc(`${i.day}T${i.time}`);
  if (!at) return "day";
  if (i.day < firstDay(rules, now)) return "tooSoon";
  if (Date.parse(at) > now + rules.max_days_ahead * 86_400_000) return "tooFar";
  const p = clean(i.meetingPlace).length;
  if (p < PLACE_MIN || p > PLACE_MAX) return "place";
  const m = metresOf(i.distanceKm);
  if (m == null || m < 1000 || m > 50000) return "distance";
  const [lo, hi] = rules.places[i.kind];
  if (i.places < lo || i.places > hi) return "places";
  if (i.route.trim() && !komootTour(i.route)) return "route";
  if (i.message.trim().length > MESSAGE_MAX) return "message";
  return null;
}
/** The arguments of `create_challenge` / `update_challenge` (without the rules and the id). */
export function challengeArgs(i: ChallengeInput) {
  const route = i.route.trim();
  return {
    _kind: i.kind, _title: clean(i.title), _starts_at: romeToUtc(`${i.day}T${i.time}`), _meeting_place: clean(i.meetingPlace),
    _distance_m: metresOf(i.distanceKm), _places: i.places, _open_city: i.openCity,
    _message: i.message.trim() || null, _route_url: route ? normalizeKomootLink(route) : null, _laps: null,
  };
}

/** The link of the invite (WhatsApp, copy): whoever opens it sees the challenge and can accept it. */
export function challengeLink(id: string, code: string): string {
  // The router reads a value that looks like a number («123456789012», «12e345678901») as a number: such a code goes
  // in quotes, as the router itself writes it, so it arrives whole.
  let v = code;
  try { JSON.parse(code); v = JSON.stringify(code); } catch { /* not a number: as it is */ }
  return `${siteOrigin()}/app/challenges/${id}?code=${encodeURIComponent(v)}`;
}
/** The code of the invite link from the address (12 hex characters, docs/sql/55), or null. */
export function inviteCodeOf(v: unknown): string | null {
  const c = typeof v === "number" && Number.isSafeInteger(v) ? String(v) : v;
  return typeof c === "string" && /^[0-9a-f]{12}$/i.test(c.trim()) ? c.trim().toLowerCase() : null;
}
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
/** What the QR of my check-in holds (the same prefix as the races, so the reader recognises a PEAQ code). */
export const challengeQr = (code: string) => `PEAQ:${code}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** True for the id of a challenge in an address (`?rematch=`). */
export const isChallengeId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
/** The code inside a scanned QR or typed by hand (with or without «PEAQ:»), lower-case; null when it is not one. */
export function parseChallengeCode(text: string | null | undefined): string | null {
  const s = (text ?? "").trim();
  const code = s.toUpperCase().startsWith("PEAQ:") ? s.slice(5).trim() : s;
  return UUID.test(code) ? code.toLowerCase() : null;
}

/** The time on a clock in Italy, «9:30». */
export const challengeTime = (iso: string, lang: "it" | "en") =>
  new Date(iso).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, hour: "numeric", minute: "2-digit" });
/** «sab 13 feb» / «Sat 13 Feb». */
export const challengeDay = (iso: string, lang: "it" | "en") =>
  new Date(iso).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, weekday: "short", day: "numeric", month: "short" }).replace(/[.,]/g, "");
/** «sabato 13 febbraio» / «Saturday 13 February». */
export const challengeLongDay = (iso: string, lang: "it" | "en") =>
  new Date(iso).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, weekday: "long", day: "numeric", month: "long" });
/** The three pieces of the date box: «Sab», «13», «feb». */
export function dateBox(iso: string, lang: "it" | "en") {
  const loc = lang === "it" ? "it-IT" : "en-GB", d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(loc, { timeZone: RACE_TZ, ...o }).replace(/\./g, "");
  const wd = part({ weekday: "short" });
  return { wd: wd.charAt(0).toUpperCase() + wd.slice(1), d: part({ day: "numeric" }), m: part({ month: "short" }) };
}
/** Whole calendar days in Italy from today to the day of the challenge (0 today, 1 tomorrow, negative: past). */
export function daysTo(iso: string, now = Date.now()): number {
  const a = raceDay(now), b = raceDay(iso);
  return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);
}

/** Where the challenge is in its day, for me. */
export type Phase = "before" | "checkIn" | "running" | "orderTime" | "over";
export function phaseOf(d: Pick<ChallengeDetail, "starts_at" | "check_in_opens" | "check_in_closes" | "order_until">, now = Date.now()): Phase {
  const start = Date.parse(d.starts_at);
  if (now < Date.parse(d.check_in_opens)) return "before";
  if (now < start) return "checkIn";
  if (now <= Date.parse(d.check_in_closes)) return "running";
  if (now <= Date.parse(d.order_until)) return "orderTime";
  return "over";
}

/**
 * The finishing order as the arrows left it → the rows of `challenge_write_order`: who finished gets the places from 1
 * in the order of the list, who retired or did not start gets no place.
 */
export function orderRows(list: { user_id: string; outcome: Outcome }[]): OrderRow[] {
  let place = 0;
  return list.map((r) => ({ user_id: r.user_id, outcome: r.outcome, place: r.outcome === "finished" ? ++place : null }));
}
/** The database wants at least one finisher and two between finishers and retired: what is missing, or null. */
export function orderProblem(list: { outcome: Outcome }[]): "noFinisher" | "tooFew" | null {
  const f = list.filter((r) => r.outcome === "finished").length, c = list.filter((r) => r.outcome !== "dns").length;
  return f < 1 ? "noFinisher" : c < 2 ? "tooFew" : null;
}
/** Moves the row at `i` one place up (-1) or down (+1). */
export function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}
/** The first order to show: the one already written (finishers by place, then retired, then not started), else the check-ins. */
export function startingOrder(parts: ChallengeParticipant[]): { user_id: string; username: string | null; bib_number: number | null; league: League | null; outcome: Outcome }[] {
  const rank = (p: ChallengeParticipant) => (p.outcome === "finished" ? p.place ?? 99 : p.outcome === "dnf" ? 100 : p.outcome === "dns" ? 101 : 50);
  return parts.filter((p) => p.status === "accepted" && p.checked_in)
    .sort((a, b) => rank(a) - rank(b) || Number(b.creator) - Number(a.creator) || (a.username ?? "").localeCompare(b.username ?? ""))
    .map((p) => ({ user_id: p.user_id, username: p.username, bib_number: p.bib_number, league: p.league, outcome: p.outcome ?? "finished" }));
}

/** A refusal of the database → a text of `t.sfide.err`. */
export type ChallengeError =
  | "off" | "profile" | "suspended" | "noBib" | "rules" | "tooManyOpen" | "noPeaqRace" | "title" | "meetingPlace" | "message" | "blockedWord" | "route"
  | "distance" | "places" | "start" | "tooSoon" | "tooFar" | "noCity" | "noRating" | "notFound" | "notEditable" | "placesBelow" | "notCancellable"
  | "closed" | "full" | "notInvitable" | "tooManyInvites" | "notApproved" | "tooEarly" | "tooLate" | "invalidCode" | "otherChallenge" | "notAccepted"
  | "notCheckedIn" | "missing" | "tooFew" | "order" | "notOpen" | "creator" | "reason" | "text" | "ownChallenge" | "tooManyReports" | "generic";
const ERRORS: [RegExp, ChallengeError][] = [
  [/challenges_off/, "off"], [/incomplete_profile/, "profile"], [/suspended/, "suspended"], [/no_bib/, "noBib"], [/rules_not_accepted/, "rules"],
  [/too_many_open/, "tooManyOpen"], [/no_peaq_race/, "noPeaqRace"], [/invalid_title/, "title"], [/invalid_meeting_place/, "meetingPlace"],
  [/invalid_message/, "message"], [/blocked_word/, "blockedWord"], [/invalid_route/, "route"], [/invalid_distance|invalid_laps/, "distance"],
  [/places_below_accepted/, "placesBelow"], [/invalid_places/, "places"], [/invalid_start/, "start"], [/too_soon/, "tooSoon"], [/too_far/, "tooFar"],
  [/no_city/, "noCity"], [/no_rating/, "noRating"], [/not_editable/, "notEditable"], [/not_cancellable/, "notCancellable"],
  [/too_many_invites/, "tooManyInvites"], [/not_invitable/, "notInvitable"], [/not_approved/, "notApproved"], [/too_early/, "tooEarly"],
  [/too_late/, "tooLate"], [/invalid_code/, "invalidCode"], [/other_challenge/, "otherChallenge"], [/not_accepted/, "notAccepted"],
  [/not_checked_in/, "notCheckedIn"], [/missing_participants/, "missing"], [/too_few/, "tooFew"], [/invalid_order|invalid_outcome/, "order"],
  [/not_open/, "notOpen"], [/invalid_reason/, "reason"], [/invalid_text|invalid_details/, "text"], [/own_challenge/, "ownChallenge"],
  [/too_many_reports|rate_limited/, "tooManyReports"], [/\bfull\b/, "full"], [/\bclosed\b/, "closed"], [/\bcreator\b/, "creator"], [/not_found/, "notFound"],
];
export function challengeError(e: unknown): ChallengeError {
  const m = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  return ERRORS.find(([re]) => re.test(m))?.[1] ?? "generic";
}
/** A challenge that can't be opened: not mine, wrong link, or challenges switched off again in the database. */
const isGone = (e: unknown) => /not_found|challenges_off/.test(String((e as { message?: unknown } | null)?.message ?? ""));

export const challengesService = {
  /** null when challenges are off (in the database) or nobody is logged in. */
  async status(): Promise<ChallengeHome | null> {
    const s = await call<StatusDb>("my_challenge_status");
    if (!s || !s.on) return null;
    return {
      rules: { ...RULES_V5, ...(s.rules ?? {}) }, canCreate: !!s.can_create, canCreateRated: !!s.can_create_rated, openCreated: s.open_created ?? 0,
      ratedThisMonth: s.rated_this_month ?? 0, xpThisMonth: s.xp_this_month ?? 0, toConfirm: s.to_confirm ?? 0, invites: s.invites ?? 0,
    };
  },
  async mine(): Promise<MyChallenge[]> { return (await call<MyChallenge[] | null>("my_challenges")) ?? []; },
  async open(): Promise<OpenChallenge[]> { return (await call<OpenChallenge[] | null>("open_challenges")) ?? []; },
  /** null when I can't open it (wrong link, blocked, or not for me). */
  async detail(id: string, code?: string | null): Promise<ChallengeDetail | null> {
    if (!UUID.test(id)) return null;
    try { return await call<ChallengeDetail>("challenge_detail", { _id: id, _code: code ?? null }); }
    catch (e) { if (isGone(e)) return null; throw e; }
  },
  async create(i: ChallengeInput, rulesAccepted: boolean): Promise<string> { return call<string>("create_challenge", { ...challengeArgs(i), _rules_accepted: rulesAccepted }); },
  async update(id: string, i: ChallengeInput): Promise<{ changed: string[]; status: ChallengeStatus }> {
    const { _kind, _title, _starts_at, _meeting_place, _distance_m, _places, _open_city, _message, _route_url, _laps } = challengeArgs(i);
    return call("update_challenge", { _id: id, _kind, _title, _starts_at, _meeting_place, _distance_m, _places, _open_city, _message, _route_url, _laps });
  },
  async cancel(id: string) { await call("cancel_challenge", { _id: id }); },
  async candidates(id: string): Promise<InviteCandidate[]> { return (await call<InviteCandidate[] | null>("challenge_invite_candidates", { _id: id })) ?? []; },
  async invite(id: string, userIds: string[]): Promise<number> { return call<number>("invite_to_challenge", { _id: id, _user_ids: userIds }); },
  async accept(id: string, code: string | null | undefined, rulesAccepted: boolean): Promise<{ status: string; already: boolean }> {
    return call("accept_challenge", { _id: id, _code: code ?? null, _rules_accepted: rulesAccepted });
  },
  async leave(id: string) { await call("leave_challenge", { _id: id }); },
  async checkIn(id: string, code: string): Promise<CheckInResult> { return call("challenge_check_in", { _id: id, _code: code }); },
  async undoCheckIn(id: string, userId: string) { await call("challenge_undo_check_in", { _id: id, _user_id: userId }); },
  async writeOrder(id: string, rows: OrderRow[]): Promise<number> { return call<number>("challenge_write_order", { _id: id, _rows: rows }); },
  async confirm(id: string): Promise<{ applied: boolean }> { return call("confirm_challenge_order", { _id: id }); },
  async dispute(id: string, reason: DisputeReason, text: string) { await call("dispute_challenge_order", { _id: id, _reason: reason, _text: text.trim() || null }); },
  async notices(): Promise<ChallengeNotice[]> { return (await call<ChallengeNotice[] | null>("my_challenge_notices")) ?? []; },
  async report(id: string, reason: ChallengeReportReason, details: string, code?: string | null) {
    await call("report_challenge", { _id: id, _reason: reason, _details: details.trim() || null, _code: code ?? null });
  },
  async hide(id: string, hidden = true) { await call("hide_challenge", { _id: id, _hidden: hidden }); },
};
