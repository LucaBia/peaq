import { describe, expect, it } from "vitest";
import {
  byRole, cleanClubName, clubError, clubInitials, clubLinkLabel, clubPublicPath, isClubCode, isClubName, memberActions, membersMissing, normalizeClubLink, postWhen, roleAfter, shortDay, thousands,
  toClubDetail, toClubRow, toPublicClub,
} from "./clubs";

describe("clubInitials", () => {
  it("takes the initials of the first two words", () => {
    expect(clubInitials("Whyrun Milano")).toBe("WM");
    expect(clubInitials("PEAQ Racing")).toBe("PR");
    expect(clubInitials("colli night crew")).toBe("CN");
  });
  it("takes two letters of a single word, and survives symbols and empty names", () => {
    expect(clubInitials("Navigli")).toBe("NA");
    expect(clubInitials("  Élite-Run ")).toBe("ÉR");
    expect(clubInitials("5K")).toBe("5K");
    expect(clubInitials("")).toBe("?");
    expect(clubInitials("···")).toBe("?");
  });
});

describe("club name", () => {
  it("is cleaned as the database does and must be 3 to 40 characters", () => {
    expect(cleanClubName("  Prova   Club  Uno ")).toBe("Prova Club Uno");
    expect(isClubName("ab")).toBe(false);
    expect(isClubName(" a  b ")).toBe(true);
    expect(isClubName("x".repeat(40))).toBe(true);
    expect(isClubName("x".repeat(41))).toBe(false);
  });
});

describe("normalizeClubLink", () => {
  it("empty means no link", () => {
    expect(normalizeClubLink("instagram", "  ")).toEqual({ url: null, ok: true });
  });
  it("accepts an Instagram name, with or without @, and a full address", () => {
    expect(normalizeClubLink("instagram", "@whyrun.milano")).toEqual({ url: "https://instagram.com/whyrun.milano", ok: true });
    expect(normalizeClubLink("instagram", "whyrunmilano")).toEqual({ url: "https://instagram.com/whyrunmilano", ok: true });
    expect(normalizeClubLink("instagram", "https://www.instagram.com/whyrunmilano/?igshid=abc")).toEqual({ url: "https://www.instagram.com/whyrunmilano/", ok: true });
    expect(normalizeClubLink("instagram", "instagram.com/whyrunmilano")).toEqual({ url: "https://instagram.com/whyrunmilano", ok: true });
  });
  it("adds https and refuses other sites", () => {
    expect(normalizeClubLink("whatsapp", "chat.whatsapp.com/AbC123")).toEqual({ url: "https://chat.whatsapp.com/AbC123", ok: true });
    expect(normalizeClubLink("whatsapp", "http://wa.me/393331234567?text=ciao")).toEqual({ url: "https://wa.me/393331234567?text=ciao", ok: true });
    expect(normalizeClubLink("strava", "strava.com/clubs/whyrun")).toEqual({ url: "https://strava.com/clubs/whyrun", ok: true });
    expect(normalizeClubLink("strava", "https://www.strava.com/athletes/123").ok).toBe(false);
    expect(normalizeClubLink("whatsapp", "https://evil.example/chat.whatsapp.com/x").ok).toBe(false);
    expect(normalizeClubLink("whatsapp", "javascript:alert(1)").ok).toBe(false);
    expect(normalizeClubLink("instagram", "un nome con spazi").ok).toBe(false);
  });
  it("shows a saved link as short text", () => {
    expect(clubLinkLabel("instagram", "https://www.instagram.com/whyrunmilano/")).toBe("@whyrunmilano");
    expect(clubLinkLabel("strava", "https://www.strava.com/clubs/whyrun")).toBe("strava.com/clubs/whyrun");
  });
});

describe("members and roles", () => {
  it("counts the members missing to enter the ranking", () => {
    expect(membersMissing(1, 3)).toBe(2);
    expect(membersMissing(3, 3)).toBe(0);
    expect(membersMissing(18, 3)).toBe(0);
  });
  it("offers the captain the right actions for each role", () => {
    expect(memberActions("captain", false)).toEqual([]);
    expect(memberActions("member", false)).toEqual(["make_vice", "make_og", "make_captain", "remove"]);
    expect(memberActions("member", true)).toEqual(["make_og", "make_captain", "remove"]);
    expect(memberActions("og", false)).toEqual(["make_vice", "remove_og", "make_captain", "remove"]);
    expect(memberActions("vice", true)).toEqual(["remove_vice", "make_captain", "remove"]);
  });
  it("knows the role each action gives", () => {
    expect(roleAfter("make_vice")).toBe("vice");
    expect(roleAfter("make_og")).toBe("og");
    expect(roleAfter("remove_vice")).toBe("member");
    expect(roleAfter("remove_og")).toBe("member");
    expect(roleAfter("make_captain")).toBeNull();
    expect(roleAfter("remove")).toBeNull();
  });
  it("puts captain and vice first without touching the list", () => {
    const list = [{ role: "member" as const, n: 1 }, { role: "vice" as const, n: 2 }, { role: "og" as const, n: 3 }, { role: "captain" as const, n: 4 }];
    expect(byRole(list).map((m) => m.n)).toEqual([4, 2, 3, 1]);
    expect(list[0]!.n).toBe(1);
  });
});

describe("clubError", () => {
  it("reads the refusals of the database functions", () => {
    expect(clubError({ message: "name_taken" })).toBe("nameTaken");
    expect(clubError({ message: "already_in_club" })).toBe("alreadyIn");
    expect(clubError({ message: "invite_only" })).toBe("inviteOnly");
    expect(clubError({ message: "vice_exists" })).toBe("viceExists");
    expect(clubError({ message: "captain_must_transfer" })).toBe("captainMustTransfer");
    expect(clubError({ message: "club_not_found" })).toBe("notFound");
    expect(clubError(new TypeError("Failed to fetch"))).toBe("generic");
    expect(clubError(null)).toBe("generic");
  });
});

describe("links and formats", () => {
  it("puts the invite code in the path", () => {
    expect(clubPublicPath("whyrun-milano")).toBe("/club/whyrun-milano");
    expect(clubPublicPath("whyrun-milano", "1e23456789")).toBe("/club/whyrun-milano/1e23456789");
    expect(isClubCode("1e23456789")).toBe(true);
    expect(isClubCode("ABC")).toBe(false);
  });
  it("separates the thousands as the language does", () => {
    expect(thousands(3206, "it")).toBe("3.206");
    expect(thousands(3206, "en")).toBe("3,206");
    expect(thousands(600, "it")).toBe("600");
    expect(thousands(1234567, "it")).toBe("1.234.567");
  });
  it("writes the day of a post in Italian time, with the year only when it is another one", () => {
    const now = new Date("2026-12-07T10:00:00Z");
    expect(shortDay("2026-11-13T22:30:00Z", "it", now)).toBe("13 nov");
    expect(shortDay("2026-11-13T23:30:00Z", "it", now)).toBe("14 nov");
    expect(shortDay("2025-11-13T12:00:00Z", "en", now)).toBe("13 Nov 2025");
  });
});

describe("rows of the database", () => {
  it("maps a club of the ranking, with the place as a number", () => {
    const c = toClubRow({ club_id: "k1", name: "Uno", slug: "uno", color: "green", sport: "both", entry_mode: "request", members: 3, best: 1500, finishes: 1, score: 1510, rank: "1", mine: true, requested: false });
    expect(c).toMatchObject({ id: "k1", entry: "request", score: 1510, rank: 1, mine: true });
    expect(toClubRow({ club_id: "k2", name: "Due", slug: null, color: "blue", sport: "run", entry_mode: "open", members: 1, best: 250, finishes: 0, score: null, rank: null, mine: false, requested: true })).toMatchObject({ score: null, rank: null, requested: true });
  });
  it("maps the page of a club and fills what a suspended club doesn't send", () => {
    const d = toClubDetail({ id: "k1", name: "Uno", color: "blue", sport: "bike", status: "hidden", my_role: "member" });
    expect(d).toMatchObject({ status: "hidden", myRole: "member", discipline: "bike", members: 0, score: null, rank: null, above: null, boardOpen: false, inviteCode: null, minMembers: 3 });
    const full = toClubDetail({ id: "k1", name: "Uno", slug: "uno", color: "blue", sport: "run", entry_mode: "open", status: "active", discipline: "run", my_role: null, members: 3, best: 1500, finishes: 1, score: 1510, rank: 1, ranked_clubs: 2, above: null, lead: 910, board_open: true });
    expect(full).toMatchObject({ score: 1510, rank: 1, rankedClubs: 2, lead: 910, boardOpen: true, myRole: null });
  });
  it("maps the public page", () => {
    const p = toPublicClub({ id: "k1", name: "Uno", slug: "uno", color: "wine", sport: "both", city: "Padova", members: 4, min_members: 3, invited: true, scores: [{ discipline: "run", rank: "2", score: 900, finishes: 3 }, { discipline: "bike", rank: null, score: null, finishes: 0 }] });
    expect(p.scores).toEqual([{ discipline: "run", rank: 2, score: 900, finishes: 3 }, { discipline: "bike", rank: null, score: null, finishes: 0 }]);
    expect(p.invited).toBe(true);
    expect(toPublicClub({ id: "k", name: "X", slug: "x", color: "blue", sport: "run", city: null, members: 1, min_members: 3, invited: false, scores: null }).scores).toEqual([]);
  });
  it("post: oggi, ieri, N giorni fa nella prima settimana, poi la data", () => {
    const now = new Date("2026-12-09T10:00:00Z"), ago = { today: "oggi", yesterday: "ieri", days: "{n} giorni fa" };
    expect(postWhen("2026-12-09T08:00:00Z", "it", ago, now)).toBe("oggi");
    expect(postWhen("2026-12-08T20:00:00Z", "it", ago, now)).toBe("ieri");
    expect(postWhen("2026-12-07T12:00:00Z", "it", ago, now)).toBe("2 giorni fa");
    expect(postWhen("2026-12-03T12:00:00Z", "it", ago, now)).toBe("6 giorni fa");
    expect(postWhen("2026-12-02T12:00:00Z", "it", ago, now)).toBe("2 dic");
  });
});
