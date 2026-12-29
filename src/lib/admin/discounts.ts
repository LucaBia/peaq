import { rows, rpc, type DbFunction } from "@/lib/app/rpc";
import { isCodeShape, normalizeCode } from "@/lib/app/registration";
import { romeToUtc } from "./time";

/**
 * Discount codes (docs/sql/27): an admin creates them, athletes type them in the signup form. A code takes off a
 * percentage or a fixed amount, on every race or on one; it can expire and have a maximum of uses; each athlete uses
 * it once. A code that is switched off is valid for nobody from that moment; who used it keeps the price paid.
 * The functions are newer than the generated types: they go through a cast until the types are regenerated.
 */
const fn = (name: string) => name as DbFunction;

/** The address of the «Codici sconto» page (src/routes/_authenticated/admin.discounts.tsx). */
export const DISCOUNTS_PATH = "/admin/discounts" as const;
export const NOTE_MAX = 200;

/** A row of `admin_discount_codes`: `uses` counts only the uses that still hold (not those freed by a refund). */
export type DiscountCode = {
  id: string; code: string; percent_off: number | null; amount_off_cents: number | null; event_id: string | null; event_title: string | null;
  expires_at: string | null; max_uses: number | null; active: boolean; note: string | null; uses: number; created_at: string; created_by_username: string | null;
};
/** A row of `admin_discount_uses`: who used the code, on which race, and whether it came back (`released_at`, a refund). */
export type DiscountUse = {
  id: string; user_id: string | null; username: string | null; event_id: string | null; event_title: string | null; discount_cents: number;
  registration_status: string | null; created_at: string; released_at: string | null;
};

/** What a code is right now: on, off by hand, past its date, or used up. */
export type CodeState = "active" | "off" | "expired" | "used_up";
export function codeState(c: Pick<DiscountCode, "active" | "expires_at" | "max_uses" | "uses">, now = Date.now()): CodeState {
  if (!c.active) return "off";
  if (c.expires_at && Date.parse(c.expires_at) <= now) return "expired";
  return c.max_uses != null && c.uses >= c.max_uses ? "used_up" : "active";
}

/** The form of a new code, as typed: the amount in euros ("5" or "5,50"), the expiry as a day and time in Italy. */
export type DiscountDraft = { code: string; kind: "percent" | "amount"; percent: string; euros: string; eventId: string; expires: string; maxUses: string; note: string };
export const emptyDraft: DiscountDraft = { code: "", kind: "percent", percent: "", euros: "", eventId: "", expires: "", maxUses: "", note: "" };
export type DiscountInput = { code: string; percentOff: number | null; amountOffCents: number | null; eventId: string | null; expiresAt: string | null; maxUses: number | null; note: string | null };
/** What is wrong in the form, in the order the fields appear, or null. */
export type DraftProblem = "needCode" | "badCode" | "needPercent" | "needAmount" | "badUses" | "badExpiry" | "pastExpiry" | "noteTooLong";

/** Euros as typed ("5", "5,5", "5.50") in cents, or null when it is not an amount above zero with at most two decimals. */
export function eurosToCents(v: string): number | null {
  const m = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(v.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

/** The form checked and turned into what the database receives: `{ problem }` when something is missing or wrong. */
export function draftToInput(d: DiscountDraft, now = Date.now()): { input: DiscountInput } | { problem: DraftProblem } {
  const code = normalizeCode(d.code);
  if (!code) return { problem: "needCode" };
  if (!isCodeShape(code)) return { problem: "badCode" };
  let percentOff: number | null = null, amountOffCents: number | null = null;
  if (d.kind === "percent") {
    const n = Number(d.percent.trim());
    if (!/^\d{1,3}$/.test(d.percent.trim()) || n < 1 || n > 100) return { problem: "needPercent" };
    percentOff = n;
  } else {
    amountOffCents = eurosToCents(d.euros);
    if (amountOffCents == null || amountOffCents > 1_000_000) return { problem: "needAmount" };
  }
  let maxUses: number | null = null;
  if (d.maxUses.trim()) {
    if (!/^\d{1,6}$/.test(d.maxUses.trim()) || Number(d.maxUses) < 1) return { problem: "badUses" };
    maxUses = Number(d.maxUses);
  }
  let expiresAt: string | null = null;
  if (d.expires.trim()) {
    expiresAt = romeToUtc(d.expires);
    if (!expiresAt) return { problem: "badExpiry" };
    if (Date.parse(expiresAt) <= now) return { problem: "pastExpiry" };
  }
  const note = d.note.trim();
  if (note.length > NOTE_MAX) return { problem: "noteTooLong" };
  return { input: { code, percentOff, amountOffCents, eventId: d.eventId || null, expiresAt, maxUses, note: note || null } };
}

/** The errors of admin_create_discount_code that the page explains; anything else is "generic". */
const CREATE_ERRORS = ["invalid_code", "invalid_discount", "invalid_uses", "invalid_expiry", "event_not_found", "too_long", "duplicate"] as const;
export type CreateError = (typeof CREATE_ERRORS)[number] | "generic";
export const createError = (e: unknown): CreateError => {
  const m = ((e as { message?: string } | null)?.message ?? "").trim();
  return CREATE_ERRORS.find((c) => c === m) ?? "generic";
};

export const adminDiscounts = {
  /** All the codes, newest first (500 at most). Throws when docs/sql/27 has not been run yet. */
  list: () => rows<DiscountCode>(fn("admin_discount_codes")),
  uses: (id: string) => rows<DiscountUse>(fn("admin_discount_uses"), { _id: id }),
  /** Returns the id of the new code. Throws the codes of `createError`. */
  async create(v: DiscountInput): Promise<string> {
    const { data, error } = await rpc(fn("admin_create_discount_code"), {
      _code: v.code, _percent_off: v.percentOff, _amount_off_cents: v.amountOffCents, _event_id: v.eventId, _expires_at: v.expiresAt, _max_uses: v.maxUses, _note: v.note,
    });
    if (error) throw error;
    return data as string;
  },
  async setActive(id: string, active: boolean): Promise<void> {
    const { error } = await rpc(fn("admin_set_discount_code_active"), { _id: id, _active: active });
    if (error) throw error;
  },
};
