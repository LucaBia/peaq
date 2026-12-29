import { siteOrigin } from "@/lib/app/platform";
import type { League } from "@/lib/app/rating";
import { rows, rpc, type DbFunction } from "@/lib/app/rpc";

/**
 * Clubs, through the database functions of docs/sql/22-club.sql. The tables can't be written by the app: everything goes
 * through those functions. They are newer than the generated types, so their names are cast (`fn`): the cast goes away
 * when the types are regenerated. Set to false to hide every way into the clubs (Rankings tab, Profile line).
 */
export const CLUBS_OPEN = true;

export type ClubSport = "run" | "bike" | "both";
export type RankSport = "run" | "bike";
export type ClubEntry = "open" | "request" | "invite";
export type ClubRole = "captain" | "vice" | "og" | "member";
export type ClubStatus = "active" | "hidden" | "closed";
export const CLUB_COLORS = ["blue", "green", "purple", "pink", "teal", "wine", "black"] as const;
export type ClubColor = (typeof CLUB_COLORS)[number];
/** The seven colours of a club (Figma G7). All dark enough for white text (4.5:1); blue is the blue of the app. */
export const CLUB_HEX: Record<ClubColor, string> = { blue: "#0C3EF2", green: "#15803D", purple: "#7C3AED", pink: "#BE185D", teal: "#0F766E", wine: "#8A1538", black: "#111111" };
export const clubHex = (c: string | null | undefined) => CLUB_HEX[(c ?? "blue") as ClubColor] ?? CLUB_HEX.blue;
/**
 * The reasons an athlete can pick (Giovanni, 8 Dec 2026: offese, spam, profilo falso, altro), for clubs, posts, profiles
 * and lobby messages. «harassment» stays valid in the database for the reports sent before.
 */
export const REPORT_REASONS = ["offensive", "spam", "fake", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number] | "harassment";
/** The longest post of the board (Figma G11); the database refuses longer ones. */
export const POST_MAX = 500;
export const CLUB_NAME_MIN = 3, CLUB_NAME_MAX = 40;
/** The longest description of a club (docs/sql/52); the database refuses longer ones. */
export const CLUB_DESCRIPTION_MAX = 300;

/** A club in the city list: `rank` and `score` are null until it has the minimum of members. */
export type ClubRow = {
  id: string; name: string; slug: string | null; color: ClubColor; sport: ClubSport; entry: ClubEntry;
  members: number; best: number; finishes: number; score: number | null; rank: number | null; mine: boolean; requested: boolean;
};
export type ClubRowDb = {
  club_id: string; name: string; slug: string | null; color: string; sport: string; entry_mode: string; members: number; best: number; finishes: number;
  score: number | null; rank: number | string | null; mine: boolean; requested: boolean;
};
const num = (v: number | string | null | undefined) => (v == null ? null : Number(v));
export const toClubRow = (r: ClubRowDb): ClubRow => ({
  id: r.club_id, name: r.name, slug: r.slug, color: r.color as ClubColor, sport: r.sport as ClubSport, entry: r.entry_mode as ClubEntry,
  members: r.members, best: r.best, finishes: r.finishes, score: num(r.score), rank: num(r.rank), mine: !!r.mine, requested: !!r.requested,
});

/**
 * A club in «Scopri i club» (docs/sql/54): what the city list knows, plus what a big card shows: the city, the short
 * description and the cover picture (a path in the logos' folder). Before script 54 the cards are made from the city
 * list (`clubsService.discover`): no description, no cover, and the city is the one of the page.
 */
export type DiscoverClub = {
  id: string; name: string; slug: string | null; color: ClubColor; sport: ClubSport; entry: ClubEntry;
  cityId: string | null; city: string | null; description: string | null; coverPath: string | null;
  members: number; score: number | null; rank: number | null; mine: boolean; requested: boolean;
};
export type DiscoverClubDb = {
  club_id: string; name: string; slug?: string | null; color: string; sport: string; entry_mode: string; city_id?: string | null; city?: string | null;
  description?: string | null; cover_path?: string | null; members?: number | null; score?: number | null; rank?: number | string | null; mine?: boolean; requested?: boolean;
};
export const toDiscoverClub = (r: DiscoverClubDb): DiscoverClub => ({
  id: r.club_id, name: r.name, slug: r.slug ?? null, color: r.color as ClubColor, sport: r.sport as ClubSport, entry: r.entry_mode as ClubEntry,
  cityId: r.city_id ?? null, city: r.city ?? null, description: r.description ?? null, coverPath: r.cover_path ?? null,
  members: r.members ?? 0, score: num(r.score), rank: num(r.rank), mine: !!r.mine, requested: !!r.requested,
});
/** A row of the city list as a card of «Scopri i club»: the same club, without what only script 54 gives. */
export const rowToDiscover = (r: ClubRow): DiscoverClub => ({
  id: r.id, name: r.name, slug: r.slug, color: r.color, sport: r.sport, entry: r.entry, cityId: null, city: null, description: null, coverPath: null,
  members: r.members, score: r.score, rank: r.rank, mine: r.mine, requested: r.requested,
});
/** The shortest text the club search looks for (the database gives nothing for less). */
export const CLUB_SEARCH_MIN = 2;
/** What one typed in the club search, as it is sent: trimmed, single spaces. */
export const cleanClubSearch = (v: string) => v.trim().replace(/\s+/g, " ");

/** The page of a club, as `club_detail` gives it. A suspended club gives its members only name, status and role. */
export type ClubDetail = {
  id: string; name: string; slug: string | null; color: ClubColor; sport: ClubSport; entry: ClubEntry; status: ClubStatus;
  cityId: string | null; city: string | null; discipline: RankSport; myRole: ClubRole | null; requested: boolean; hiddenByMe: boolean;
  members: number; best: number; finishes: number; score: number | null; rank: number | null; rankedClubs: number;
  minMembers: number; finishPoints: number; bestRatings: number;
  /** The club just above in the ranking and the points to reach it. */
  above: { name: string; gap: number } | null;
  /** Points of advantage on the second, when the club is first. */
  lead: number | null;
  /** My place among the members, by rating. */
  myPlace: number | null;
  boardOpen: boolean; instagramUrl: string | null; stravaUrl: string | null; whatsappUrl: string | null;
  /** Only for captain and vice. */
  inviteCode: string | null; pendingRequests: number | null;
  /** The identity of the club (docs/sql/52): a short description, its web site and the cover picture (a path in the logos' folder). */
  description: string | null; websiteUrl: string | null; coverPath: string | null;
  /** false until script 52 has run: the database doesn't know description, site and cover, and the form hides them. */
  identityReady: boolean;
};
export type ClubDetailDb = {
  id: string; name: string; slug?: string | null; color: string; sport: string; entry_mode?: string; status: string; city_id?: string | null; city?: string | null;
  discipline?: string; my_role: string | null; requested?: boolean; hidden_by_me?: boolean; members?: number; best?: number; finishes?: number;
  score?: number | null; rank?: number | string | null; ranked_clubs?: number; min_members?: number; finish_points?: number; best_ratings?: number;
  above?: { name: string; gap: number } | null; lead?: number | null; my_place?: number | null; board_open?: boolean;
  instagram_url?: string | null; strava_url?: string | null; whatsapp_url?: string | null; invite_code?: string | null; pending_requests?: number | null;
  description?: string | null; website_url?: string | null; cover_path?: string | null;
};
export const toClubDetail = (d: ClubDetailDb): ClubDetail => ({
  id: d.id, name: d.name, slug: d.slug ?? null, color: d.color as ClubColor, sport: d.sport as ClubSport, entry: (d.entry_mode ?? "open") as ClubEntry, status: d.status as ClubStatus,
  cityId: d.city_id ?? null, city: d.city ?? null, discipline: (d.discipline ?? (d.sport === "bike" ? "bike" : "run")) as RankSport,
  myRole: (d.my_role as ClubRole | null) ?? null, requested: !!d.requested, hiddenByMe: !!d.hidden_by_me,
  members: d.members ?? 0, best: d.best ?? 0, finishes: d.finishes ?? 0, score: num(d.score), rank: num(d.rank), rankedClubs: d.ranked_clubs ?? 0,
  minMembers: d.min_members ?? 3, finishPoints: d.finish_points ?? 10, bestRatings: d.best_ratings ?? 5,
  above: d.above ?? null, lead: d.lead ?? null, myPlace: num(d.my_place), boardOpen: !!d.board_open,
  instagramUrl: d.instagram_url ?? null, stravaUrl: d.strava_url ?? null, whatsappUrl: d.whatsapp_url ?? null,
  inviteCode: d.invite_code ?? null, pendingRequests: d.pending_requests ?? null,
  description: d.description ?? null, websiteUrl: d.website_url ?? null, coverPath: d.cover_path ?? null, identityReady: "description" in d,
});

/** A member in the club ranking. `rating` is null for who has no rating in that sport; such members go last, without a place. */
export type ClubMember = { userId: string; username: string; role: ClubRole; league: League | null; rating: number | null; joinedAt: string; rank: number | null };
export type ClubMemberDb = { user_id: string; username: string | null; role: string; league: string | null; rating: number | null; joined_at: string; rank: number | string | null };
export const toClubMember = (r: ClubMemberDb): ClubMember => ({ userId: r.user_id, username: r.username ?? "", role: r.role as ClubRole, league: r.league as League | null, rating: r.rating, joinedAt: r.joined_at, rank: num(r.rank) });

/** A post of the board. The author is null when the reader may not see them. */
export type ClubPost = { id: string; authorId: string | null; author: string | null; authorRole: ClubRole | null; body: string; pinned: boolean; createdAt: string; canDelete: boolean };
export type ClubPostDb = { id: string; author_id: string | null; author_username: string | null; author_role: string | null; body: string; pinned: boolean; created_at: string; can_delete: boolean };
export const toClubPost = (r: ClubPostDb): ClubPost => ({ id: r.id, authorId: r.author_id, author: r.author_username, authorRole: r.author_role as ClubRole | null, body: r.body, pinned: !!r.pinned, createdAt: r.created_at, canDelete: !!r.can_delete });

/**
 * «I numeri del club» (docs/sql/53): what today's members did in the races of the last 6 months, in one sport, and the
 * member whose rating grew most in the last 30 days (null when nobody the reader may see went up).
 */
export type ClubNumbers = { races: number; km: number; podiums: number; rising: { userId: string; username: string; gain: number } | null };
export type ClubNumbersDb = { races?: number | null; km?: number | string | null; podiums?: number | null; rising?: { user_id: string; username: string | null; gain: number } | null };
export const toClubNumbers = (d: ClubNumbersDb): ClubNumbers => ({
  races: d.races ?? 0, km: Number(d.km ?? 0) || 0, podiums: d.podiums ?? 0,
  rising: d.rising && d.rising.username && d.rising.gain > 0 ? { userId: d.rising.user_id, username: d.rising.username, gain: d.rising.gain } : null,
});
/** Nothing to show yet: the card says so in one line instead of four zeros. */
export const numbersEmpty = (n: ClubNumbers) => n.races === 0 && n.km === 0 && n.podiums === 0 && !n.rising;

/**
 * The recap of a race on the board (docs/sql/53): computed by the database from the published results, never a post.
 * `finishers`: today's members who finished; `points`: what the race gave to the club score; `podium`: only who the
 * reader may see. Never a time.
 */
export type ClubRecap = { eventId: string; title: string; startsAt: string; finishers: number; podiums: number; points: number; podium: { userId: string; username: string; place: number }[] };
export type ClubRecapDb = {
  event_id: string; title: string; starts_at: string; finishers?: number | null; podiums?: number | null; points?: number | null;
  podium?: { user_id: string; username: string | null; place: number }[] | null;
};
export const toClubRecap = (r: ClubRecapDb): ClubRecap => ({
  eventId: r.event_id, title: r.title, startsAt: r.starts_at, finishers: r.finishers ?? 0, podiums: r.podiums ?? 0, points: r.points ?? 0,
  podium: (r.podium ?? []).filter((p) => p.username).map((p) => ({ userId: p.user_id, username: p.username!, place: p.place })),
});
/** One thing on the board: a post written by captain or vice, or the recap of a race. */
export type BoardItem = { kind: "post"; post: ClubPost } | { kind: "recap"; recap: ClubRecap };
/**
 * The board in the order it is shown: the pinned posts on top (as the database gives them), then posts and recaps
 * together, newest first (a post by when it was written, a recap by the day of the race).
 */
export function boardFeed(posts: ClubPost[], recaps: ClubRecap[]): BoardItem[] {
  const at = (i: BoardItem) => Date.parse(i.kind === "post" ? i.post.createdAt : i.recap.startsAt) || 0;
  const rest: BoardItem[] = [...posts.filter((p) => !p.pinned).map((post): BoardItem => ({ kind: "post", post })), ...recaps.map((recap): BoardItem => ({ kind: "recap", recap }))];
  return [...posts.filter((p) => p.pinned).map((post): BoardItem => ({ kind: "post", post })), ...rest.sort((a, b) => at(b) - at(a))];
}

export type ClubRequest = { id: string; userId: string; username: string; league: League | null; rating: number | null; racesDone: number; createdAt: string };
type ClubRequestDb = { id: string; user_id: string; username: string | null; league: string | null; rating: number | null; races_done: number; created_at: string };

/** The club of the signed-in athlete, for the Profile and the Rankings card. */
export type MyClub = { id: string; name: string; slug: string | null; color: ClubColor; sport: ClubSport; role: ClubRole; status: ClubStatus; members: number };
type MyClubDb = { club_id: string; name: string; slug: string | null; color: string; sport: string; role: string; status: string; members: number };

/** What an invite link says before joining (Figma G13). */
export type ClubInvite = { id: string; name: string; color: ClubColor; sport: ClubSport; city: string | null; members: number; captain: string | null; myClubId: string | null };
type ClubInviteDb = { id: string; name: string; color: string; sport: string; city: string | null; members: number; captain: string | null; my_club_id: string | null };

/** The public web page of a club: its numbers and its identity (docs/sql/52), never the members nor the WhatsApp group. */
export type PublicClub = {
  id: string; name: string; slug: string; color: ClubColor; sport: ClubSport; city: string | null; members: number; minMembers: number; invited: boolean;
  scores: { discipline: RankSport; rank: number | null; score: number | null; finishes: number }[];
  description: string | null; websiteUrl: string | null; coverPath: string | null; instagramUrl: string | null; stravaUrl: string | null;
};
export type PublicClubDb = {
  id: string; name: string; slug: string; color: string; sport: string; city: string | null; members: number; min_members: number; invited: boolean;
  scores: { discipline: string; rank: number | string | null; score: number | null; finishes: number }[] | null;
  description?: string | null; website_url?: string | null; cover_path?: string | null; instagram_url?: string | null; strava_url?: string | null;
};
export const toPublicClub = (d: PublicClubDb): PublicClub => ({
  id: d.id, name: d.name, slug: d.slug, color: d.color as ClubColor, sport: d.sport as ClubSport, city: d.city, members: d.members, minMembers: d.min_members ?? 3, invited: !!d.invited,
  scores: (d.scores ?? []).map((s) => ({ discipline: s.discipline as RankSport, rank: num(s.rank), score: num(s.score), finishes: s.finishes ?? 0 })),
  description: d.description ?? null, websiteUrl: d.website_url ?? null, coverPath: d.cover_path ?? null, instagramUrl: d.instagram_url ?? null, stravaUrl: d.strava_url ?? null,
});

export type ClubInput = {
  name: string; cityId: string; sport: ClubSport; entry: ClubEntry; color: ClubColor; whatsapp: string | null; instagram: string | null; strava: string | null;
  /** docs/sql/52, saved apart with `saveIdentity`: null = none. */
  description: string | null; website: string | null;
};

// ── Pure helpers (tested in clubs.test.ts).

/** Two letters for the crest: the initials of the first two words («Whyrun Milano» → WM), or the first two letters of a single word. */
export function clubInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const two = words.length >= 2 ? `${[...words[0]!][0]}${[...words[1]!][0]}` : [...(words[0] ?? "")].slice(0, 2).join("");
  return two.toUpperCase() || "?";
}

/** The name as the database stores it: trimmed, single spaces. */
export const cleanClubName = (v: string) => v.trim().replace(/\s+/g, " ");
export const isClubName = (v: string) => { const n = cleanClubName(v).length; return n >= CLUB_NAME_MIN && n <= CLUB_NAME_MAX; };
/** The description as the database stores it: one line, single spaces; null when empty. */
export const cleanClubDescription = (v: string): string | null => v.trim().replace(/\s+/g, " ") || null;

export type LinkKind = "whatsapp" | "instagram" | "strava" | "website";
/**
 * The same rules as `peaq_club_link_ok` in the database (https and only the three sites) and, for the club's own web
 * site, as `peaq_club_website_ok` (docs/sql/52): https, a domain name, a plain path; no port, no «@», no «?» or «#».
 */
const LINK_RE: Record<LinkKind, RegExp> = {
  whatsapp: /^https:\/\/(chat\.whatsapp\.com|wa\.me)\/[A-Za-z0-9_.?=&%+/-]+$/,
  instagram: /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/,
  strava: /^https:\/\/(www\.)?strava\.com\/clubs\/[A-Za-z0-9_-]+\/?$/,
  website: /^https:\/\/([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,22}[A-Za-z0-9](\/[A-Za-z0-9_.~%+/-]*)?$/,
};
/**
 * What the captain typed for a link → the address to save. Accepts the full address, the address without «https://» and,
 * for Instagram, the name alone («@whyrunmilano»). Empty gives null (no link); anything else that isn't that site gives
 * `ok: false`.
 */
export function normalizeClubLink(kind: LinkKind, raw: string): { url: string | null; ok: boolean } {
  let v = raw.trim();
  if (!v) return { url: null, ok: true };
  if (kind === "instagram" && /^@?[A-Za-z0-9_.]+$/.test(v) && !v.includes("instagram.com")) v = `https://instagram.com/${v.replace(/^@/, "")}`;
  v = v.replace(/^http:\/\//i, "https://");
  if (!/^https:\/\//i.test(v)) v = `https://${v}`;
  v = v.replace(/^https:\/\//i, "https://").replace(/[?#].*$/, (q) => (kind === "whatsapp" ? q : ""));
  return v.length <= 200 && LINK_RE[kind].test(v) ? { url: v, ok: true } : { url: null, ok: false };
}
/** A saved link as short text: «@whyrunmilano», «strava.com/clubs/whyrun», «whyrun.it». */
export function clubLinkLabel(kind: LinkKind, url: string): string {
  // A web site keeps its «www.»: some sites only answer with it.
  if (kind === "website") return url.replace(/^https:\/\//, "").replace(/\/$/, "");
  const bare = url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "");
  return kind === "instagram" ? `@${bare.replace(/^instagram\.com\//, "")}` : bare;
}

/** Members still missing to enter the ranking (0 when the club is in). */
export const membersMissing = (members: number, min: number) => Math.max(0, min - members);

export type MemberAction = "make_vice" | "remove_vice" | "make_og" | "remove_og" | "make_captain" | "remove";
/** What the captain can do on a member with that role (Figma G5b). Nothing on the captain themself. */
export function memberActions(role: ClubRole, hasVice: boolean): MemberAction[] {
  if (role === "captain") return [];
  const first: MemberAction[] = role === "vice" ? ["remove_vice"] : role === "og" ? [...(hasVice ? [] : ["make_vice" as const]), "remove_og"] : [...(hasVice ? [] : ["make_vice" as const]), "make_og"];
  return [...first, "make_captain", "remove"];
}
/** The role a member gets with an action of `memberActions` (the two that are not a change of role give null). */
export const roleAfter = (a: MemberAction): Exclude<ClubRole, "captain"> | null => (a === "make_vice" ? "vice" : a === "make_og" ? "og" : a === "remove_vice" || a === "remove_og" ? "member" : null);

/** Captain first, then vice, historic members, members: the order of the small avatars and of the admin list. */
const ROLE_ORDER: Record<ClubRole, number> = { captain: 0, vice: 1, og: 2, member: 3 };
export const byRole = <M extends { role: ClubRole }>(list: M[]): M[] => [...list].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);

export type ClubErrorKey = "nameTaken" | "alreadyIn" | "inviteOnly" | "viceExists" | "captainMustTransfer" | "stageTooLow" | "invalidLink" | "invalidName" | "forbidden" | "notFound" | "tooManyReports" | "blockedWord" | "generic";
/** The refusals of the database functions → a text of the dictionary (`t.club.err`). Anything else is «generic» (network or unexpected). */
export function clubError(e: unknown): ClubErrorKey {
  const m = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  // docs/sql/49: the name of the club or the post has a word of the blocked list.
  if (m.includes("blocked_word")) return "blockedWord";
  if (m.includes("name_taken")) return "nameTaken";
  if (m.includes("already_in_club")) return "alreadyIn";
  if (m.includes("invite_only")) return "inviteOnly";
  if (m.includes("vice_exists")) return "viceExists";
  if (m.includes("captain_must_transfer")) return "captainMustTransfer";
  if (m.includes("stage_too_low")) return "stageTooLow";
  if (m.includes("invalid_link")) return "invalidLink";
  if (m.includes("invalid_name")) return "invalidName";
  if (m.includes("forbidden")) return "forbidden";
  if (m.includes("too_many_reports")) return "tooManyReports";
  if (m.includes("club_not_found") || m.includes("not_found") || m.includes("not_member")) return "notFound";
  return "generic";
}

/**
 * The public page of a club, and the same address with the invite code: who opens it joins after signing up. The code is
 * a piece of the path, not a «?code=» value: the router reads those as JSON and a code like «1e23456789» would become a number.
 */
export const clubPublicPath = (slug: string, code?: string | null) => `/club/${slug}${code ? `/${code}` : ""}`;
export function clubLink(slug: string, code?: string | null): string {
  return `${siteOrigin()}${clubPublicPath(slug, code)}`;
}
/** Shares a link with the phone's own sheet, or copies it where there is none. Says what happened; "failed" when neither worked. */
export async function shareOrCopy(url: string, text: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (typeof navigator !== "undefined" && navigator.share) { await navigator.share({ url, text }); return "shared"; }
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch (e) { return (e as { name?: string } | null)?.name === "AbortError" ? "shared" : "failed"; }
}
/** «13 nov» (or «13 nov 2025» for another year), in the time zone of the races. */
export function shortDay(iso: string, lang: "it" | "en", now = new Date()): string {
  const d = new Date(iso);
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear();
  return d.toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "Europe/Rome" });
}
/**
 * A club post «oggi», «ieri», «2 giorni fa» during its first week (counting days in the time zone of the races), then the
 * date as in `shortDay`.
 */
export function postWhen(iso: string, lang: "it" | "en", ago: { today: string; yesterday: string; days: string }, now = new Date()): string {
  const day = (d: Date) => Date.parse(d.toLocaleDateString("en-CA", { timeZone: "Europe/Rome" }) + "T00:00:00Z");
  const n = Math.round((day(now) - day(new Date(iso))) / 86400000);
  if (n <= 0) return ago.today;
  if (n === 1) return ago.yesterday;
  return n < 7 ? ago.days.replace("{n}", String(n)) : shortDay(iso, lang, now);
}
/** 3206 → «3.206» in Italian, «3,206» in English. */
export const thousands = (n: number, lang: "it" | "en") => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "it" ? "." : ",");
/** How a club moved since Monday (Figma G1): up or down by n places, the same, or nothing to say (not ranked then or now). */
export function weekMove(weekRank: number | undefined, rank: number | null): { dir: "up" | "down" | "same"; n: number } | null {
  if (weekRank == null || rank == null) return null;
  const d = weekRank - rank;
  return { dir: d > 0 ? "up" : d < 0 ? "down" : "same", n: Math.abs(d) };
}
export const isClubCode =(v: string) => /^[a-z0-9]{10}$/.test(v);

const fn = (name: string) => name as DbFunction;
const run = async (name: string, args?: Record<string, unknown>) => { const { data, error } = await rpc(fn(name), args); if (error) throw error; return data; };
const linkArgs = (i: ClubInput) => ({ _whatsapp: i.whatsapp, _instagram: i.instagram, _strava: i.strava });

export const clubsService = {
  /** null when the athlete is in no club. */
  async mine(): Promise<MyClub | null> {
    const r = (await rows<MyClubDb>(fn("my_club")))[0];
    return r ? { id: r.club_id, name: r.name, slug: r.slug, color: r.color as ClubColor, sport: r.sport as ClubSport, role: r.role as ClubRole, status: r.status as ClubStatus, members: r.members } : null;
  },
  /** The clubs of a city for one sport: the ranked ones first, then those still under the minimum of members. */
  async ranking(sport: RankSport, cityId: string | null): Promise<ClubRow[]> {
    if (!cityId) return [];
    return (await rows<ClubRowDb>(fn("club_ranking"), { _discipline: sport, _city_id: cityId })).map(toClubRow);
  },
  /**
   * «Scopri i club» (docs/sql/54): the clubs of a city for one sport, as big cards (cover, description). `ready` false:
   * script 54 has not run yet (or that reading failed), the cards come from the city list of always, without cover and
   * description, and the page hides the search. Throws only when the city list can't be read either.
   */
  async discover(sport: RankSport, cityId: string | null): Promise<{ clubs: DiscoverClub[]; ready: boolean }> {
    try {
      const d = await run("discover_clubs", { _discipline: sport, _city_id: cityId, _query: null });
      if (Array.isArray(d)) return { clubs: (d as DiscoverClubDb[]).map(toDiscoverClub), ready: true };
    } catch (e) {
      // Only «the function is not there yet» falls back to the list of always: any other error (no network) is shown.
      const err = e as { code?: string; message?: string } | null;
      if (err?.code !== "PGRST202" && err?.code !== "42883" && !/schema cache|does not exist/i.test(err?.message ?? "")) throw e;
    }
    return { clubs: (await clubsService.ranking(sport, cityId)).map(rowToDiscover), ready: false };
  },
  /**
   * The clubs whose name contains `query`, in every city (docs/sql/54): at most 30, those of `cityId` first; upper case
   * and accents don't matter. Never the clubs one has hidden, nor the suspended ones. Less than 2 letters: nothing.
   */
  async search(sport: RankSport, cityId: string | null, query: string): Promise<DiscoverClub[]> {
    const q = cleanClubSearch(query);
    if (q.length < CLUB_SEARCH_MIN) return [];
    const d = await run("discover_clubs", { _discipline: sport, _city_id: cityId, _query: q });
    return Array.isArray(d) ? (d as DiscoverClubDb[]).map(toDiscoverClub) : [];
  },
  /**
   * The place of each club in the ranking saved this week (docs/sql/31), for the arrows of Figma G1: club id → place.
   * The first reading of the week saves it (there is no scheduled job). Never an error: without script 31, or with no
   * connection, the arrows just don't show.
   */
  async weekRanks(sport: RankSport, cityId: string | null): Promise<Record<string, number>> {
    if (!cityId) return {};
    try {
      await run("save_club_week", { _discipline: sport, _city_id: cityId });
      return Object.fromEntries((await rows<{ club_id: string; week_rank: number }>(fn("club_week_moves"), { _discipline: sport, _city_id: cityId })).map((r) => [r.club_id, r.week_rank]));
    } catch { return {}; }
  },
  /** null when the club doesn't exist, is suspended or closed. */
  async detail(clubId: string, sport?: RankSport): Promise<ClubDetail | null> {
    // An address with a club id that is not an id (a link copied wrong) is a club that isn't there, not a network error.
    const d = await run("club_detail", { _club_id: clubId, _discipline: sport ?? null })
      .catch((e: unknown) => { if ((e as { code?: string } | null)?.code === "22P02") return null; throw e; });
    return d ? toClubDetail(d as ClubDetailDb) : null;
  },
  async members(clubId: string, sport?: RankSport): Promise<ClubMember[]> { return (await rows<ClubMemberDb>(fn("club_member_ranking"), { _club_id: clubId, _discipline: sport ?? null })).map(toClubMember); },
  async board(clubId: string): Promise<ClubPost[]> { return (await rows<ClubPostDb>(fn("club_board"), { _club_id: clubId })).map(toClubPost); },
  /**
   * «I numeri del club» (docs/sql/53), for the sport of the page. null when the club is not active. Before script 53
   * the call fails: the page just doesn't show the card.
   */
  async numbers(clubId: string, sport?: RankSport): Promise<ClubNumbers | null> {
    const d = await run("club_numbers", { _club_id: clubId, _discipline: sport ?? null });
    return d ? toClubNumbers(d as ClubNumbersDb) : null;
  },
  /** The recaps of the races for the board (docs/sql/53): the last 10 of the last 6 months. null for who can't read the board. */
  async recaps(clubId: string): Promise<ClubRecap[] | null> {
    const d = await run("club_race_recaps", { _club_id: clubId, _discipline: null });
    return Array.isArray(d) ? (d as ClubRecapDb[]).map(toClubRecap) : null;
  },
  async requests(clubId: string): Promise<ClubRequest[]> {
    return (await rows<ClubRequestDb>(fn("club_requests"), { _club_id: clubId })).map((r) => ({ id: r.id, userId: r.user_id, username: r.username ?? "", league: r.league as League | null, rating: r.rating, racesDone: r.races_done, createdAt: r.created_at }));
  },
  async create(i: ClubInput): Promise<string> { return (await run("create_club", { _name: cleanClubName(i.name), _city_id: i.cityId, _sport: i.sport, _entry_mode: i.entry, _color: i.color, ...linkArgs(i) })) as string; },
  /** Description and web site of the club (docs/sql/52): captain only; null takes one away. A new description with a blocked word is refused. */
  async saveIdentity(clubId: string, description: string | null, website: string | null): Promise<void> { await run("save_club_identity", { _club_id: clubId, _description: description, _website: website }); },
  async update(clubId: string, i: Omit<ClubInput, "sport">): Promise<void> { await run("update_club", { _club_id: clubId, _name: cleanClubName(i.name), _city_id: i.cityId, _entry_mode: i.entry, _color: i.color, ...linkArgs({ ...i, sport: "run" }) }); },
  /** «joined», or «requested» when the club accepts members on request. With the code of an invite link it is always «joined». */
  async join(clubId: string, code?: string | null): Promise<"joined" | "requested"> { return (await run("join_club", { _club_id: clubId, _code: code ?? null })) as "joined" | "requested"; },
  async cancelRequest(clubId: string): Promise<void> { await run("cancel_club_request", { _club_id: clubId }); },
  /** «already_in_club»: the athlete has joined another club in the meantime, the request is closed. */
  async decide(requestId: string, accept: boolean): Promise<"accepted" | "rejected" | "already_in_club"> { return (await run("decide_club_request", { _request_id: requestId, _accept: accept })) as "accepted" | "rejected" | "already_in_club"; },
  async leave(): Promise<void> { await run("leave_club"); },
  async setRole(userId: string, role: Exclude<ClubRole, "captain">): Promise<void> { await run("set_club_role", { _user_id: userId, _role: role }); },
  async transferCaptain(userId: string): Promise<void> { await run("transfer_club_captain", { _user_id: userId }); },
  async removeMember(userId: string): Promise<void> { await run("remove_club_member", { _user_id: userId }); },
  async post(body: string, pinned: boolean): Promise<void> { await run("post_to_club", { _body: body, _pinned: pinned }); },
  async pinPost(postId: string, pinned: boolean): Promise<void> { await run("set_club_post_pinned", { _post_id: postId, _pinned: pinned }); },
  async deletePost(postId: string): Promise<void> { await run("delete_club_post", { _post_id: postId }); },
  async report(target: "club" | "club_post", id: string, reason: ReportReason, details: string): Promise<void> { await run("report_club_content", { _target_type: target, _target_id: id, _reason: reason, _details: details.trim() || null }); },
  async hide(target: "club" | "club_post", id: string, hidden = true): Promise<void> { await run("hide_club_content", { _target_type: target, _target_id: id, _hidden: hidden }); },
  async hidden(): Promise<{ id: string; name: string; color: ClubColor }[]> {
    return (await rows<{ club_id: string; name: string; color: string }>(fn("my_hidden_clubs"))).map((r) => ({ id: r.club_id, name: r.name, color: r.color as ClubColor }));
  },
  /** The club behind an invite code; null when the code is no longer valid. */
  async byInvite(code: string): Promise<ClubInvite | null> {
    const d = (await run("club_by_invite", { _code: code })) as ClubInviteDb | null;
    return d ? { id: d.id, name: d.name, color: d.color as ClubColor, sport: d.sport as ClubSport, city: d.city, members: d.members, captain: d.captain, myClubId: d.my_club_id } : null;
  },
  /** A new invite code: the old link stops working. */
  async resetInvite(): Promise<string> { return (await run("reset_club_invite")) as string; },
  /** The public page: works without login. null when the club doesn't exist or isn't active. */
  async publicPage(slug: string, code?: string | null): Promise<PublicClub | null> {
    const d = await run("public_club", { _slug: slug, _code: code ?? null });
    return d ? toPublicClub(d as PublicClubDb) : null;
  },
};
