import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * A message from the organisers to the athletes of one race (Figma «Admin» F10b, only «messaggio agli iscritti di una
 * gara»), as a notification inside the app: docs/sql/25-admin.sql. No push and no email: they don't exist yet.
 * Everybody gets the same text; a sent message can't be taken back.
 */
const fn = (name: string) => name as DbFunction;

export const MESSAGE_MAX = 500;
/** Who gets the message: whoever holds a spot in the race, as the database decides (`admin_notify_event`). */
const HOLDS_A_SPOT = ["pending_payment", "confirmed", "checked_in", "finished", "dnf", "dns"];
export const messageRecipients = (list: { status: string }[]) => list.filter((r) => HOLDS_A_SPOT.includes(r.status)).length;

export type SentMessage = { id: number; created_at: string; actor_username: string | null; event_id: string | null; event_title: string | null; body: string | null; recipients: number | null };
export type MessageError = "empty" | "tooLong" | "noRecipients" | "notFound" | "generic";
export function messageError(e: unknown): MessageError {
  const m = (e as { message?: string } | null)?.message ?? "";
  return /no_recipients/.test(m) ? "noRecipients" : /too_long/.test(m) ? "tooLong" : /\bempty\b/.test(m) ? "empty" : /not_found/.test(m) ? "notFound" : "generic";
}
/** What stops the message from leaving, before asking the database; null when it can go. */
export function messageProblem(eventId: string | null, body: string, recipients: number | null): "needEvent" | "needText" | "tooLong" | "needRecipients" | null {
  if (!eventId) return "needEvent";
  if (!body.trim()) return "needText";
  if (body.trim().length > MESSAGE_MAX) return "tooLong";
  return recipients === 0 ? "needRecipients" : null;
}

export const adminMessages = {
  /** The latest messages sent, newest first (read from the activity log). */
  sent: (limit = 50) => rows<SentMessage>(fn("admin_event_messages"), { _limit: limit }),
  /** Sends the text to the athletes of the race and returns how many got it. Errors: see `messageError`. */
  async send(eventId: string, body: string): Promise<number> {
    const { data, error } = await rpc(fn("admin_notify_event"), { _event_id: eventId, _body: body });
    if (error) throw error;
    return Number(data);
  },
};
