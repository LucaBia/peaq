import { supabase } from "@/integrations/supabase/client";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Pannello › Documenti › Richieste di tessera PEAQ (docs/sql/28): the requests the athletes send from the app, and the
 * admin's answer. «Done» needs the card number (the expiry, if empty, is one year from today) and creates the approved
 * card among the athlete's documents; «rejected» needs the reason, which the athlete reads.
 * Functions not in the generated types yet.
 */
const fn = (name: string) => name as DbFunction;

export type AdminMembershipRequest = {
  id: string; user_id: string; username: string | null; email: string | null; full_name: string; date_of_birth: string; birth_place: string;
  tax_code: string; address: string; status: "received" | "done" | "rejected"; card_number: string | null; reject_reason: string | null;
  created_at: string; handled_at: string | null; handled_by_username: string | null;
};
export type MembershipFilter = "received" | "done" | "rejected" | "all";
export type HandleError = "not_pending" | "invalid_expiry" | "invalid_card_number" | "invalid_reason";

/** What stops the answer before asking the database; null when it can be saved. */
export function handleProblem(kind: "done" | "rejected", v: { cardNumber: string; reason: string }): "needNumber" | "needReason" | null {
  if (kind === "done") return v.cardNumber.trim() ? null : "needNumber";
  return v.reason.trim() ? null : "needReason";
}
export function handleError(e: unknown): HandleError | null {
  const m = (e as { message?: string } | null)?.message ?? "";
  return (["not_pending", "invalid_expiry", "invalid_card_number", "invalid_reason"] as const).find((c) => m.includes(c)) ?? null;
}
/** True when the error says the function is not in the database yet (script 28 not run). */
export const missingFunction = (e: unknown) => /admin_list_membership_requests|schema cache|does not exist|Could not find the function/i.test((e as { message?: string } | null)?.message ?? "");

export const adminMembership = {
  list: (filter: MembershipFilter) => rows<AdminMembershipRequest>(fn("admin_list_membership_requests"), { _status: filter === "all" ? null : filter }),
  async handle(id: string, v: { status: "done"; cardNumber: string; expiresOn: string } | { status: "rejected"; reason: string }) {
    const args = v.status === "done"
      ? { _id: id, _status: "done", _card_number: v.cardNumber.trim(), _expires_on: v.expiresOn || null, _reason: null }
      : { _id: id, _status: "rejected", _card_number: null, _expires_on: null, _reason: v.reason.trim() };
    const { error } = await rpc(fn("admin_handle_membership_request"), args);
    if (error) throw error;
  },
  /**
   * The sport of each certificate (docs/sql/28: athletics or cycling), read from the table, which admins can read.
   * Empty when the column is not there yet: the page then shows no sport.
   */
  async certificateSports(ids: string[]): Promise<Record<string, "run" | "bike" | null>> {
    if (!ids.length) return {};
    const r = await supabase.from("athlete_documents").select("id, sport" as "id").in("id", ids);
    if (r.error) return {};
    return Object.fromEntries(((r.data ?? []) as unknown as { id: string; sport: "run" | "bike" | null }[]).map((d) => [d.id, d.sport]));
  },
};
