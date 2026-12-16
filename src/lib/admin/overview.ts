import { rpc, type DbFunction } from "@/lib/app/rpc";
import { signupFromApp, signupIsOpen, type AdminEvent, type EventInput, type Registration, type WaveInput } from "./extra";
import { signupWindow } from "./payments";

/**
 * «Cose da sistemare» of the dashboard (Figma «Admin» F0) and the overview of one race (F1b). The list is worked out
 * by the database at every opening (docs/sql/25-admin.sql, `admin_attention`): it is a set of rules, not of notices.
 * The steps, the checklist and the dates of a race are worked out here from its fields: nothing of them is saved.
 */
export type AttentionKind = "signup_closed" | "below_min" | "no_start" | "results_missing" | "results_preview";
export type AttentionEvent = { event_id: string; title: string; starts_at: string; kind: AttentionKind | (string & {}); n: number | null; of: number | null };
type Money = { n: number; cents: number };
export type Attention = {
  payments_pending: Money; payments_to_refund: Money; collected_month_cents: number;
  documents_pending: { n: number; oldest: string | null }; documents_to_delete: number;
  reports_athletes: number; reports_lobby: number; reports_clubs: number;
  events: AttentionEvent[];
  /** The challenges (docs/sql/55): to approve, with «Non è giusto», reported, alerts. Shown only while they are open. */
  challenges?: ChallengeAttention;
};
export type ChallengeAttention = { to_review: { n: number; oldest: string | null }; disputed: number; reports: number; alerts: number };
/** How many lines the challenges add to «Cose da sistemare». */
export const challengeAttentionCount = (c: ChallengeAttention | undefined) =>
  c ? [c.to_review.n, c.disputed, c.reports, c.alerts].filter((n) => n > 0).length : 0;

/** How many lines «Cose da sistemare» has: one per kind of thing waiting, one per race with something to look at. */
export const attentionCount = (a: Attention) =>
  [a.payments_to_refund.n, a.payments_pending.n, a.documents_pending.n, a.documents_to_delete, a.reports_athletes, a.reports_lobby, a.reports_clubs].filter((n) => n > 0).length + a.events.length;

export const adminAttention = {
  /** Newer than the generated types: the cast goes away when they are regenerated. */
  async get(): Promise<Attention> {
    const { data, error } = await rpc("admin_attention" as DbFunction);
    if (error) throw error;
    return data as Attention;
  },
};

const HOUR = 3_600_000;
/** The lobby opens 24 hours before the start and closes 24 hours after it (docs/sql/21). */
export const lobbyWindow = (startsAt: string) => ({ opens: new Date(Date.parse(startsAt) - 24 * HOUR).toISOString(), closes: new Date(Date.parse(startsAt) + 24 * HOUR).toISOString() });

export type StepKey = "draft" | "published" | "signup" | "lobby" | "race" | "results";
export type Step = { key: StepKey; state: "done" | "current" | "todo"; at: string | null };
type StepEvent = Pick<AdminEvent, "status" | "signup_mode" | "signup_open" | "starts_at" | "date_tbd" | "registration_opens_at" | "registration_closes_at">;
/**
 * Where a race is on its way from draft to published results. A step is reached from what the race is now: the last
 * one reached is the current one, those before it are done (signups closed again before the start count as done).
 * «signup» is there only for a race athletes get into from the app. A cancelled race is back at the first step.
 */
export function eventSteps(e: StepEvent, opts: { hasResults: boolean; now?: number }): Step[] {
  const now = opts.now ?? Date.now();
  const live = e.status === "published", dated = live && !e.date_tbd;
  const start = Date.parse(e.starts_at);
  const steps: { key: StepKey; reached: boolean; at: string | null }[] = [
    { key: "draft", reached: true, at: null },
    { key: "published", reached: live, at: null },
    ...(signupFromApp(e) ? [{ key: "signup" as const, reached: signupIsOpen(e), at: e.signup_mode === "register" && !e.date_tbd ? signupWindow(e).opens : null }] : []),
    { key: "lobby", reached: dated && now >= start - 24 * HOUR, at: e.date_tbd ? null : lobbyWindow(e.starts_at).opens },
    { key: "race", reached: dated && now >= start, at: e.date_tbd ? null : e.starts_at },
    { key: "results", reached: live && opts.hasResults, at: null },
  ];
  const last = steps.reduce((acc, s, i) => (s.reached ? i : acc), 0);
  return steps.map((s, i) => ({ key: s.key, state: i < last ? "done" : i === last ? "current" : "todo", at: s.at }));
}

export type CheckKey = "date" | "places" | "starts" | "meeting" | "startTimes" | "distance" | "route" | "photo" | "briefing" | "payLink";
type CheckEvent = Pick<AdminEvent, "route_url" | "starts_at" | "date_tbd" | "meeting_point" | "capacity" | "image_path" | "briefing" | "event_waves" | "signup_mode" | "price_cents" | "payment_url">
  & Partial<Pick<AdminEvent, "format" | "distance_m" | "lap_m" | "laps">>;
/**
 * The km the results calculation gives every finisher (docs/sql/29, peaq_compute_core): the distance, or lap × laps;
 * in a race with elimination the lap alone (the laps done count). Without them the km are 0 and give no XP: a lap
 * length alone (the pilot relay shows «Anello 2370 m») is not enough.
 */
const hasKm = (e: Partial<Pick<AdminEvent, "format" | "distance_m" | "lap_m" | "laps">>) =>
  e.distance_m != null || (e.lap_m != null && (e.laps != null || e.format === "elimination"));
export type Check = { key: CheckKey; done: boolean; required: boolean };
/**
 * What a race should have before athletes see it, read from its fields (Figma F1b: «checklist calcolata dai campi
 * compilati, non salvata»). The first three are required (decision of 8 December, docs/sql/29): without a date (or
 * «date to be fixed»), the number of places or at least one start, the database refuses to publish. The rest is advice.
 * The payment link is asked only where athletes pay from the app's signup.
 */
export function eventChecklist(e: CheckEvent): Check[] {
  const paid = e.signup_mode === "register" && e.price_cents > 0;
  return [
    { key: "date", required: true, done: e.date_tbd || !!e.starts_at },
    { key: "places", required: true, done: e.capacity != null },
    { key: "starts", required: true, done: e.event_waves.length > 0 },
    { key: "meeting", required: false, done: !!e.meeting_point?.trim() },
    { key: "startTimes", required: false, done: e.event_waves.length > 0 && e.event_waves.every((w) => !!w.starts_at) },
    { key: "distance", required: false, done: hasKm(e) },
    { key: "route", required: false, done: !!e.route_url },
    { key: "photo", required: false, done: !!e.image_path },
    { key: "briefing", required: false, done: !!e.briefing?.trim() },
    ...(paid ? [{ key: "payLink" as const, required: false, done: !!e.payment_url }] : []),
  ];
}
/** What stops the race from being published (empty: it can be published). The database checks the same (error "publish_incomplete"). */
export const publishMissing = (e: CheckEvent): CheckKey[] => eventChecklist(e).filter((c) => c.required && !c.done).map((c) => c.key);

export type DateKey = "regOpens" | "regCloses" | "lobbyOpens" | "start" | "lobbyCloses";
/**
 * The moments of a race that happen by the clock, in order. Registration dates only for a race with full signup
 * (a free confirmation opens and closes with the admin's switch). Nothing for a race whose date is still to be fixed.
 */
export function eventDates(e: Pick<AdminEvent, "starts_at" | "date_tbd" | "signup_mode" | "registration_opens_at" | "registration_closes_at">): { key: DateKey; at: string }[] {
  if (e.date_tbd) return [];
  const lobby = lobbyWindow(e.starts_at), reg = e.signup_mode === "register" ? signupWindow(e) : null;
  const list: { key: DateKey; at: string }[] = [
    ...(reg ? [{ key: "regOpens" as const, at: reg.opens }, { key: "regCloses" as const, at: reg.closes }] : []),
    { key: "lobbyOpens", at: lobby.opens }, { key: "start", at: e.starts_at }, { key: "lobbyCloses", at: lobby.closes },
  ];
  return list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Who waits for a spot, oldest first, those with an offered spot on top. The real order of the offers is the database's (Tappa 5 and up first). */
export const waitingList = (list: Registration[]) =>
  list.filter((r) => r.status === "waiting" || r.status === "offered")
    .sort((a, b) => Number(b.status === "offered") - Number(a.status === "offered") || Date.parse(a.created_at) - Date.parse(b.created_at));

/**
 * A copy of a race to save as a new draft (Figma F1b «Duplicate»): same fields and same starts, no athletes. The
 * dates of the registrations are not copied: they belong to the date of the old race. The programme of the day and
 * the rules of the race (docs/sql/30) are copied when the race has them, as the form writes them.
 */
type ScriptColumns = { day_schedule?: string | null; race_rules?: string | null };
export function duplicateEvent(e: AdminEvent & ScriptColumns, suffix: string): { input: EventInput & ScriptColumns; waves: WaveInput[] } {
  const title = `${e.title.slice(0, 120 - suffix.length - 1)} ${suffix}`;
  return {
    input: {
      title, description: e.description, discipline: e.discipline, starts_at: e.starts_at, date_tbd: e.date_tbd, city_id: e.city_id, location: e.location,
      meeting_point: e.meeting_point, capacity: e.capacity, min_participants: e.min_participants, invite_only: e.invite_only, price_cents: e.price_cents,
      format: e.format, distance_m: e.distance_m, lap_m: e.lap_m, laps: e.laps, briefing: e.briefing, image_path: e.image_path, signup_mode: e.signup_mode,
      route_url: e.route_url ?? null,
      ...(e.elevation_m != null && { elevation_m: e.elevation_m }), ...(e.terrain != null && { terrain: e.terrain }),
      ...(e.day_schedule != null && { day_schedule: e.day_schedule }), ...(e.race_rules != null && { race_rules: e.race_rules }),
      ...(e.signup_mode === "register" && { payment_url: e.payment_url ?? null, registration_opens_at: null, registration_closes_at: null }),
    },
    waves: e.event_waves.map((w) => ({ leagues: w.leagues, starts_at: w.starts_at })),
  };
}

/**
 * What «Annulla la gara» does to the athletes, as the database does it (docs/sql/30, `events_cancelled`, with
 * `registrations_closed` of docs/sql/19 and 27): every registration closes, waiting list included; who holds a spot (to
 * pay, in the race, checked in, a spot offered) gets the message «la gara è stata annullata» in the app; the payments
 * that had arrived go to «da rimborsare». Nothing of it comes back if the race goes back to draft.
 */
const SPOT_ON_CANCEL = ["pending_payment", "confirmed", "checked_in", "offered"];
export function cancelEffects(regs: { status: string }[], payments: { status: string; registration_status: string | null }[]) {
  return {
    notified: regs.filter((r) => SPOT_ON_CANCEL.includes(r.status)).length,
    waiting: regs.filter((r) => r.status === "waiting").length,
    toRefund: payments.filter((p) => p.status === "paid" && [...SPOT_ON_CANCEL, "waiting"].includes(p.registration_status ?? "")).length,
  };
}

/**
 * True when what the admin wrote is the name asked for: capitals, accents, spaces and signs («·», quotes, dashes) don't
 * count, so «prova generale staffetta pilota» is «Prova generale · staffetta pilota». An empty name never matches.
 */
export function sameName(written: string, name: string): boolean {
  const norm = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return norm(name) !== "" && norm(written) === norm(name);
}

/** Signups created on each of the last 14 days, today included (docs/sql/40, `admin_signups_14d`): for the chart of the dashboard. */
export type SignupDay = { day: string; n: number };
export const adminSignups = {
  /** Newer than the generated types. Throws until docs/sql/40 is on the database: the dashboard then leaves the chart out. */
  async last14(): Promise<SignupDay[]> {
    const { data, error } = await rpc("admin_signups_14d" as DbFunction);
    if (error) throw error;
    return ((data ?? []) as SignupDay[]).map((r) => ({ day: String(r.day), n: Number(r.n) }));
  },
};

/**
 * Where the quick actions of the dashboard lead (Figma F0), only to pages that exist: the race whose results are
 * waiting (the first of «Cose da sistemare»), the race of the day (the one running now, else the next published one
 * with a date) and the payments to refund. A missing target comes back as null: the button is then drawn off, with
 * the reason.
 */
export function quickTargets(a: Attention | undefined, events: Pick<AdminEvent, "id" | "status" | "starts_at" | "date_tbd">[], now = Date.now()) {
  const results = (a?.events ?? []).find((l) => l.kind === "results_missing" || l.kind === "results_preview")?.event_id ?? null;
  const dated = events.filter((e) => e.status === "published" && !e.date_tbd).map((e) => ({ id: e.id, at: Date.parse(e.starts_at) })).sort((x, y) => x.at - y.at);
  const running = dated.filter((e) => e.at <= now && now < e.at + 6 * HOUR).pop();
  const next = dated.find((e) => e.at > now);
  return { results, raceDay: (running ?? next)?.id ?? null, toRefund: a?.payments_to_refund.n ?? 0 };
}
