import { RACE_TZ } from "@/lib/app/events";
import type { DocumentRow } from "@/lib/app/athlete";

/**
 * How a document looks to the athlete (Figma C3 and «N · B4 – Membership»): to upload, being checked, approved,
 * expired or rejected. An approved document whose date has passed is expired even before an admin marks it.
 */
export type DocState = "none" | "pending" | "approved" | "expired" | "rejected";
export type CertSport = "run" | "bike";
export const CERT_SPORTS: readonly CertSport[] = ["run", "bike"];

/** Today in Italy, as "2026-12-08": the expiry dates are days, not instants. */
export const todayIso = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: RACE_TZ });

/** The sport of a medical certificate (docs/sql/28). Those uploaded before have none: athletics, as the v1 was running only. */
export const certSport = (d: Pick<DocumentRow, "sport">): CertSport => (d.sport === "bike" ? "bike" : "run");

/** The latest medical certificate for a sport, or the latest membership card: the one the screens show. */
export function latestDoc(docs: DocumentRow[], kind: "medical_certificate" | "membership_card", sport?: CertSport): DocumentRow | null {
  const list = docs.filter((d) => d.doc_type === kind && (kind !== "medical_certificate" || !sport || certSport(d) === sport));
  return list.reduce<DocumentRow | null>((a, d) => (!a || d.created_at >= a.created_at ? d : a), null);
}

export function docState(d: Pick<DocumentRow, "status" | "expires_on"> | null, today = todayIso()): DocState {
  if (!d) return "none";
  if (d.status === "expired") return "expired";
  if (d.status === "rejected") return "rejected";
  if (d.status === "approved") return d.expires_on && d.expires_on < today ? "expired" : "approved";
  return "pending";
}
