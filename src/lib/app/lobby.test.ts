import { describe, expect, it } from "vitest";
import { chatItems, checkinPayload, countdown, GRID_PER_ROW, gridRow, initials, lobbyPhaseAt, lobbyWindow, parseCheckinPayload, relativeDay, sendError, toGrids, toLobbyMessage, toLobbyState, type LobbyMessage } from "./lobby";
import { qrPath } from "./qr";

const START = "2027-01-31T15:05:00Z"; // the pilot race: 16:05 in Italy
const H = 3_600_000;
const msg = (id: string, at: string, extra: Partial<LobbyMessage> = {}): LobbyMessage =>
  ({ id, authorId: "u", username: "elenab", bib: 204, league: "cresta", body: "ciao", announcement: false, pinned: false, at, mine: false, reported: false, ...extra });

describe("lobby window", () => {
  it("opens 24 hours before the start and closes 24 hours after", () => {
    expect(lobbyWindow(START)).toEqual({ opensAt: Date.parse("2027-01-30T15:05:00Z"), closesAt: Date.parse("2027-02-01T15:05:00Z") });
  });
  it("has no window while the date is to be announced or unreadable", () => {
    expect(lobbyWindow(null)).toBeNull();
    expect(lobbyWindow("boh")).toBeNull();
    expect(lobbyPhaseAt(null, Date.now())).toBeNull();
  });
  it("is before, open, closed around the start", () => {
    const t = Date.parse(START);
    expect(lobbyPhaseAt(START, t - 24 * H - 1)).toBe("before");
    expect(lobbyPhaseAt(START, t - 24 * H)).toBe("open");
    expect(lobbyPhaseAt(START, t)).toBe("open");
    expect(lobbyPhaseAt(START, t + 24 * H - 1)).toBe("open");
    expect(lobbyPhaseAt(START, t + 24 * H)).toBe("closed");
  });
});

describe("countdown", () => {
  it("splits what is left in hours, minutes and seconds", () => {
    expect(countdown(START, Date.parse(START) - (23 * H + 35 * 60_000 + 12_000))).toEqual({ hours: 23, minutes: 35, seconds: 12, started: false });
  });
  it("keeps the hours whole above a day", () => {
    expect(countdown(START, Date.parse(START) - 30 * H).hours).toBe(30);
  });
  it("stops at zero once the race has started", () => {
    expect(countdown(START, Date.parse(START) + 5000)).toEqual({ hours: 0, minutes: 0, seconds: 0, started: true });
  });
});

describe("chatItems", () => {
  it("takes the pinned announcement out and labels each new day (Italian time)", () => {
    const pinned = msg("p", "2027-01-30T16:00:00Z", { announcement: true, pinned: true, username: null, authorId: null });
    // 23:30 UTC on the 30th is already the 31st in Italy.
    const list = [pinned, msg("a", "2027-01-30T18:00:00Z"), msg("b", "2027-01-30T23:30:00Z"), msg("c", "2027-01-31T08:00:00Z")];
    const { pinned: top, items } = chatItems(list);
    expect(top?.id).toBe("p");
    expect(items.map((i) => (i.kind === "day" ? `day ${i.day}` : i.message.id))).toEqual(["day 2027-01-30", "a", "day 2027-01-31", "b", "c"]);
  });
  it("keeps an announcement that is not pinned among the messages", () => {
    const { pinned, items } = chatItems([msg("n", "2027-01-30T18:00:00Z", { announcement: true })]);
    expect(pinned).toBeNull();
    expect(items).toHaveLength(2);
  });
  it("names today and yesterday", () => {
    const now = Date.parse("2027-01-31T10:00:00Z");
    expect(relativeDay("2027-01-31", now)).toBe("today");
    expect(relativeDay("2027-01-30", now)).toBe("yesterday");
    expect(relativeDay("2027-01-29", now)).toBeNull();
  });
});

describe("check-in code", () => {
  const code = "0b0e7a52-7f0c-4f0e-9d0a-1c2d3e4f5a6b";
  it("goes in the QR with a prefix and comes back out", () => {
    expect(checkinPayload(code)).toBe(`PEAQ:${code}`);
    expect(parseCheckinPayload(checkinPayload(code))).toBe(code);
  });
  it("accepts the bare code, spaces and capitals", () => {
    expect(parseCheckinPayload(`  ${code.toUpperCase()} `)).toBe(code);
    expect(parseCheckinPayload(`peaq: ${code}`)).toBe(code);
  });
  it("refuses any other QR", () => {
    expect(parseCheckinPayload("https://example.com")).toBeNull();
    expect(parseCheckinPayload("PEAQ:236")).toBeNull();
    expect(parseCheckinPayload("")).toBeNull();
    expect(parseCheckinPayload(null)).toBeNull();
  });
  it("draws a QR big enough for the code", () => {
    const { size, d } = qrPath(checkinPayload(code));
    expect(size).toBeGreaterThanOrEqual(25);
    // The top-left finder pattern starts with seven dark cells.
    expect(d.startsWith("M0 0h7v1h-7z")).toBe(true);
  });
});

describe("mapping what the database gives", () => {
  const base = { title: "Night 10K", discipline: "run", starts_at: START, location: "Parco", city: "Milano", meeting_point: null, opens_at: null, closes_at: null, capacity: 60, taken: 34 };
  it("reads the lobby state, with a phase it doesn't know as closed", () => {
    const s = toLobbyState({ ...base, phase: "open", refund: null, my: { status: "confirmed", league: "cresta", checked_in_at: null, start_at: START, code: "x" } });
    expect(s.phase).toBe("open");
    expect(s.my).toEqual({ status: "confirmed", league: "cresta", checkedInAt: null, startAt: START, code: "x" });
    expect(s.refund).toBe(false);
    expect(toLobbyState({ ...base, phase: "boh", refund: true, my: null }).phase).toBe("closed");
  });
  it("reads a message and drops a league it doesn't know", () => {
    expect(toLobbyMessage({ id: "1", author_id: "u", username: "lucaf", bib_number: 151, league: "onda", body: "ok", is_announcement: false, pinned: false, created_at: START, mine: null, reported: true }))
      .toEqual({ id: "1", authorId: "u", username: "lucaf", bib: 151, league: null, body: "ok", announcement: false, pinned: false, at: START, mine: false, reported: true });
  });
  it("puts who has no start after the starts", () => {
    const g = toGrids([{ number: 0, leagues: [], starts_at: null, total: 1, athletes: null }, { number: 2, leagues: ["passo"], starts_at: null, total: 2, athletes: [] }, { number: 1, leagues: ["vetta", "peaq"], starts_at: START, total: 3,
      athletes: [{ user_id: "u", username: "marcor", bib_number: 334, league: "vetta", rating: 641, me: true, following: null }] }]);
    expect(g.map((x) => x.number)).toEqual([1, 2, 0]);
    // Before docs/sql/30 there are no grid positions.
    expect(g[0]!.athletes[0]).toEqual({ userId: "u", username: "marcor", bib: 334, league: "vetta", rating: 641, me: true, following: false, position: null });
    expect(g[0]!.positions).toBe(false);
  });
  it("keeps the grid positions of docs/sql/30 only where the start has them", () => {
    const g = toGrids([
      { number: 1, leagues: ["cresta"], starts_at: START, total: 3, positions: true, athletes: [{ user_id: "a", username: "a", bib_number: 1, league: "cresta", rating: 600, me: false, following: false, position: 2 }] },
      { number: 2, leagues: ["collina"], starts_at: START, total: 1, positions: false, athletes: [{ user_id: "b", username: "b", bib_number: 2, league: "collina", rating: 300, me: true, following: false, position: 1 }] },
    ]);
    expect(g.map((x) => [x.positions, x.athletes[0]!.position])).toEqual([[true, 2], [false, null]]);
  });
  it("puts two athletes per row on the grid, as in Figma", () => {
    expect(GRID_PER_ROW).toBe(2);
    expect([1, 2, 3, 4, 5, 6].map(gridRow)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe("small helpers", () => {
  it("makes two initials from a username", () => {
    expect(initials("elenab")).toBe("EL");
    expect(initials("_x")).toBe("X");
    expect(initials(null)).toBe("?");
  });
  it("tells why a message was not sent", () => {
    expect(sendError({ message: "too_fast" })).toBe("tooFast");
    expect(sendError({ message: "too_long" })).toBe("tooLong");
    expect(sendError({ message: "private_profile" })).toBe("privateProfile");
    expect(sendError({ message: "not_registered" })).toBe("notRegistered");
    expect(sendError({ message: "closed" })).toBe("closed");
    expect(sendError(new Error("Failed to fetch"))).toBe("generic");
  });
});
