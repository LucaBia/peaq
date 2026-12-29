import { supabase } from "@/integrations/supabase/client";
import { rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Tessera PEAQ (Figma «N · B4 – Tessera PEAQ», docs/sql/28): the athlete asks for the card with the details needed to
 * put it in their name; the request stays «received» until an admin marks it done (the card then shows among the
 * documents, sports body «PEAQ») or rejected (with the reason). No payment in this step.
 * The table and the functions are not in the generated types yet.
 */
export type MembershipRequest = {
  id: string; status: "received" | "done" | "rejected"; full_name: string; created_at: string; handled_at: string | null;
  card_number: string | null; reject_reason: string | null;
};
/** `available` is false until docs/sql/28 is in the database: the app then hides the request and says it is not active yet. */
export type MembershipState = { available: boolean; request: MembershipRequest | null };

export type MembershipForm = { fullName: string; birthPlace: string; taxCode: string; address: string };

/** The Italian tax code: 16 characters, with the letters that replace digits when two people would have the same code. */
export const TAX_CODE_RE = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
export const normalizeTaxCode = (s: string) => s.replace(/\s/g, "").toUpperCase();
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** What is still missing or wrong in step 1, in the order of the fields; null when it can go on. Same checks as the database. */
export function membershipProblem(v: MembershipForm, dob: string | null): "name" | "place" | "tax" | "address" | "dob" | null {
  const name = clean(v.fullName), place = clean(v.birthPlace), addr = clean(v.address);
  if (name.length < 3 || name.length > 120) return "name";
  if (!dob) return "dob";
  if (place.length < 2 || place.length > 80) return "place";
  if (!TAX_CODE_RE.test(normalizeTaxCode(v.taxCode))) return "tax";
  if (addr.length < 5 || addr.length > 200) return "address";
  return null;
}

/** The few calls made on a table that is not in the generated types yet. */
type Query = {
  select: (c: string) => Query; eq: (c: string, v: unknown) => Query; order: (c: string, o: { ascending: boolean }) => Query;
  limit: (n: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};
const COLUMNS = "id, status, full_name, created_at, handled_at, card_number, reject_reason";

export const membershipService = {
  /** The latest request of the athlete (the table lets each one read only their own). */
  async load(userId: string): Promise<MembershipState> {
    const r = await (supabase as unknown as { from: (t: string) => Query }).from("membership_requests")
      .select(COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(1);
    // A missing table means docs/sql/28 is not run yet: no request, and the screens say the request is not active.
    if (r.error) {
      if (/membership_requests|schema cache|relation|does not exist/i.test(r.error.message)) return { available: false, request: null };
      throw r.error;
    }
    const rows = (r.data ?? []) as unknown as MembershipRequest[];
    return { available: true, request: rows[0] ?? null };
  },
  /**
   * What the form can fill in from the personal details: first and last name (my_details) and the date of birth
   * (athlete_private, shown read-only: Figma «Dal profilo»). A part that can't be read stays empty.
   */
  async prefill(userId: string): Promise<{ fullName: string; dob: string | null }> {
    const [details, priv] = await Promise.all([
      rpc("my_details").then((r) => (r.error ? null : ((r.data ?? []) as { first_name: string | null; last_name: string | null }[])[0] ?? null), () => null),
      supabase.from("athlete_private").select("date_of_birth").eq("user_id", userId).maybeSingle().then((r) => (r.error ? null : r.data), () => null),
    ]);
    return { fullName: [details?.first_name, details?.last_name].filter(Boolean).join(" "), dob: (priv as { date_of_birth?: string } | null)?.date_of_birth ?? null };
  },
  /** Sends the request; the database checks everything again and takes the date of birth from the personal details. */
  async request(v: MembershipForm, consents: { terms: boolean; privacy: boolean }): Promise<string> {
    const { data, error } = await rpc("request_membership" as DbFunction, {
      _full_name: clean(v.fullName), _birth_place: clean(v.birthPlace), _tax_code: normalizeTaxCode(v.taxCode), _address: clean(v.address),
      _terms: consents.terms, _privacy: consents.privacy,
    });
    if (error) throw error;
    return data as string;
  },
  /** Withdraws the open request: its details are deleted. */
  async withdraw() {
    const { error } = await rpc("withdraw_membership_request" as DbFunction);
    if (error) throw error;
  },
};

const ERRORS = ["already_requested", "already_active", "dob_missing", "invalid_tax_code", "invalid_name", "invalid_place", "invalid_address"] as const;
export type MembershipError = (typeof ERRORS)[number];
/** The code of a refusal the screen can explain, or null (a network error or something unexpected). */
export function membershipError(e: unknown): MembershipError | null {
  const msg = (e as { message?: string } | null)?.message ?? "";
  return ERRORS.find((c) => msg.includes(c)) ?? null;
}
