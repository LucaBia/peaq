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
};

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
