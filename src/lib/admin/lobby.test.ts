import { describe, expect, it } from "vitest";
import type { Registration, WaveRow } from "./extra";
import { checkInError, filterMessages, firstStart, raceDayRows, raceDayStats, type AdminLobbyMessage } from "./lobby";

const reg = (bib: number, username: string, status: string, league: Registration["league"] = "collina", name: [string, string] = ["Nome", "Cognome"]): Registration => ({
  user_id: username, email: `${username}@x.it`, username, bib_number: bib, first_name: name[0], last_name: name[1],
  emergency_contact_name: null, emergency_contact_phone: null, league, status, source: "app", created_at: "2027-01-01T00:00:00Z", checked_in_at: null, photo_consent: true,
});
const waves: WaveRow[] = [
  { number: 1, leagues: ["vetta", "peaq"], starts_at: "2027-01-31T15:05:00Z" },
  { number: 2, leagues: ["collina"], starts_at: "2027-01-31T15:09:00Z" },
];
const list = [
  reg(402, "tommasof", "checked_in", "vetta"), reg(151, "lucaf", "confirmed"), reg(309, "saram", "confirmed", "passo", ["Sara", "Marin"]),
  reg(77, "laurag", "cancelled_by_user"), reg(236, "giometto", "finished", "peaq"), reg(512, "pietroa", "dns"),
];

describe("raceDayRows", () => {
  it("keeps who is in the race: still to check in first, then the others, by bib", () => {
    expect(raceDayRows(list, waves).map((r) => r.bib_number)).toEqual([151, 309, 236, 402]);
  });
  it("gives each athlete the start time of their league, or none", () => {
    const rows = raceDayRows(list, waves);
    expect(rows.find((r) => r.username === "lucaf")?.start_at).toBe("2027-01-31T15:09:00Z");
    expect(rows.find((r) => r.username === "giometto")?.start_at).toBe("2027-01-31T15:05:00Z");
    expect(rows.find((r) => r.username === "saram")?.start_at).toBeNull();
  });
  it("filters who is missing and who is in", () => {
    expect(raceDayRows(list, waves, "missing").map((r) => r.username)).toEqual(["lucaf", "saram"]);
    expect(raceDayRows(list, waves, "present").map((r) => r.username)).toEqual(["giometto", "tommasof"]);
  });
  it("searches by bib (with or without #), username and name", () => {
    expect(raceDayRows(list, waves, "all", "#30").map((r) => r.username)).toEqual(["saram"]);
    expect(raceDayRows(list, waves, "all", "15").map((r) => r.username)).toEqual(["lucaf"]);
    expect(raceDayRows(list, waves, "all", "sara mar").map((r) => r.username)).toEqual(["saram"]);
    expect(raceDayRows(list, waves, "all", "GIO").map((r) => r.username)).toEqual(["giometto"]);
    expect(raceDayRows(list, waves, "all", "zzz")).toEqual([]);
  });
});

describe("raceDayStats and firstStart", () => {
  it("counts who is in the race, who is in and who is missing", () => {
    expect(raceDayStats(list)).toEqual({ total: 4, present: 2, missing: 2 });
    expect(raceDayStats([])).toEqual({ total: 0, present: 0, missing: 0 });
  });
  it("takes the earliest start, else the start of the race", () => {
    expect(firstStart([...waves].reverse(), "2027-01-31T15:00:00Z")).toBe("2027-01-31T15:05:00Z");
    expect(firstStart([{ number: 1, leagues: ["collina"], starts_at: null }], "2027-01-31T15:00:00Z")).toBe("2027-01-31T15:00:00Z");
    expect(firstStart([], null)).toBeNull();
  });
});

describe("messages and scan errors", () => {
  const m = (id: string, extra: Partial<AdminLobbyMessage>): AdminLobbyMessage => ({
    id, event_id: "e", event_title: "Gara", author_id: "u", username: "elenab", bib_number: 204, body: "ciao", is_announcement: false, pinned: false, hidden: false,
    created_at: "2027-01-30T18:00:00Z", reports_open: 0, reports_total: 0, ...extra,
  });
  const all = [m("a", { is_announcement: true, pinned: true }), m("b", { reports_open: 2, reports_total: 2 }), m("c", { hidden: true, reports_total: 1 }), m("d", {})];
  it("filters announcements, reported and hidden messages", () => {
    expect(filterMessages(all, "all")).toHaveLength(4);
    expect(filterMessages(all, "announcements").map((x) => x.id)).toEqual(["a"]);
    expect(filterMessages(all, "reported").map((x) => x.id)).toEqual(["b"]);
    expect(filterMessages(all, "hidden").map((x) => x.id)).toEqual(["c"]);
  });
  it("tells why a scanned code did not work", () => {
    expect(checkInError({ message: "invalid_code" })).toBe("invalidCode");
    expect(checkInError({ message: "other_event" })).toBe("otherEvent");
    expect(checkInError({ message: "not_in_race" })).toBe("notInRace");
    expect(checkInError({ message: "locked" })).toBe("locked");
    expect(checkInError({ message: "invalid_league" })).toBe("noStart");
    expect(checkInError(new Error("Failed to fetch"))).toBe("generic");
  });
});
