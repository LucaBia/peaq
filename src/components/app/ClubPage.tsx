import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, Check, ChevronRight, Flag, Loader2, MoreHorizontal, PenLine, Pin, Settings, TrendingUp, UserPlus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  boardFeed, clubError, clubHex, clubLink, memberActions, membersMissing, numbersEmpty, POST_MAX, REPORT_REASONS, postWhen, shareOrCopy, shortDay, thousands,
  type ClubDetail, type ClubErrorKey, type ClubInvite, type ClubMember, type ClubNumbers, type ClubPost, type ClubRecap, type ClubRequest, type MemberAction, type RankSport, type ReportReason,
} from "@/lib/app/clubs";
import { clubCoverUrl } from "@/lib/app/clubLogos";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import type { ClubEvents, NextRace, NextRaceWho, Outing } from "@/lib/app/outings";
import { initials } from "@/lib/app/rankings";
import { leagueColorVar, leagueInk, LEAGUE_TEXT } from "@/lib/app/rating";
import { useUnits } from "@/lib/app/units";
import { cn } from "@/lib/utils";
import { AthleteLink } from "./Athletes";
import { ClubEventsTab, clubTint, NextRaceCard, OutingCards } from "./ClubOutings";
import { clubCard, clubGradient, clubLabel, Crest, membersText, Peaks } from "./Clubs";
import { BackHeader, BottomBar, ButtonLink, Loading, Notice, PrimaryButton, Segmented, Sheet } from "./ui";

export type ClubTab = "board" | "events" | "ranking";
export type PostAction = "delete" | "pin" | "unpin" | "hide";
/** What the club page can do. Each one resolves when the database has answered; a refusal rejects and the page says why. */
export type ClubActions = {
  join: () => Promise<unknown>; cancelRequest: () => Promise<unknown>; leave: () => Promise<unknown>;
  member: (m: ClubMember, a: MemberAction) => Promise<unknown>; post: (p: ClubPost, a: PostAction) => Promise<unknown>; hideClub: (hidden: boolean) => Promise<unknown>;
};

const round = "flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] bg-background hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const sheetRow = "flex min-h-14 w-full items-center text-left text-[1.0625rem] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring";
/** A link that holds a PrimaryButton (out of the tab order): the ring shows on the link. */
const linkBtn = "block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/**
 * One of the quick actions of captain and vice: icon above, name below; at least 56 px high, a third of the row. The
 * name at 13 px: on a 320 px phone a third is 90 px, and «Nuova uscita» at 14 px (82 px plus padding and border) would
 * go on two lines.
 */
const quickBtn = "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] bg-background px-1 py-2 text-center text-[0.8125rem] font-medium leading-tight transition-transform hover:bg-muted active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** «Altri club», beside the title of the tab's root: opens «Scopri i club». */
const otherClubsLink = "flex min-h-11 shrink-0 items-center rounded-full border-[1.5px] px-4 text-[0.9375rem] font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/** A group of the club score drawn after a «+» or «=» (Figma G4), with the sign in front. */
const sign = "relative flex flex-col-reverse pl-5 before:absolute before:left-0 before:top-1 before:text-lg before:text-muted-foreground";
const Spinner = () => <Loading className="py-10" />;

function Person({ name, league, className }: { name: string; league?: string | null; className?: string }) {
  return <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-full border-2 bg-muted font-medium", className)} style={league ? { borderColor: `var(--league-${league})` } : undefined}>{initials(name)}</span>;
}

/**
 * «I numeri del club» (docs/sql/53): races finished, km raced and podiums of today's members in the last 6 months, for
 * the sport of the page, and «In salita», the member whose rating grew most in the last 30 days. With nothing yet, one
 * line instead of four zeros. Rank and points of the club stay in the header: here only what is not there.
 */
function NumbersCard({ numbers, club, meId, athleteLinks }: { numbers: ClubNumbers; club: ClubDetail; meId: string; athleteLinks: boolean }) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  const u = useUnits(lang);
  const hex = clubHex(club.color);
  const cell = (n: ReactNode, label: string) => <div className="flex min-w-0 flex-col-reverse"><dt className="truncate text-xs text-muted-foreground">{label}</dt><dd className="text-[1.375rem] font-semibold leading-tight tabular-nums">{n}</dd></div>;
  const up = numbers.rising;
  return (
    <section className={cn(clubCard, "px-5 py-4")}>
      <div className="flex flex-wrap items-baseline gap-x-2"><h3 className={clubLabel} style={{ color: hex }}>{tc.numTitle}</h3><p className="text-xs text-muted-foreground">{club.sport === "both" ? fmt(tc.numSubSport, { sport: t.ev[club.discipline] }) : tc.numSub}</p></div>
      {numbersEmpty(numbers) ? <p className="mt-1 text-[0.9375rem] text-muted-foreground">{tc.numEmpty}</p> : (
        <>
          <dl className="mt-2 grid grid-cols-3 gap-2">
            {cell(numbers.races, numbers.races === 1 ? tc.numRaces1 : tc.numRaces)}
            {cell(u.distanceNumber(numbers.km), fmt(tc.numKm, { unit: u.units.distance }))}
            {cell(numbers.podiums, numbers.podiums === 1 ? tc.numPodium1 : tc.numPodiums)}
          </dl>
          {up && (
            <p className="mt-2 flex min-h-11 items-center gap-2 border-t text-[0.9375rem]">
              <TrendingUp className="size-4 shrink-0" style={{ color: hex }} aria-hidden />
              <span className="shrink-0 text-muted-foreground">{tc.rising}</span>
              <AthleteLink id={up.userId} on={athleteLinks && up.userId !== meId} className="flex min-h-11 min-w-0 items-center font-medium focus-visible:outline-2 focus-visible:outline-ring"><span className="truncate">{up.username}</span></AthleteLink>
              <span className="ml-auto shrink-0 font-semibold tabular-nums">{fmt(tc.risingGain, { n: up.gain })}</span>
            </p>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The recap of a race on the board (docs/sql/53): made by the app from the published results, not written by anyone.
 * No author, no «…» (it can't be reported, hidden or deleted): the whole card opens the ranking of the race. Only who
 * went on the podium is named, never a time.
 */
function RecapCard({ recap, hex }: { recap: ClubRecap; hex: string }) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  const line = [
    recap.finishers === 1 ? tc.recapOf1 : fmt(tc.recapOf, { n: recap.finishers }),
    recap.podiums > 0 ? (recap.podiums === 1 ? tc.recapPodium1 : fmt(tc.recapPodiums, { n: recap.podiums })) : null,
    recap.points > 0 ? fmt(tc.recapPoints, { p: recap.points }) : null,
  ].filter(Boolean).join(" · ");
  return (
    <li>
      <Link to="/app/events/$eventId/ranking" params={{ eventId: recap.eventId }} className="flex items-center gap-3 rounded-3xl p-4 pl-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={clubTint(hex)}>
        <span className="min-w-0 flex-1">
          <span className={cn(clubLabel, "flex items-center gap-1.5")} style={{ color: hex }}><Flag className="size-3 shrink-0" aria-hidden /><span className="truncate">{tc.recapTag} · {shortDay(recap.startsAt, lang)}</span></span>
          <span className="mt-0.5 block truncate text-lg font-medium">{recap.title}</span>
          <span className="block text-[0.8125rem] text-muted-foreground">{line}</span>
          {recap.podium.length > 0 && <span className="mt-1 block break-words text-[0.9375rem]">{recap.podium.map((p) => `${ordinal(p.place, lang)} ${p.username}`).join(" · ")}</span>}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

/**
 * The page of a club (Figma G3 captain, G3b under 3 members, G4 ranking, G5b member actions, G6 visitor, G6b request
 * sent, G10 leave, G12 options). `members` and `posts` undefined = not read yet, or not readable when their retry is given.
 * On the board also the next race with at least 2 members and, for members, the next club outing (docs/sql/26): undefined
 * (not read, or block 26 not run yet) hides them. All the outings are in the «Eventi» tab (docs/sql/52), which also who
 * is not a member can open: `events` undefined = not read yet, null = can't be read now.
 * On top the cover picture when the club has one (the name stays below it, on the club colour); under the name the
 * short description.
 * From docs/sql/53, all three hidden while they can't be read (undefined or null): `numbers` («I numeri del club», on
 * top of the board), `recaps` (the recaps of the races, mixed with the posts by date under the pinned ones) and
 * `raceWho` («Chi viene?» in the next race together, members only). At the bottom of the ranking tab the notice of the
 * challenges between clubs: only an announcement.
 * `home`: the page is the root of the «Club» tab (the athlete's own club): no back arrow, and «Altri club» beside the
 * title opens «Scopri i club». Otherwise the arrow goes to `backTo` (the ranking of the clubs, or «Scopri i club» when
 * the page was opened from there). Captain and vice get the quick actions on top: «Scrivi», «Nuova uscita», «Invita»
 * (the invite link, with the phone's own sharing) and, when someone is waiting, the join requests with their number.
 * They are what the database lets a vice do as well (post_to_club, create_club_outing, club_requests); what only the
 * captain can do stays in «Gestisci club».
 */
export function ClubScreen({ club, meId, inOtherClub, members, posts, tab, onTab, onSport, onMembersRetry, onPostsRetry, athleteLinks = true, actions, outings, nextRace, onGoing, events, numbers, recaps, raceWho, home, backTo = "/app/clubs" }: {
  club: ClubDetail; meId: string; /** The athlete is in another club: joining this one is not offered. */ inOtherClub: boolean;
  home?: boolean | undefined; backTo?: string | undefined;
  members: ClubMember[] | undefined; posts: ClubPost[] | undefined; tab: ClubTab; onTab: (t: ClubTab) => void; onSport: (s: RankSport) => void;
  onMembersRetry?: (() => void) | undefined; onPostsRetry?: (() => void) | undefined; athleteLinks?: boolean; actions: ClubActions;
  outings?: Outing[] | undefined; nextRace?: NextRace | null | undefined; onGoing?: ((o: Outing, going: boolean) => Promise<unknown>) | undefined;
  events?: ClubEvents | null | undefined;
  numbers?: ClubNumbers | null | undefined; recaps?: ClubRecap[] | null | undefined; raceWho?: NextRaceWho | null | undefined;
}) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  type SheetState = null | { k: "options" } | { k: "leave" } | { k: "member"; m: ClubMember } | { k: "confirm"; m: ClubMember; a: "make_captain" | "remove" } | { k: "post"; p: ClubPost };
  const [sheet, setSheet] = useState<SheetState>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ClubErrorKey | null>(null);
  const [shared, setShared] = useState<"copied" | "failed" | null>(null);
  const run = (key: string, fn: () => Promise<unknown>, close = true) => {
    if (busy) return;
    setBusy(key); setError(null);
    fn().then(() => { if (close) setSheet(null); }, (e) => setError(clubError(e))).finally(() => setBusy(null));
  };
  const role = club.myRole, isMember = role != null, isCaptain = role === "captain", manages = isCaptain || role === "vice";
  const hex = clubHex(club.color);
  const missing = membersMissing(club.members, club.minMembers);
  const hasVice = (members ?? []).some((m) => m.role === "vice");
  const share = async () => {
    if (!club.slug) return;
    const r = await shareOrCopy(clubLink(club.slug, manages ? club.inviteCode : null), fmt(tc.shareText, { name: club.name }));
    setShared(r === "shared" ? null : r);
    if (r === "copied") setTimeout(() => setShared(null), 2500);
  };
  const strip = club.rank == null ? (isMember ? (missing === 1 ? tc.need1 : fmt(tc.needN, { n: missing })) : missing === 1 ? tc.need1Other : fmt(tc.needNOther, { n: missing }))
    : club.above ? fmt(club.above.gap === 1 ? tc.toReach1 : tc.toReach, { n: club.above.gap, rank: club.rank - 1, name: club.above.name })
    : club.lead != null ? (club.city ? fmt(club.lead === 1 ? tc.lead1 : tc.lead, { city: club.city, n: club.lead }) : fmt(club.lead === 1 ? tc.leadNoCity1 : tc.leadNoCity, { n: club.lead })) : tc.first;
  const progress = club.rank == null ? Math.min(1, club.members / club.minMembers) : club.above && club.score != null ? club.score / (club.score + club.above.gap) : 1;
  // dt before dd, as a definition list wants; flex-col-reverse keeps the number on top (Figma G3). Full white: on the
  // lighter club colours (green, teal) white at 85–90% stays under 4.5:1.
  const stat = (big: ReactNode, small: string) => <div className="flex min-w-0 flex-col-reverse"><dt className="truncate text-xs">{small}</dt><dd className="text-2xl font-semibold leading-tight tabular-nums">{big}</dd></div>;
  const links: [string, string, string | null][] = [["WhatsApp", "#25D366", club.whatsappUrl], ["Instagram", "#E1306C", club.instagramUrl], ["Strava", "#FC4C02", club.stravaUrl], [tc.website, hex, club.websiteUrl]];
  // On the board only the next outing still on (the others are in «Eventi»).
  const nextOuting = (outings ?? []).find((o) => o.status === "scheduled") ?? outings?.[0];
  const shown = members ?? [], faces = shown.slice(0, 4);
  // Posts and recaps of the races in one list; the recaps only for who reads the board.
  const feed = posts ? boardFeed(posts, club.boardOpen ? recaps ?? [] : []) : [];

  // A post of the board (the recaps of the races are drawn by RecapCard).
  const postItem = (p: ClubPost) => (
    <li key={p.id} className="rounded-3xl border-[1.5px] p-4" style={p.pinned ? { borderColor: hex } : undefined}>
      <div className="flex items-center gap-3">
        <Person name={p.author ?? "?"} className="size-10 border-0 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{p.author ?? tc.roles[p.authorRole ?? "member"]}</p>
          <p className="truncate text-xs text-muted-foreground">{[p.authorRole ? tc.roles[p.authorRole] : tc.exMember, postWhen(p.createdAt, lang, tc.ago)].join(" · ")}</p>
        </div>
        {p.pinned && <span className={cn(clubLabel, "flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-white")} style={{ background: hex }}><Pin className="size-3" aria-hidden />{tc.pinned}</span>}
        <button type="button" onClick={() => { setError(null); setSheet({ k: "post", p }); }} aria-label={tc.postMenu} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><MoreHorizontal className="size-5" aria-hidden /></button>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-[0.9375rem] leading-relaxed">{p.body}</p>
    </li>
  );

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      {home ? (
        <header className="pt-safe flex items-center gap-2 px-4 pb-2">
          <h1 className="min-w-0 flex-1 truncate pl-2 text-[1.75rem] font-medium tracking-tight">{tc.title}</h1>
          <Link to="/app/club/discover" className={otherClubsLink}>{tc.otherClubs}</Link>
          <button type="button" onClick={() => { setError(null); setSheet({ k: "options" }); }} aria-label={tc.options} className={round}><MoreHorizontal className="size-5" aria-hidden /></button>
        </header>
      ) : (
        <div className="flex items-center pr-4">
          <div className="min-w-0 flex-1"><BackHeader title={tc.title} to={backTo} /></div>
          <button type="button" onClick={() => { setError(null); setSheet({ k: "options" }); }} aria-label={tc.options} className={cn(round, "mt-[env(safe-area-inset-top)]")}><MoreHorizontal className="size-5" aria-hidden /></button>
        </div>
      )}

      <div className="space-y-3 px-4 pb-8">
        {manages && (
          <nav aria-label={tc.quick} className="space-y-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300">
            {!!club.pendingRequests && (
              <Link to="/app/clubs/$clubId/requests" params={{ clubId: club.id }} className="flex min-h-14 items-center gap-3 rounded-3xl px-4 py-2 text-[0.9375rem] font-medium leading-snug transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={clubTint(hex)}>
                <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-sm font-semibold text-white tabular-nums" style={{ background: hex }}>{club.pendingRequests}</span>
                <span className="min-w-0 flex-1">{club.pendingRequests === 1 ? tc.pendingLabel1 : tc.pendingLabelN}</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}
            <div className="grid grid-cols-3 gap-2">
              <Link to="/app/clubs/$clubId/post" params={{ clubId: club.id }} className={quickBtn}><PenLine className="size-5" style={{ color: hex }} aria-hidden />{tc.quickWrite}</Link>
              <Link to="/app/clubs/$clubId/outings/new" params={{ clubId: club.id }} className={quickBtn}><CalendarPlus className="size-5" style={{ color: hex }} aria-hidden />{tc.quickOuting}</Link>
              {/* Without an address there is no link to share: the action is not shown, instead of a button that fails. */}
              {club.slug && <button type="button" onClick={share} className={quickBtn}><UserPlus className="size-5" style={{ color: hex }} aria-hidden />{tc.quickInvite}</button>}
            </div>
          </nav>
        )}
        <section className="relative overflow-hidden rounded-3xl" style={clubGradient(club.color)}>
          {/* The cover on top, the name below it on the club colour: text over a photo has no sure contrast. */}
          {club.coverPath && <img src={clubCoverUrl(club.coverPath)} alt={fmt(tc.coverAlt, { name: club.name })} className="relative block aspect-video w-full bg-black/20 object-cover" draggable={false} />}
          <Peaks className="bottom-9" />
          <div className="relative p-5 pb-4">
            <div className="flex items-start gap-3">
              <Crest name={club.name} color={club.color} clubId={club.id} invert className="size-16 text-2xl" />
              <div className="min-w-0 flex-1 pt-1">
                <h2 className="truncate text-2xl font-semibold leading-tight">{club.name}</h2>
                <p className="mt-0.5 truncate text-sm">{[club.city, tc.sportLabel[club.sport]].filter(Boolean).join(" · ")}</p>
              </div>
              {/* On a dark veil, not a white one: white text on white at 20% over green stays at 3.5:1. */}
              {role && <span className="shrink-0 rounded-full bg-black/20 px-3 py-1 text-xs font-medium">{tc.roles[role]}</span>}
            </div>
            {club.description && <p className="mt-3 break-words text-[0.9375rem] leading-snug">{club.description}</p>}
            <dl className="mt-4 grid grid-cols-3 gap-3">
              {stat(club.rank != null ? `#${club.rank}` : "–", club.rank != null ? (club.city ? fmt(tc.inCity, { city: club.city }) : tc.inRanking) : tc.notRanked)}
              {stat(club.score != null ? thousands(club.score, lang) : "–", tc.clubPoints)}
              {stat(club.members, club.members === 1 ? tc.memberLabel : tc.membersLabel)}
            </dl>
          </div>
          <div className="relative bg-black/25 px-5 pb-4 pt-3">
            <p className="truncate text-[0.8125rem] font-medium">{strip}</p>
            <div className="mt-2 h-1.5 rounded-full bg-white/30" aria-hidden><div className="h-1.5 rounded-full bg-white" style={{ width: `${Math.max(0.04, progress) * 100}%` }} /></div>
          </div>
        </section>

        {club.hiddenByMe && <Notice>{tc.hiddenNote} <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={() => run("unhide", () => actions.hideClub(false), false)}>{tc.showAgain}</button></Notice>}
        {error && !sheet && <Notice tone="error">{tc.err[error]}</Notice>}
        {shared && <Notice tone={shared === "failed" ? "error" : "success"}>{shared === "failed" ? tc.shareFailed : tc.copied}</Notice>}

        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center">
            {faces.map((m, i) => <Person key={m.userId} name={m.username} league={m.league} className={cn("size-9 text-xs ring-2 ring-background", i > 0 && "-ml-2")} />)}
            {club.members > faces.length && members && <span className="ml-2 text-sm text-muted-foreground tabular-nums">+{club.members - faces.length}</span>}
          </div>
          {isMember ? (
            <>
              {/* Captain and vice invite from the quick actions on top. */}
              {!manages && <button type="button" onClick={share} disabled={!club.slug} className="flex h-12 min-w-28 items-center justify-center rounded-full px-6 text-base font-medium text-white active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={{ background: hex }}>{tc.invite}</button>}
              {manages && <Link to="/app/clubs/$clubId/manage" params={{ clubId: club.id }} aria-label={tc.manage} className={cn(round, "size-12")}><Settings className="size-5" aria-hidden /></Link>}
            </>
          ) : club.requested ? <span className="flex h-12 items-center rounded-full border-[1.5px] px-5 text-base font-medium text-muted-foreground">{tc.requestSent}</span>
            : (
              <button type="button" disabled={inOtherClub || club.entry === "invite" || !!busy} onClick={() => run("join", actions.join)}
                className="flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-medium text-white active:scale-[0.98] disabled:bg-[#eef0f4] disabled:text-[#4a4f5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                style={inOtherClub || club.entry === "invite" ? undefined : { background: hex }}>
                {busy === "join" && <Loader2 className="size-5 animate-spin" aria-hidden />}{inOtherClub ? tc.inOtherClub : club.entry === "invite" ? tc.inviteOnlyBtn : club.entry === "open" ? tc.joinClub : tc.askJoin}
              </button>
            )}
        </div>

        {links.some(([, , url]) => url) && (
          <ul className="flex flex-wrap gap-2">
            {links.map(([name, dot, url]) => url && (
              <li key={name}><a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><span className="size-2 rounded-full" style={{ background: dot }} aria-hidden />{name}</a></li>
            ))}
          </ul>
        )}

        <Segmented look="white" label={tc.tabs} value={tab} onChange={onTab} options={[{ value: "board", label: tc.board }, { value: "events", label: tc.events }, { value: "ranking", label: tc.ranking }]} />

        {tab === "board" ? (
          <>
            {!isMember && <p className="px-2 text-[0.8125rem] text-muted-foreground">{club.requested ? tc.requestSentNote : club.entry === "open" ? tc.openNote : club.entry === "request" ? tc.requestNote : tc.inviteNote}</p>}
            {!isMember && club.requested && <button type="button" disabled={!!busy} onClick={() => run("cancel", actions.cancelRequest)} className="flex min-h-11 items-center px-2 text-sm font-medium text-primary disabled:opacity-60">{tc.cancelRequest}</button>}
            {numbers && <NumbersCard numbers={numbers} club={club} meId={meId} athleteLinks={athleteLinks} />}
            {club.boardOpen && nextRace && <NextRaceCard race={nextRace} color={club.color} who={isMember ? raceWho : null} athleteLinks={athleteLinks} />}
            {isMember && nextOuting && onGoing && (
              <>
                <OutingCards clubId={club.id} color={club.color} outings={[nextOuting]} manages={manages} onGoing={onGoing} noNew />
                <button type="button" onClick={() => onTab("events")} className="-mt-1 flex min-h-11 items-center gap-0.5 px-2 text-[0.9375rem] font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">{t.outing.allEvents}<ChevronRight className="size-4" aria-hidden /></button>
              </>
            )}
            {!club.boardOpen ? <section className={cn(clubCard, "p-5")}><h3 className="text-lg font-semibold">{tc.membersOnly}</h3><p className="mt-1 text-sm text-muted-foreground">{tc.membersOnlySub}</p></section>
              : !posts ? (onPostsRetry ? <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onPostsRetry}>{t.common.retry}</PrimaryButton></div> : <Spinner />)
              : feed.length === 0 ? <section className={cn(clubCard, "p-5")}><h3 className="text-lg font-semibold">{tc.noPosts}</h3><p className="mt-1 text-sm text-muted-foreground">{manages ? tc.noPostsCaptain : tc.noPostsMember}</p></section>
              : (
                <ul className="space-y-3">
                  {feed.map((item) => (item.kind === "recap" ? <RecapCard key={`recap-${item.recap.eventId}`} recap={item.recap} hex={hex} /> : postItem(item.post)))}
                </ul>
              )}
          </>
        ) : tab === "events" ? <ClubEventsTab clubId={club.id} color={club.color} events={events} manages={manages} onGoing={onGoing} /> : (
          <>
            {club.sport === "both" && <Segmented label={t.rank.sport} value={club.discipline} onChange={onSport} options={(["run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} />}
            {manages && (
              <Link to="/app/clubs/$clubId/requests" params={{ clubId: club.id }} className={cn(clubCard, "flex min-h-14 items-center gap-3 px-5 font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
                <span>{tc.requests}</span>
                {!!club.pendingRequests && <span className="flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white tabular-nums" style={{ background: hex }}>{club.pendingRequests}</span>}
                <ChevronRight className="ml-auto size-5 text-muted-foreground" aria-hidden />
              </Link>
            )}
            {/* dt before dd inside each group (valid definition list); «+» and «=» drawn before the 2nd and 3rd group. */}
            <section className="rounded-3xl p-5" style={clubTint(hex)}>
              <dl className="grid grid-cols-3 items-start gap-2">
                <div className="flex flex-col-reverse"><dt className="text-xs text-muted-foreground">{fmt(tc.bestLabel, { n: club.bestRatings })}</dt><dd className="text-[1.375rem] font-semibold tabular-nums">{thousands(club.best, lang)}</dd></div>
                <div className={cn(sign, "before:content-['+']")}><dt className="text-xs text-muted-foreground">{club.finishes === 1 ? fmt(tc.finishesLabel1, { pts: club.finishPoints }) : fmt(tc.finishesLabel, { n: club.finishes, pts: club.finishPoints })}</dt><dd className="text-[1.375rem] font-semibold tabular-nums">{thousands(club.finishes * club.finishPoints, lang)}</dd></div>
                <div className={cn(sign, "before:content-['=']")}><dt className="text-xs text-muted-foreground">{tc.scoreLabel}</dt><dd className="text-[1.375rem] font-semibold tabular-nums" style={{ color: hex }}>{club.score != null ? thousands(club.score, lang) : "–"}</dd></div>
              </dl>
              {club.score == null && <p className="mt-3 text-[0.8125rem] text-muted-foreground">{fmt(tc.scoreWait, { n: club.minMembers })}</p>}
            </section>
            <p className={cn(clubLabel, "px-2 pt-1 text-muted-foreground")}>{fmt(tc.membersBy, { n: membersText(t, club.members) })}</p>
            {!members ? (onMembersRetry ? <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onMembersRetry}>{t.common.retry}</PrimaryButton></div> : <Spinner />) : (() => {
              // Figma G4: the members whose rating counts (the best `bestRatings`) have the place in the club colour; a line
              // «I primi 5 contano per il punteggio» separates them from the others when there are more.
              const counts = (m: ClubMember) => m.rank != null && m.rank <= club.bestRatings;
              const counted = shown.filter(counts), others = shown.filter((m) => !counts(m));
              const row = (m: ClubMember) => {
                const isMe = m.userId === meId, lit = isMe && m.league;
                return (
                  // Your row in the colour of your league, as in the city ranking (Figma G4 «Riga tu»).
                  <li key={m.userId} className={cn("flex items-center gap-3 py-3", isMe && "-mx-2 rounded-2xl px-2", isMe && !m.league && "bg-muted")} style={lit ? { background: leagueColorVar(m.league!), color: leagueInk(m.league!) } : undefined}>
                    <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full tabular-nums", counts(m) ? "text-xs font-bold" : "text-sm", counts(m) ? (lit ? "bg-white" : "text-white") : !isMe && "text-muted-foreground")}
                      style={counts(m) ? (lit ? { color: LEAGUE_TEXT[m.league!] } : { background: hex }) : undefined}>{m.rank ?? "–"}</span>
                    <Person name={m.username} league={lit ? null : m.league} className={cn("size-9 text-sm", lit && "border-white bg-white text-black")} />
                    <AthleteLink id={m.userId} on={athleteLinks && !isMe} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                      <span className="flex items-center gap-2"><span className="truncate font-medium">{m.username}</span>
                        {m.role !== "member" && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium", lit ? "bg-white text-black" : m.role === "og" ? "bg-muted" : "text-white")} style={lit || m.role === "og" ? undefined : { background: hex }}>{tc.roles[m.role]}</span>}</span>
                      {isMe ? <span className="block text-xs">{fmt(tc.youLine, { league: m.league ? t.leagues[m.league] : tc.noRating })}</span>
                        : m.league ? <span className="block text-xs" style={{ color: LEAGUE_TEXT[m.league] }}>{t.leagues[m.league]}</span>
                        : <span className="block text-xs text-muted-foreground">{tc.noRating}</span>}
                      {/* Script 43: only members with a rated race count for the club score; the others have no place yet. */}
                      {m.rank == null && m.rating != null && <span className={cn("block text-xs", !lit && "text-muted-foreground")}>{tc.countsAfter}</span>}
                    </AthleteLink>
                    <span className="shrink-0 text-lg font-medium tabular-nums">{m.rating ?? "–"}</span>
                    {isCaptain && !isMe && <button type="button" onClick={() => { setError(null); setSheet({ k: "member", m }); }} aria-label={fmt(tc.memberMenu, { name: m.username })} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><MoreHorizontal className="size-5" aria-hidden /></button>}
                  </li>
                );
              };
              return counted.length === club.bestRatings && others.length > 0 ? (
                <div className={cn(clubCard, "px-4")}>
                  <ol className="divide-y">{counted.map(row)}</ol>
                  <p className={cn(clubLabel, "flex items-center gap-2 py-1.5 text-center before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border")} style={{ color: hex }}>{fmt(tc.countTop, { n: club.bestRatings })}</p>
                  <ol start={counted.length + 1} className="divide-y">{others.map(row)}</ol>
                </div>
              ) : <ol className={cn(clubCard, "divide-y px-4")}>{shown.map(row)}</ol>;
            })()}
            {members && members.length < club.members && <p className="px-2 text-[0.8125rem] text-muted-foreground">{tc.someHidden}</p>}
            {/* Challenges between clubs: only the announcement, nothing to tap. */}
            <section className={cn(clubCard, "px-5 py-4")}>
              <div className="flex items-center gap-2"><h3 className="text-[1.0625rem] font-medium">{tc.challengesTitle}</h3><span className={cn(clubLabel, "rounded-full bg-muted px-2.5 py-1")}>{tc.challengesSoon}</span></div>
              <p className="mt-1 text-sm text-muted-foreground">{tc.challengesBody}</p>
            </section>
          </>
        )}
      </div>

      {/* G12: options. */}
      <Sheet open={sheet?.k === "options"} onOpenChange={(o) => !o && setSheet(null)} title={club.name}>
        <div className="px-6 pb-4">
          <div className="divide-y">
            {error && <div className="pb-3"><Notice tone="error">{tc.err[error]}</Notice></div>}
            {club.slug && <button type="button" className={sheetRow} onClick={() => { setSheet(null); void share(); }}>{manages ? tc.shareInvite : tc.share}</button>}
            {manages && <Link to="/app/clubs/$clubId/manage" params={{ clubId: club.id }} className={sheetRow}>{tc.manage}</Link>}
            <Link to="/app/clubs/$clubId/report" params={{ clubId: club.id }} className={cn(sheetRow, "text-destructive")}>{tc.report}</Link>
            {!isMember && <button type="button" className={sheetRow} disabled={!!busy} onClick={() => run("hide", () => actions.hideClub(!club.hiddenByMe))}>{club.hiddenByMe ? tc.showAgain : tc.hide}</button>}
            {isMember && <button type="button" className={cn(sheetRow, "text-destructive")} onClick={() => setSheet({ k: "leave" })}>{tc.leave}</button>}
          </div>
          {/* «Annulla» at the bottom, as in Figma G12. */}
          <PrimaryButton variant="outline" className="mt-3" onClick={() => setSheet(null)}>{tc.cancel}</PrimaryButton>
        </div>
      </Sheet>

      {/* G10: leave. The captain passes the role first, unless alone. */}
      <Sheet open={sheet?.k === "leave"} onOpenChange={(o) => !o && setSheet(null)} title={fmt(tc.leaveTitle, { name: club.name })}>
        <div className="space-y-3 px-6 pb-4">
          <p className="pb-2 text-muted-foreground">{isCaptain && club.members > 1 ? tc.leaveCaptain : club.members === 1 ? tc.leaveLast : tc.leaveBody}</p>
          {error && <Notice tone="error">{tc.err[error]}</Notice>}
          {!(isCaptain && club.members > 1) && <PrimaryButton className="bg-destructive text-white" loading={busy === "leave"} onClick={() => run("leave", actions.leave)}>{tc.leave}</PrimaryButton>}
          <PrimaryButton variant="outline" onClick={() => setSheet(null)}>{tc.leaveStay}</PrimaryButton>
        </div>
      </Sheet>

      {/* G5b: what the captain can do on a member. */}
      <Sheet open={sheet?.k === "member"} onOpenChange={(o) => !o && setSheet(null)} title={sheet?.k === "member" ? sheet.m.username : ""}>
        {sheet?.k === "member" && (
          <div className="px-6 pb-4">
            <p className="pb-2 text-sm text-muted-foreground">{fmt(tc.since, { role: tc.roles[sheet.m.role], d: new Date(sheet.m.joinedAt).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { month: "short", year: "numeric", timeZone: "Europe/Rome" }) })}</p>
            {error && <div className="pb-2"><Notice tone="error">{tc.err[error]}</Notice></div>}
            <div className="divide-y">
              {memberActions(sheet.m.role, hasVice).map((a) => (
                <button key={a} type="button" disabled={!!busy} className={cn(sheetRow, a === "remove" && "text-destructive")}
                  onClick={() => (a === "make_captain" || a === "remove" ? setSheet({ k: "confirm", m: sheet.m, a }) : run(a, () => actions.member(sheet.m, a)))}>
                  <span className="flex-1">{tc.act[a]}</span>{busy === a && <Loader2 className="size-5 animate-spin" aria-hidden />}
                </button>
              ))}
            </div>
            <PrimaryButton variant="outline" className="mt-3" onClick={() => setSheet(null)}>{tc.cancel}</PrimaryButton>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet?.k === "confirm"} onOpenChange={(o) => !o && setSheet(null)} title={sheet?.k === "confirm" ? tc.act[sheet.a] : ""}>
        {sheet?.k === "confirm" && (
          <div className="space-y-3 px-6 pb-4">
            <p className="pb-2 text-muted-foreground">{fmt(sheet.a === "remove" ? tc.removeConfirm : tc.captainConfirm, { name: sheet.m.username })}</p>
            {error && <Notice tone="error">{tc.err[error]}</Notice>}
            <PrimaryButton className={sheet.a === "remove" ? "bg-destructive text-white" : undefined} loading={busy === sheet.a} onClick={() => run(sheet.a, () => actions.member(sheet.m, sheet.a))}>{tc.confirmYes}</PrimaryButton>
            <PrimaryButton variant="outline" onClick={() => setSheet(null)}>{tc.cancel}</PrimaryButton>
          </div>
        )}
      </Sheet>

      {/* The «…» of a post: who manages pins and deletes, the others report or hide. */}
      <Sheet open={sheet?.k === "post"} onOpenChange={(o) => !o && setSheet(null)} title={tc.postMenu}>
        {sheet?.k === "post" && (
          <div className="px-6 pb-4">
            <div className="divide-y">
              {error && <div className="pb-3"><Notice tone="error">{tc.err[error]}</Notice></div>}
              {manages && <button type="button" disabled={!!busy} className={sheetRow} onClick={() => run("pin", () => actions.post(sheet.p, sheet.p.pinned ? "unpin" : "pin"))}>{sheet.p.pinned ? tc.unpin : tc.pin}</button>}
              {sheet.p.authorId !== meId && <Link to="/app/clubs/$clubId/report" params={{ clubId: club.id }} search={{ post: sheet.p.id }} className={cn(sheetRow, "text-destructive")}>{tc.reportPost}</Link>}
              {sheet.p.authorId !== meId && <button type="button" disabled={!!busy} className={sheetRow} onClick={() => run("hidePost", () => actions.post(sheet.p, "hide"))}>{tc.hidePost}</button>}
              {sheet.p.canDelete && <button type="button" disabled={!!busy} className={cn(sheetRow, "text-destructive")} onClick={() => run("delete", () => actions.post(sheet.p, "delete"))}>{tc.deletePost}</button>}
            </div>
            <PrimaryButton variant="outline" className="mt-3" onClick={() => setSheet(null)}>{tc.cancel}</PrimaryButton>
          </div>
        )}
      </Sheet>
    </main>
  );
}

/** A club the athlete is in but that an admin suspended or closed: only the name, why, and the way out. */
export function ClubStopped({ club, onLeave, home, backTo = "/app/clubs" }: { club: ClubDetail; onLeave: () => Promise<unknown>; /** The root of the «Club» tab: no back arrow, «Altri club» beside the title. */ home?: boolean | undefined; backTo?: string | undefined }) {
  const { t } = useAppLang();
  const tc = t.club;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClubErrorKey | null>(null);
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      {home ? (
        <header className="pt-safe flex items-center gap-2 px-4 pb-2">
          <h1 className="min-w-0 flex-1 truncate pl-2 text-[1.75rem] font-medium tracking-tight">{tc.title}</h1>
          <Link to="/app/club/discover" className={otherClubsLink}>{tc.otherClubs}</Link>
        </header>
      ) : <BackHeader title={tc.title} to={backTo} />}
      <div className="space-y-4 px-4 pb-8 pt-2">
        <div className="flex items-center gap-3 px-2"><Crest name={club.name} color={club.color} clubId={club.id} className="size-12 text-base" /><h2 className="truncate text-xl font-semibold">{club.name}</h2></div>
        <Notice>{club.status === "hidden" ? tc.suspended : tc.closed}</Notice>
        {error && <Notice tone="error">{tc.err[error]}</Notice>}
        <PrimaryButton variant="outline" loading={!!busy} onClick={() => { setBusy(true); setError(null); onLeave().catch((e) => { setError(clubError(e)); setBusy(false); }); }}>{tc.leave}</PrimaryButton>
      </div>
    </main>
  );
}

/** Manage club (Figma G8): the captain's menu. The vice sees only the join requests. */
export function ManageScreen({ club, onShareInvite, onReset, shareState, onLeave }: {
  club: ClubDetail; onShareInvite: () => void; onReset: () => Promise<unknown>; shareState?: "copied" | "failed" | null; /** «Leave the club» (Figma G8). */ onLeave?: () => Promise<unknown>;
}) {
  const { t } = useAppLang();
  const tc = t.club;
  const [reset, setReset] = useState<null | "ask" | "busy" | "done" | "error">(null);
  const [leave, setLeave] = useState<null | "ask" | "busy">(null);
  const [leaveError, setLeaveError] = useState<ClubErrorKey | null>(null);
  const blocked = club.myRole === "captain" && club.members > 1;
  const isCaptain = club.myRole === "captain";
  const row = "flex min-h-[4.25rem] w-full items-center gap-3 px-5 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring";
  const inner = (title: string, sub: string) => <><span className="min-w-0 flex-1"><span className="block text-[1.0625rem] font-medium">{title}</span><span className="block text-[0.8125rem] text-muted-foreground">{sub}</span></span><ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></>;
  const p = { clubId: club.id };
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tc.manage} to={`/app/clubs/${club.id}`} />
      <div className="space-y-4 px-4 pb-8 pt-2">
        <div className={cn(clubCard, "divide-y overflow-hidden")}>
          {isCaptain && <Link to="/app/clubs/$clubId/edit" params={p} className={row}>{inner(tc.mEdit, tc.mEditSub)}</Link>}
          <Link to="/app/clubs/$clubId/requests" params={p} className={row}>{inner(tc.requests, club.pendingRequests ? fmt(tc.mRequestsN, { n: club.pendingRequests }) : tc.mRequests0)}</Link>
          <Link to="/app/clubs/$clubId" params={p} search={{ tab: "ranking" }} className={row}>{inner(tc.mMembers, tc.mMembersSub)}</Link>
          {club.slug && <Link to="/club/$slug" params={{ slug: club.slug }} className={row}>{inner(tc.mWeb, tc.mWebSub)}</Link>}
          {club.slug && club.inviteCode && <button type="button" onClick={onShareInvite} className={row}>{inner(tc.mInvite, tc.mInviteSub)}</button>}
          {isCaptain && <button type="button" onClick={() => setReset("ask")} className={row}>{inner(tc.mReset, tc.mResetSub)}</button>}
        </div>
        {onLeave && (
          <button type="button" onClick={() => { setLeaveError(null); setLeave("ask"); }} className={cn(clubCard, "flex min-h-[4.25rem] w-full flex-col justify-center px-5 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring")}>
            <span className="block text-[1.0625rem] font-medium text-destructive">{tc.leave}</span>
            <span className="block text-[0.8125rem] text-muted-foreground">{blocked ? tc.leaveCaptain : club.members === 1 ? tc.leaveLast : tc.leaveBody}</span>
          </button>
        )}
        {shareState && <Notice tone={shareState === "failed" ? "error" : "success"}>{shareState === "failed" ? tc.shareFailed : tc.copied}</Notice>}
        {reset === "done" && <Notice tone="success">{tc.mResetDone}</Notice>}
        <p className="px-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{tc.mNote}</p>
      </div>
      <Sheet open={reset === "ask" || reset === "busy" || reset === "error"} onOpenChange={(o) => !o && setReset(null)} title={tc.mReset}>
        <div className="space-y-3 px-6 pb-4">
          <p className="pb-2 text-muted-foreground">{tc.mResetSub}.</p>
          {reset === "error" && <Notice tone="error">{tc.err.generic}</Notice>}
          <PrimaryButton loading={reset === "busy"} onClick={() => { setReset("busy"); onReset().then(() => setReset("done"), () => setReset("error")); }}>{tc.confirmYes}</PrimaryButton>
          <PrimaryButton variant="outline" onClick={() => setReset(null)}>{tc.cancel}</PrimaryButton>
        </div>
      </Sheet>
      {onLeave && (
        <Sheet open={leave != null} onOpenChange={(o) => !o && setLeave(null)} title={fmt(tc.leaveTitle, { name: club.name })}>
          <div className="space-y-3 px-6 pb-4">
            <p className="pb-2 text-muted-foreground">{blocked ? tc.leaveCaptain : club.members === 1 ? tc.leaveLast : tc.leaveBody}</p>
            {leaveError && <Notice tone="error">{tc.err[leaveError]}</Notice>}
            {!blocked && <PrimaryButton className="bg-destructive text-white" loading={leave === "busy"} onClick={() => { setLeave("busy"); setLeaveError(null); onLeave().catch((e) => { setLeaveError(clubError(e)); setLeave("ask"); }); }}>{tc.leave}</PrimaryButton>}
            <PrimaryButton variant="outline" onClick={() => setLeave(null)}>{tc.leaveStay}</PrimaryButton>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** Join requests (Figma G9): captain and vice accept or reject. `elsewhere`: the last accepted athlete had already joined another club. */
export function RequestsScreen({ clubId, color, requests, onRetry, busyId, error, elsewhere, onDecide }: {
  clubId: string; color: string; requests: ClubRequest[] | undefined; onRetry?: (() => void) | undefined; busyId?: string | null; error?: ClubErrorKey | null; elsewhere?: boolean; onDecide: (r: ClubRequest, accept: boolean) => void;
}) {
  const { t } = useAppLang();
  const tc = t.club;
  const btn = "flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-base font-medium disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tc.requests} to={`/app/clubs/${clubId}`} />
      <div className="space-y-3 px-4 pb-8 pt-2">
        {error && <Notice tone="error">{tc.err[error]}</Notice>}
        {elsewhere && <Notice>{tc.reqElsewhere}</Notice>}
        {!requests ? (onRetry ? <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></div> : <Spinner />)
          : requests.length === 0 ? <p className="px-6 py-10 text-center text-muted-foreground">{tc.reqEmpty}</p> : (
            <>
              <p className={cn(clubLabel, "px-2 text-muted-foreground")}>{requests.length === 1 ? tc.reqWaiting1 : fmt(tc.reqWaitingN, { n: requests.length })}</p>
              <ul className="space-y-3">
                {requests.map((r) => (
                  <li key={r.id} className={cn(clubCard, "p-4")}>
                    <AthleteLink id={r.userId} on className="flex min-h-11 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                      <Person name={r.username} league={r.league} className="size-11 text-sm" />
                      <span className="min-w-0"><span className="block truncate text-[1.0625rem] font-medium">{r.username}</span>
                        <span className="block text-xs text-muted-foreground">{[r.league && t.leagues[r.league], r.rating, r.racesDone === 1 ? tc.races1 : fmt(tc.racesN, { n: r.racesDone })].filter((x) => x != null && x !== "").join(" · ")}</span></span>
                    </AthleteLink>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busyId != null} onClick={() => onDecide(r, true)} className={cn(btn, "text-white")} style={{ background: clubHex(color) }}>{busyId === r.id && <Loader2 className="size-4 animate-spin" aria-hidden />}{tc.accept}</button>
                      <button type="button" disabled={busyId != null} onClick={() => onDecide(r, false)} className={cn(btn, "border-[1.5px]")}>{tc.reject}</button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        <p className="px-2 text-[0.8125rem] text-muted-foreground">{tc.reqNote}</p>
      </div>
    </main>
  );
}

/** New post (Figma G11): text up to 500 characters and «pin to top». No «notify the members»: club notifications don't exist yet. */
export function PostScreen({ clubId, busy, error, onPublish }: { clubId: string; busy?: boolean; error?: ClubErrorKey | null; onPublish: (body: string, pinned: boolean) => void }) {
  const { t } = useAppLang();
  const tc = t.club;
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const n = body.trim().length, long = n > POST_MAX;
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <BackHeader title={tc.newPost} to={`/app/clubs/${clubId}`} />
        <div className="space-y-3 px-4 pb-6 pt-2">
          <div className={cn("rounded-3xl border-[1.5px] p-4 focus-within:border-foreground", long && "border-destructive")}>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} autoFocus placeholder={tc.postPh} aria-label={tc.newPost} aria-invalid={long || undefined}
              className="block w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed outline-none placeholder:text-muted-foreground" />
            <p className={cn("mt-2 text-right text-xs tabular-nums", long ? "text-destructive" : "text-muted-foreground")}>{fmt(tc.postCount, { n, max: POST_MAX })}</p>
            {/* Read aloud only when the text gets too long, not the count at every letter. */}
            <p className="sr-only" aria-live="polite">{long ? tc.postLong : ""}</p>
          </div>
          <label htmlFor="post-pin" className={cn(clubCard, "flex min-h-14 cursor-pointer items-center justify-between gap-4 px-5 text-[1.0625rem]")}>{tc.postPin}<Switch id="post-pin" checked={pinned} onCheckedChange={setPinned} /></label>
          <p className="px-2 text-[0.8125rem] text-muted-foreground">{tc.postNote}</p>
          {error && <Notice tone="error">{tc.err[error]}</Notice>}
        </div>
      </main>
      <BottomBar><PrimaryButton type="button" disabled={n === 0 || long} loading={!!busy} onClick={() => onPublish(body.trim(), pinned)}>{n === 0 ? tc.postNeed : long ? tc.postLong : tc.publish}</PrimaryButton></BottomBar>
    </>
  );
}

/** Report a club or one of its posts (Figma G12b) and the thank-you page (G12c). */
export function ReportScreen({ clubId, clubName, isPost, busy, error, sent, onSend }: { clubId: string; clubName: string; isPost: boolean; busy?: boolean; error?: ClubErrorKey | null; sent: boolean; onSend: (reason: ReportReason, details: string) => void }) {
  const { t } = useAppLang();
  const tc = t.club;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  if (sent) return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <header className="pt-safe px-6 pb-2"><h1 className="pt-3 text-[1.375rem] font-medium tracking-tight">{tc.reportTitle}</h1></header>
        <div className="flex flex-col items-center px-8 pt-12 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-10" strokeWidth={3} aria-hidden /></span>
          <h2 className="mt-6 text-xl font-semibold" role="status">{tc.reportSent}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{tc.reportSentSub}</p>
        </div>
      </main>
      <BottomBar><ButtonLink to="/app/clubs" variant="outline">{tc.backToClubs}</ButtonLink></BottomBar>
    </>
  );
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <BackHeader title={tc.reportTitle} to={`/app/clubs/${clubId}`} />
        <div className="space-y-3 px-4 pb-6 pt-2">
          <div className="px-2"><h2 id="report-what" className="text-[1.0625rem] font-medium">{isPost ? tc.reportWhatPost : fmt(tc.reportWhat, { name: clubName })}</h2><p className="mt-1 text-xs text-muted-foreground">{tc.reportAnon}</p></div>
          <div role="radiogroup" aria-labelledby="report-what" className={cn(clubCard, "divide-y px-5")}>
            {REPORT_REASONS.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className="flex min-h-14 w-full items-center gap-4 text-left text-[1.0625rem] focus-visible:outline-2 focus-visible:outline-ring">
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border-2", reason === r ? "border-primary" : "border-border")} aria-hidden>{reason === r && <span className="size-3 rounded-full bg-primary" />}</span>{tc.reasons[r]}
              </button>
            ))}
          </div>
          <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} maxLength={500} placeholder={tc.reportDetails} aria-label={tc.reportDetails}
            className="block w-full resize-none rounded-3xl border-[1.5px] bg-background p-4 text-[1.0625rem] outline-none placeholder:text-muted-foreground focus:border-foreground" />
          {!isPost && <p className="px-2 text-[0.8125rem] text-muted-foreground">{tc.reportHideHint}</p>}
          {error && <Notice tone="error">{tc.err[error]}</Notice>}
        </div>
      </main>
      <BottomBar><PrimaryButton type="button" disabled={!reason} loading={!!busy} onClick={() => reason && onSend(reason, details)}>{reason ? tc.reportSend : tc.reportNeed}</PrimaryButton></BottomBar>
    </>
  );
}

/** Opened from an invite link after login (Figma G13): the club, and «join» or «not now». `invite` null = the code is no longer valid. */
export function InviteScreen({ invite, busy, error, onJoin }: { invite: ClubInvite | null; busy?: boolean; error?: ClubErrorKey | null; onJoin: () => void }) {
  const { t } = useAppLang();
  const tc = t.club;
  const head = <header className="pt-safe px-6 pb-2"><h1 className="pt-3 text-[1.375rem] font-medium tracking-tight">{tc.title}</h1></header>;
  if (!invite) return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">{head}<div className="px-8 pt-12 text-center"><h2 className="text-xl font-semibold">{tc.inviteGone}</h2><p className="mt-2 text-sm text-muted-foreground">{tc.inviteGoneSub}</p></div></main>
      <BottomBar><ButtonLink to="/app/clubs" variant="outline">{tc.backToClubs}</ButtonLink></BottomBar>
    </>
  );
  const already = invite.myClubId === invite.id, other = invite.myClubId != null && !already;
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        {head}
        <div className="space-y-4 px-4 pb-6">
          <section className="relative overflow-hidden rounded-3xl px-6 pb-7 pt-7 text-center" style={clubGradient(invite.color)}>
            <Peaks />
            <Crest name={invite.name} color={invite.color} clubId={invite.id} invert className="relative mx-auto size-20 text-3xl" />
            {/* Full white on the club colour: at 90% it stays under 4.5:1 on green and teal. */}
            <p className="relative mt-4 text-[0.9375rem]">{tc.invitedIn}</p>
            <h2 className="relative text-[1.75rem] font-medium leading-tight">{invite.name}</h2>
            <p className="relative mt-1 text-sm">{[tc.sportLabel[invite.sport], invite.city, membersText(t, invite.members), invite.captain && fmt(tc.inviteBy, { name: invite.captain })].filter(Boolean).join(" · ")}</p>
          </section>
          <section className={cn(clubCard, "p-5")}><p className="font-medium">{tc.inviteOne}</p><p className="mt-2 text-[0.8125rem] text-muted-foreground">{tc.inviteNext}</p></section>
          {already && <Notice tone="success">{tc.inviteAlready}</Notice>}
          {other && <Notice>{tc.inviteOther}</Notice>}
          {error && <Notice tone="error">{tc.err[error]}</Notice>}
        </div>
      </main>
      <BottomBar>
        {already ? <ButtonLink to="/app/clubs/$clubId" params={{ clubId: invite.id }}>{tc.goToClub}</ButtonLink>
          : <PrimaryButton type="button" disabled={other} loading={!!busy} onClick={onJoin}>{other ? tc.inOtherClub : tc.joinClub}</PrimaryButton>}
        <ButtonLink to={other ? "/app/clubs/$clubId" : "/app/clubs"} params={other ? { clubId: invite.myClubId! } : {}} variant="outline">{other ? tc.goToClub : tc.notNow}</ButtonLink>
      </BottomBar>
    </>
  );
}
