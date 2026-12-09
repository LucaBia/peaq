import { rows, type DbFunction } from "@/lib/app/rpc";
import type { Payment } from "./payments";

/**
 * Two columns of the athletes of a race (Figma «Admin» F3, decision of 9 December): «Pagato» and «Rating». The rating
 * comes from docs/sql/40 (`admin_event_ratings`); without that script the column is simply left out. «Pagato» is read
 * from the payments the page already has. Certificate and card are not here: the pilot doesn't need them.
 */
export type RatingRow = { user_id: string; run_rating: number | null; bike_rating: number | null };
export const adminRatings = {
  /** Newer than the generated types: the cast goes away when they are regenerated. */
  list: (eventId: string) => rows<RatingRow>("admin_event_ratings" as DbFunction, { _event_id: eventId }),
  /** The weekly km band chosen with «Non lo so» at sign-up (docs/sql/46); without that script the line is left out. */
  weekly: (eventId: string) => rows<WeeklyRow>("admin_event_weekly" as DbFunction, { _event_id: eventId }),
};

export type WeeklyRow = { user_id: string; run_weekly_band: number | null; bike_weekly_band: number | null };
/** The bands of the sign-up (rules version 3): km a week, run and bike. The same in every language. */
const WEEKLY = { run: ["< 10", "10–25", "25–50", "> 50"], bike: ["< 50", "50–150", "150–300", "> 300"] } as const;
/**
 * «10–25»: the km a week of who didn't declare a time, for the race's sport (a race for both sports shows the run one,
 * then the bike one). Null when the athlete declared a time or skipped the question.
 */
export function weeklyText(w: WeeklyRow | undefined, discipline: string): string | null {
  if (!w) return null;
  const run = w.run_weekly_band ? WEEKLY.run[w.run_weekly_band - 1] ?? null : null;
  const bike = w.bike_weekly_band ? WEEKLY.bike[w.bike_weekly_band - 1] ?? null : null;
  return discipline === "bike" ? bike : discipline === "run" ? run : run ?? bike;
}
/** The band itself (1–4) for the race's sport, to put who runs more first among those without a declared time. */
export const weeklyBand = (w: WeeklyRow | undefined, discipline: string): number =>
  (discipline === "bike" ? w?.bike_weekly_band : w?.run_weekly_band ?? (discipline === "run" ? null : w?.bike_weekly_band)) ?? 0;

/**
 * The rating of the race's sport: «412». A race for both sports shows run and bike («412 / 388»); an athlete without
 * one of them (no row yet) gets a dash for it, and without any, null.
 */
export function ratingText(r: RatingRow | undefined, discipline: string): string | null {
  if (!r) return null;
  const run = r.run_rating, bike = r.bike_rating;
  if (discipline === "run") return run != null ? String(run) : null;
  if (discipline === "bike") return bike != null ? String(bike) : null;
  return run == null && bike == null ? null : `${run ?? "—"} / ${bike ?? "—"}`;
}

export type PaidKey = "paid" | "toPay" | "toRefund" | "refunded" | "failed";
const PAID: Record<string, PaidKey> = { paid: "paid", pending: "toPay", to_refund: "toRefund", refunded: "refunded", failed: "failed" };
/** The latest payment of every athlete of the race, by the user id: the one that says where the money is now. */
export function paymentByUser(list: Pick<Payment, "user_id" | "status" | "created_at">[]): Map<string, PaidKey> {
  const latest = new Map<string, { at: number; key: PaidKey }>();
  for (const p of list) {
    const key = PAID[p.status];
    const at = Date.parse(p.created_at);
    if (key && p.user_id && (!latest.has(p.user_id) || at > latest.get(p.user_id)!.at)) latest.set(p.user_id, { at, key });
  }
  return new Map([...latest].map(([u, v]) => [u, v.key]));
}

/**
 * What «Rimetti in gara» does to the money of a closed registration (docs/sql/45, decided by Giovanni on 9 December, P09),
 * as the database does it, from the latest payment of the athlete in the race:
 *  · "toRefund": the payment to refund goes back to paid, the athlete is confirmed;
 *  · "paid": a payment kept after a late cancellation counts again, the athlete is confirmed;
 *  · "refunded" / "unpaid" (never arrived): the athlete goes back to «da pagare», with a new payment awaited;
 *  · "noPayment": a race with a price but no payment for this athlete (a free race from a credit, or added by hand): confirmed;
 *  · "none": a free race (no payments at all); "unknown": the payments couldn't be read.
 * In every case of a race with payments, a credit or a discount code used for it is tied to the registration again.
 */
export type RestoreMoney = "none" | "noPayment" | "paid" | "toRefund" | "refunded" | "unpaid" | "unknown";
export function restoreMoney(v: { register: boolean; priceCents: number | null | undefined; paymentsRead: boolean; latest: PaidKey | undefined }): RestoreMoney {
  if (!v.register) return "none";
  if (!v.paymentsRead) return "unknown";
  if (!v.latest) return (v.priceCents ?? 0) > 0 ? "noPayment" : "none";
  return v.latest === "paid" ? "paid" : v.latest === "toRefund" ? "toRefund" : v.latest === "refunded" ? "refunded" : "unpaid";
}
/** Whether, after «Rimetti in gara», the athlete has to pay again (and so is «da pagare» instead of confirmed). */
export const restoreToPay = (m: RestoreMoney) => m === "refunded" || m === "unpaid";
