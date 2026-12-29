import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import type { EventRow } from "@/lib/app/events";
import { inRace } from "./extra";

/**
 * Payments of the races with full signup (docs/sql/19). The athlete pays on an external page (the link written on the
 * race) and an admin marks here whether the money arrived; a real provider will later write the same rows by itself.
 * No card data: only the amount, a free label for the method and the status. The two functions are newer than the
 * generated types: they go through a cast until the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;

/** The address of the «Pagamenti» page (src/routes/_authenticated/admin.payments.tsx). */
export const PAYMENTS_PATH = "/admin/payments" as const;

export const PAYMENT_STATUSES = ["pending", "paid", "to_refund", "refunded", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
/** A row of `admin_list_payments`: the payment with its athlete, its race and the status of the registration it belongs to. */
export type Payment = {
  id: string; registration_id: string | null; event_id: string | null; event_title: string | null; user_id: string | null;
  /** Null once the account was deleted: the payment stays, without a name. */
  username: string | null; bib_number: number | null; email: string | null;
  amount_cents: number; refunded_cents: number; status: PaymentStatus | (string & {}); method_label: string | null;
  registration_status: string | null; created_at: string; updated_at: string;
};

/**
 * What an admin can write on a payment: awaited → arrived ("paid": the registration is confirmed) or not arrived
 * ("failed": the registration expires and the spot goes to the waiting list); to refund → refunded, once the money
 * has really gone back from the provider. Not arrived → arrived after all ("paid" on a "failed" payment, docs/sql/44):
 * the registration is already closed, so the money goes to «da rimborsare».
 */
export type PaymentAction = "paid" | "failed" | "refunded";
/** A registration that is over: cancelled by anyone, or expired. A late payment can only be refunded then. */
const closedRegistration = (s: string | null | undefined) => !!s && (s.startsWith("cancelled") || s === "expired");
/**
 * «Arrived late» is offered only when the registration is closed: if the athlete signed up again (same registration,
 * a new payment awaited), the old «non arrivato» payment has no action, and the admin marks the new one.
 */
export const paymentActions = (status: string, registrationStatus?: string | null): PaymentAction[] =>
  status === "pending" ? ["paid", "failed"] : status === "to_refund" ? ["refunded"] : status === "failed" && closedRegistration(registrationStatus) ? ["paid"] : [];

type Sum = { cents: number; n: number };
/** The numbers on top of the page: collected (paid and not to give back), still awaited, to refund, already refunded. */
export function paymentTotals(list: Pick<Payment, "status" | "amount_cents" | "refunded_cents">[]): { collected: Sum; pending: Sum; toRefund: Sum; refunded: Sum } {
  const sum = (status: PaymentStatus, of: (p: Pick<Payment, "amount_cents" | "refunded_cents">) => number = (p) => p.amount_cents): Sum => {
    const rows = list.filter((p) => p.status === status);
    return { cents: rows.reduce((s, p) => s + of(p), 0), n: rows.length };
  };
  return { collected: sum("paid"), pending: sum("pending"), toRefund: sum("to_refund"), refunded: sum("refunded", (p) => p.refunded_cents) };
}

/** The payments of one status ("all" keeps them all) whose athlete, email or race contains the text searched. */
export function filterPayments<P extends Pick<Payment, "status" | "username" | "email" | "event_title" | "bib_number">>(list: P[], status: "all" | PaymentStatus, q: string): P[] {
  const s = q.trim().toLowerCase();
  return list.filter((p) => (status === "all" || p.status === status)
    && (!s || [p.username, p.email, p.event_title, p.bib_number != null ? String(p.bib_number) : null].some((v) => (v ?? "").toLowerCase().includes(s))));
}

/**
 * The athletes of a race with full signup, counted as the database counts the spots (peaq_taken): `taken` is who is in
 * the race, who still has to pay and who holds an offered spot; the waiting list is apart.
 */
export function rosterCounts(list: { status: string }[]): { confirmed: number; toPay: number; waiting: number; offered: number; taken: number } {
  const count = (test: (status: string) => boolean) => list.filter((r) => test(r.status)).length;
  const confirmed = count(inRace), toPay = count((s) => s === "pending_payment"), offered = count((s) => s === "offered");
  return { confirmed, toPay, waiting: count((s) => s === "waiting"), offered, taken: confirmed + toPay + offered };
}

const DAY = 86_400_000;
/**
 * When the registrations of a race open and close for everybody, as the database computes it: the dates written on
 * the race, else 4 weeks before the start and 24 hours before it. (An athlete from Tappa 3 gets in a day earlier, from
 * Tappa 15 two days: that is added per athlete.)
 */
export function signupWindow(e: Pick<EventRow, "starts_at" | "registration_opens_at" | "registration_closes_at">): { opens: string; closes: string } {
  const start = Date.parse(e.starts_at);
  return { opens: e.registration_opens_at ?? new Date(start - 28 * DAY).toISOString(), closes: e.registration_closes_at ?? new Date(start - DAY).toISOString() };
}

/** A payment link as the database accepts it: an https address without spaces, 500 characters at most. */
export const isPaymentLink = (v: string) => v.length <= 500 && /^https:\/\/\S+$/.test(v);

export const adminPayments = {
  /** The latest 500 payments, to refund and awaited first; of one race when `eventId` is given (that also closes its offers that ran out). */
  list: (eventId?: string) => rows<Payment>(fn("admin_list_payments"), eventId ? { _event_id: eventId } : undefined),
  /** Throws "invalid_status" when the payment is no longer in the status the action starts from, "not_found" when it is gone. */
  async set(id: string, status: PaymentAction, method?: string): Promise<void> {
    const { error } = await rpc(fn("admin_set_payment"), { _payment_id: id, _status: status, ...(method?.trim() ? { _method: method.trim() } : {}) });
    if (error) throw error;
  },
};
