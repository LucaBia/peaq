import { isPhone } from "@/lib/app/account";
import type { AppEvent } from "@/lib/app/events";
import { LEAGUES, type League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Full signup to a race (docs/sql/19): the window of the registrations, the price after my credits, the payment by an
 * external link, the waiting list with its 12-hour offers, and cancelling with or without refund. Every rule is decided
 * by the database; here it is only read and explained. The functions are newer than the generated types: they go
 * through a cast, which goes away when the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;

/** What `event_registration` answers. */
export type RegistrationDb = {
  status: string | null; league: string | null; taken: number; capacity: number | null; price_cents: number; my_price_cents: number | null;
  half_credits: number; free_credits: number; opens_at: string; closes_at: string; refund_until: string; offered_until: string | null;
  waiting_position: number | null; payment_status: string | null; payment_url: string | null; emergency_name: string | null; emergency_phone: string | null;
};
/** My side of a race with full signup. Dates are already mine: `opensAt` counts the early access of my Tappa, `refundUntil` its later deadline. */
export type Registration = {
  status: string | null; league: League | null; taken: number; capacity: number | null;
  /** Price of the race, and what I was asked once my credit was applied (null until I sign up). */
  priceCents: number; myPriceCents: number | null; halfCredits: number; freeCredits: number;
  opensAt: string; closesAt: string; refundUntil: string; offeredUntil: string | null; waitingPosition: number | null;
  paymentStatus: string | null;
  /** The external payment page, only while my payment is awaited and only if it is an https address. */
  paymentUrl: string | null; emergencyName: string | null; emergencyPhone: string | null;
};
const isLeague = (l: string | null): l is League => !!l && (LEAGUES as readonly string[]).includes(l);
export const toRegistration = (d: RegistrationDb): Registration => ({
  status: d.status, league: isLeague(d.league) ? d.league : null, taken: d.taken ?? 0, capacity: d.capacity, priceCents: d.price_cents ?? 0, myPriceCents: d.my_price_cents,
  halfCredits: d.half_credits ?? 0, freeCredits: d.free_credits ?? 0, opensAt: d.opens_at, closesAt: d.closes_at, refundUntil: d.refund_until,
  offeredUntil: d.offered_until, waitingPosition: d.waiting_position, paymentStatus: d.payment_status,
  paymentUrl: d.payment_url && /^https:\/\/\S+$/.test(d.payment_url) ? d.payment_url : null, emergencyName: d.emergency_name, emergencyPhone: d.emergency_phone,
});

/**
 * Where I stand with a race, in the order the database checks it (register_for_event, cancel_registration):
 * my own registration first, then the start, the admin switch, the window, an offer, the spots.
 * `paused` = registrations switched off from the panel, or the date still to be announced.
 * `waiting_closed` = I am on the waiting list but no spot is being offered (registrations closed or switched off).
 */
export type SignupState =
  | "checked_in" | "done" | "removed" | "started" | "confirmed" | "pending_payment" | "waiting" | "waiting_closed"
  | "paused" | "not_open" | "closed" | "offered" | "full" | "open";

export function signupState(
  r: Pick<Registration, "status" | "taken" | "capacity" | "opensAt" | "closesAt" | "offeredUntil">, e: Pick<AppEvent, "signupOpen" | "startsAt">, now = Date.now(),
): SignupState {
  const s = r.status;
  if (s === "checked_in") return "checked_in";
  if (s === "finished" || s === "dnf" || s === "dns") return "done";
  // Removed by an admin, or the race was cancelled: the database lets nobody back in alone ("locked").
  if (s === "cancelled_by_admin" || s === "cancelled_event") return "removed";
  if (e.startsAt !== null && Date.parse(e.startsAt) <= now) return "started";
  if (s === "confirmed" || s === "pending_payment") return s;
  const shut = !e.signupOpen || e.startsAt === null ? "paused" : now < Date.parse(r.opensAt) ? "not_open" : now >= Date.parse(r.closesAt) ? "closed" : null;
  if (s === "waiting") return shut ? "waiting_closed" : "waiting";
  if (shut) return shut;
  // An offer past its 12 hours is already gone, even if this copy of the registration is a little old.
  if (s === "offered" && r.offeredUntil && Date.parse(r.offeredUntil) > now) return "offered";
  return r.capacity != null && r.taken >= r.capacity ? "full" : "open";
}

/** What the bottom bar offers in each state: one main action, one way out, or a switched-off button that says why. Null = no bar. */
export type SignupBar = {
  primary: "signup" | "waitlist" | "accept" | "pay" | null; secondary: "cancel" | "leave" | "decline" | null;
  off: "not_open" | "closed" | "paused" | "started" | "removed" | null;
};
export function signupBar(state: SignupState): SignupBar | null {
  const bar = (primary: SignupBar["primary"], secondary: SignupBar["secondary"] = null): SignupBar => ({ primary, secondary, off: null });
  switch (state) {
    case "checked_in": case "done": return null;
    case "open": return bar("signup");
    case "full": return bar("waitlist");
    case "offered": return bar("accept", "decline");
    case "pending_payment": return bar("pay", "cancel");
    case "confirmed": return bar(null, "cancel");
    case "waiting": case "waiting_closed": return bar(null, "leave");
    default: return { primary: null, secondary: null, off: state };
  }
}
/** The states from which the signup form can be sent: a free spot, the waiting list, or an offer to accept. */
export const canSignUp = (state: SignupState): state is "open" | "full" | "offered" => state === "open" || state === "full" || state === "offered";

/**
 * What I will be asked, as register_for_event computes it: a free race costs nothing; a "gara gratis" credit is used
 * only when I ask for it; otherwise a half-price credit applies by itself (half, rounded up to the cent).
 */
export type Price = { cents: number; credit: "free" | "half_price" | null };
export function priceFor(priceCents: number, credits: { half: number; free: number }, useFree: boolean): Price {
  if (priceCents <= 0) return { cents: 0, credit: null };
  if (useFree && credits.free > 0) return { cents: 0, credit: "free" };
  if (credits.half > 0) return { cents: Math.floor((priceCents + 1) / 2), credit: "half_price" };
  return { cents: priceCents, credit: null };
}

/**
 * What cancelling means right now, to say it before the athlete confirms (cancel_registration decides it again):
 * `leave` the waiting list, `decline` an offer, `unpaid` (nothing paid yet), `refund` (paid, within the deadline),
 * `no_refund` (paid, deadline passed), `nothing` (confirmed without a payment: free race or a "gara gratis" credit).
 * `credit` says whether the credit used for this race comes back or stays spent.
 */
export type CancelInfo = { kind: "leave" | "decline" | "unpaid" | "refund" | "no_refund" | "nothing"; credit: "back" | "lost" | null; inTime: boolean };
export function cancelInfo(r: Pick<Registration, "status" | "priceCents" | "myPriceCents" | "paymentStatus" | "refundUntil">, now = Date.now()): CancelInfo {
  if (r.status === "waiting") return { kind: "leave", credit: null, inTime: true };
  if (r.status === "offered") return { kind: "decline", credit: null, inTime: true };
  const usedCredit = r.priceCents > 0 && r.myPriceCents != null && r.myPriceCents < r.priceCents;
  // Only a confirmed registration has a deadline: before the payment the spot is given back as it was taken.
  const inTime = r.status !== "confirmed" || now <= Date.parse(r.refundUntil);
  const credit = usedCredit ? (inTime ? "back" : "lost") : null;
  if (r.status === "pending_payment") return { kind: "unpaid", credit, inTime };
  return { kind: r.paymentStatus === "paid" ? (inTime ? "refund" : "no_refund") : "nothing", credit, inTime };
}

/** The label of a race of mine that is not a confirmed spot yet, for «Le mie gare». Null for a confirmed one (no label). */
export type MineLabel = "toPay" | "waiting" | "offered";
export const mineLabel = (status: string | null | undefined): MineLabel | null =>
  status === "pending_payment" ? "toPay" : status === "waiting" ? "waiting" : status === "offered" ? "offered" : null;

/**
 * The phone of the emergency contact as register_for_event accepts it (digits and the usual separators, an optional +
 * in front, 6 to 30 characters) and as «Dati personali» does (six digits at least), so the same number is fine in both.
 */
export const isEmergencyPhone = (v: string) => /^\+?[0-9 ().-]{6,30}$/.test(v.trim()) && isPhone(v);
/** What is missing in the emergency contact, or null: name and phone are both required (120 characters at most for the name). */
export function emergencyProblem(name: string, phone: string): "name" | "phone" | "phoneFormat" | null {
  const n = name.trim(), p = phone.trim();
  if (!n || n.length > 120) return "name";
  if (!p) return "phone";
  return isEmergencyPhone(p) ? null : "phoneFormat";
}

/** The answers of register_for_event and cancel_registration, and the errors the screens explain. */
export type RegisterOutcome = "confirmed" | "pending_payment" | "waiting";
export type CancelOutcome = "refund" | "no_refund" | "cancelled";
const ERRORS = ["not_open", "emergency_required", "invalid_league", "not_your_league", "locked", "already", "no_free_credit", "incomplete_profile", "closed"] as const;
export type RegisterError = (typeof ERRORS)[number] | "generic";
/** The code of a database error ("closed", "not_your_league"…): the whole message, so a longer one that only contains the word stays "generic". */
export const registerError = (e: unknown): RegisterError => {
  const message = ((e as { message?: string } | null)?.message ?? "").trim();
  return ERRORS.find((code) => code === message) ?? "generic";
};

/** A credit still to use: a free race or a half-price one, with where it comes from and until when it is valid. */
export type Credit = { id: string; kind: "free" | "half_price"; source: string; stage: number | null; expiresAt: string | null };
type CreditDb = { id: string; kind: string; source: string; stage: number | null; expires_at: string | null };

export const registrationService = {
  /** Null when the race is not published (or nobody is signed in). */
  async get(eventId: string): Promise<Registration | null> {
    const { data, error } = await rpc(fn("event_registration"), { _event_id: eventId });
    if (error) throw error;
    return data ? toRegistration(data as RegistrationDb) : null;
  },
  /** Signs up, joins the waiting list when the race is full, or accepts an offer. Throws the codes of `registerError`. */
  async register(eventId: string, v: { league: League | null; emergencyName: string; emergencyPhone: string; useFree: boolean }): Promise<RegisterOutcome> {
    const { data, error } = await rpc(fn("register_for_event"), { _event_id: eventId, _league: v.league, _emergency_name: v.emergencyName.trim(), _emergency_phone: v.emergencyPhone.trim(), _use_free: v.useFree });
    if (error) throw error;
    return data as RegisterOutcome;
  },
  /** Cancels my registration, leaves the waiting list or declines an offer. Throws "locked" or "closed" (race started). */
  async cancel(eventId: string): Promise<CancelOutcome> {
    const { data, error } = await rpc(fn("cancel_registration"), { _event_id: eventId });
    if (error) throw error;
    return data as CancelOutcome;
  },
  async credits(): Promise<Credit[]> {
    return (await rows<CreditDb>(fn("my_credits"))).filter((c): c is CreditDb & { kind: Credit["kind"] } => c.kind === "free" || c.kind === "half_price")
      .map((c) => ({ id: c.id, kind: c.kind, source: c.source, stage: c.stage, expiresAt: c.expires_at }));
  },
};

/** An amount in cents as euros, in the app language: "10,00 €" in Italian, "€10.00" in English. */
export const euros = (cents: number, lang: "it" | "en" | (string & {})) => (cents / 100).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { style: "currency", currency: "EUR" });
