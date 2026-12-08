import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Withdrawn on the day (docs/sql/30): the staff marks an athlete who checked in and dropped out; the results form then
 * proposes them as «ritirato» (dnf). The mark is undone with the button, or by undoing the check-in, and it can no
 * longer change once the athlete has a saved result. The functions are newer than the generated types.
 */
const fn = (name: string) => name as DbFunction;

/** The athletes marked as withdrawn in a race. Throws when the function is missing (script not run): the button then stays hidden. */
export async function withdrawals(eventId: string): Promise<Set<string>> {
  return new Set((await rows<{ user_id: string }>(fn("admin_withdrawals"), { _event_id: eventId })).map((r) => r.user_id));
}
/** Marks or unmarks. Throws "not_checked_in", "locked" (a saved result), "not_found". */
export async function setWithdrawn(eventId: string, userId: string, on: boolean): Promise<void> {
  const { error } = await rpc(fn("admin_set_withdrawn"), { _event_id: eventId, _user_id: userId, _withdrawn: on });
  if (error) throw error;
}
export type WithdrawError = "notCheckedIn" | "locked" | "generic";
export const withdrawError = (e: unknown): WithdrawError => {
  const m = (e as { message?: string } | null)?.message ?? "";
  return /not_checked_in/.test(m) ? "notCheckedIn" : /\blocked\b/.test(m) ? "locked" : "generic";
};

/**
 * For the results form: the outcome to propose for an athlete without a saved one. A withdrawn athlete comes as «dnf»;
 * a saved outcome always wins. (To be used in EventResults.tsx, where the empty outcome is built.)
 */
export const proposedOutcome = <T extends string>(saved: T | null | undefined, userId: string, withdrawn: ReadonlySet<string> | null | undefined): T | "dnf" | null =>
  saved ?? (withdrawn?.has(userId) ? "dnf" : null);
