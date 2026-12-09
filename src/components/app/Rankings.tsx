import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, List, Loader2, Mountain } from "lucide-react";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, LEAGUE_TEXT, LEAGUES, leagueColorVar, leagueInk, leagueRange, nextLeague, type League } from "@/lib/app/rating";
import { initials, ratingGap, type FollowEntry, type RankEntry, type RankMe, type RankSport } from "@/lib/app/rankings";
import { cn } from "@/lib/utils";
import { AthleteLink } from "./Athletes";
import { ScopeTabs } from "./Clubs";
import { RankingsMountain } from "./RankingsMountain";
import { ButtonLink, Notice, PrimaryButton, Segmented } from "./ui";

/** What the list shows: everyone in the city, one league, or «Seguiti» (you and who you follow, from every city). */
type Filter = League | "all" | "following";
/** The «Seguiti» ranking of each sport; `entries` is missing while it is read or when reading failed (`error`). */
export type RankFollowing = { /** How many people you follow (from the Profile counts); unknown while it is read or if it failed. */ count?: number | undefined; entries?: Record<RankSport, FollowEntry[]> | undefined; error?: boolean | undefined; onRetry?: (() => void) | undefined };
/** Set while the athlete looks at the ranking of another city (Figma E4 · Scelta città): they are not in it. */
export type RankAway = { city: string; onHome: () => void };
const chip = "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";

function Avatar({ entry, className }: { entry?: RankEntry | undefined; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-muted font-medium", entry ? "border-2" : "border-2 border-dashed text-muted-foreground", className)}
      style={entry ? { borderColor: `var(--league-${entry.league})` } : undefined} aria-hidden>
      {entry ? initials(entry.username) : "?"}
    </span>
  );
}

/** Rankings tab: the mountain (default, as in Figma) or the list, for one city (the athlete's, or one picked with `onCity`) and one sport. */
export function Rankings({ me, entries, athleteLinks = false, still, following, onCity, away, clubsTab = false }: {
  me: RankMe; entries: Record<RankSport, RankEntry[]>; /** Names open the athlete's profile (only once following is switched on). */ athleteLinks?: boolean; /** Shown as a picture (landing): the mountain doesn't scroll to the athlete. */ still?: boolean;
  /** Given once following is switched on: adds the «Seguiti» filter. */
  following?: RankFollowing | undefined;
  /** Opens the city picker: the city name becomes a button. */
  onCity?: (() => void) | undefined; away?: RankAway | undefined;
  /** Adds the «Atleti / Club» switch under the sport (clubs open). */
  clubsTab?: boolean;
}) {
  const { t } = useAppLang();
  const [sport, setSport] = useState<RankSport>(me.ratings.run || !me.ratings.bike ? "run" : "bike");
  const [view, setView] = useState<"mountain" | "list">("mountain");
  const [filter, setFilter] = useState<Filter>("all");
  const followOn = filter === "following" && !!following;
  const followed = followOn ? following?.entries?.[sport] : undefined;
  const all = entries[sport];
  // Who you follow (Figma E4 · Montagna: green border): known once «Seguiti» is read; empty until then.
  const followedIds = new Set((following?.entries?.[sport] ?? []).filter((e) => e.userId !== me.userId).map((e) => e.userId));
  // In another city the athlete is a visitor: no position of their own.
  const mine = away ? undefined : all.find((e) => e.userId === me.userId);
  const city = away?.city ?? me.city;
  const toggle = "flex size-11 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const on = "border-foreground bg-foreground text-background";

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <div className={cn("pt-safe z-30 bg-background px-4 pb-3", view === "mountain" && "sticky top-0")}>
        <div className="flex items-center gap-2 pl-2 pt-4">
          {/* Titolo pagina: 28 Regular (docs/04). In the athlete look font-medium is Kanit Regular. */}
          <h1 className="flex-1 text-[1.75rem] font-medium tracking-tight">{t.app.rankTitle}</h1>
          <button type="button" onClick={() => setView("mountain")} aria-pressed={view === "mountain"} aria-label={t.rank.viewMountain} className={cn(toggle, view === "mountain" && on)}><Mountain className="size-5" aria-hidden /></button>
          <button type="button" onClick={() => setView("list")} aria-pressed={view === "list"} aria-label={t.rank.viewList} className={cn(toggle, view === "list" && on)}><List className="size-5" aria-hidden /></button>
          {city && (onCity
            ? <button type="button" onClick={onCity} aria-label={`${t.rank.cityTitle}: ${city}`} className="flex min-h-11 max-w-32 items-center gap-1 rounded-full border pl-3 pr-2 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><span className="truncate">{city}</span><ChevronDown className="size-4 shrink-0" aria-hidden /></button>
            : <span className="max-w-28 truncate rounded-full border px-3 py-1.5 text-base font-medium">{city}</span>)}
        </div>
        {/* Sport and Atleti | Club side by side, as in Figma E4 and G1. */}
        <div className={cn("mt-3", clubsTab && "grid grid-cols-2 gap-2")}>
          <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={(["run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} />
          {clubsTab && <ScopeTabs value="athletes" />}
        </div>
        {/* On the mountain the list's chips are not there: «Seguiti» floats on the sky just under the header, white like the
            league signs, and stays there while the mountain scrolls (Figma E4 · Montagna · Seguiti). */}
        {view === "mountain" && following && (
          <div className="relative h-0">
            <button type="button" onClick={() => setFilter(followOn ? "all" : "following")} aria-pressed={followOn}
              className={cn("absolute left-0 top-[1.375rem] min-h-11 rounded-full px-4 text-[0.8125rem] font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.16)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", followOn ? "bg-foreground text-background" : "bg-white text-black")}>
              {t.soc.following}
            </button>
          </div>
        )}
      </div>
      {view === "list" ? <RankingsList key={sport} me={me} sport={sport} all={all} mine={mine} athleteLinks={athleteLinks} filter={followOn || filter !== "following" ? filter : "all"} onFilter={setFilter} following={following} followed={followed} away={away} />
        : followOn && !followed ? <div className="px-4 pt-20"><FollowingWait following={following} /></div>
        : <RankingsMountain key={sport + (followOn ? "-following" : "")} me={me} sport={sport} all={followed ?? all} mine={followed ? followed.find((e) => e.userId === me.userId) : mine} athleteLinks={athleteLinks} still={still} amongFollowed={!!followed} followedIds={followedIds} noFollowing={following?.count === 0} away={followed ? undefined : away} />}
    </main>
  );
}

/** «Seguiti» while it is being read, or when it could not be read: never an empty list in its place. */
function FollowingWait({ following }: { following: RankFollowing | undefined }) {
  const { t } = useAppLang();
  if (!following?.error) return <div className="flex justify-center py-10"><Loader2 className="size-7 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>;
  return <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice>{following.onRetry && <PrimaryButton variant="outline" onClick={following.onRetry}>{t.common.retry}</PrimaryButton>}</div>;
}

/** List view: your card, next to beat, the filters, then the podium and the list of the city, or «Seguiti». Empty until the first race is run. */
function RankingsList({ me, sport, all, mine, athleteLinks, filter, onFilter, following, followed, away }: {
  me: RankMe; sport: RankSport; all: RankEntry[]; mine: RankEntry | undefined; athleteLinks: boolean; filter: Filter; onFilter: (f: Filter) => void;
  following: RankFollowing | undefined; followed: FollowEntry[] | undefined; away: RankAway | undefined;
}) {
  const { t, lang } = useAppLang();
  const shown = filter === "all" || filter === "following" ? all : all.filter((e) => e.league === filter);
  const ahead = mine ? all.filter((e) => e.rank < mine.rank).at(-1) : undefined;
  const podium = [shown[1], shown[0], shown[2]] as const;
  const filters = ["all", ...(following ? (["following"] as const) : []), ...[...LEAGUES].reverse()] as const;
  // «Ospite» (docs/sql/31): lives in another city and raced in this one in the last 6 months.
  const leagueLine = (e: RankEntry) => (e.guest ? fmt(t.persone31.guestOf, { league: t.leagues[e.league] }) : t.leagues[e.league]);
  const guests = shown.some((e) => e.guest);

  return (
    <div className="px-4 pb-8">
      {away ? (
        <section className="mt-3 rounded-3xl border p-5">
          <p className={cn(label, "text-muted-foreground")}>{fmt(t.rank.awayTitle, { city: away.city })}</p>
          <p className="mt-1 text-[0.9375rem]">{t.rank.awaySub}</p>
          <button type="button" onClick={away.onHome} className="mt-1 flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline">{t.rank.awayBack}<ChevronRight className="size-4" aria-hidden /></button>
        </section>
      ) : <MyCard me={me} sport={sport} mine={mine} total={all.length} />}

      {mine && ahead && (
        <div className="mt-3 flex items-center gap-3 rounded-3xl border p-4">
          <Avatar entry={ahead} className="size-9 text-sm" />
          <div className="min-w-0 flex-1"><p className={cn(label, "text-muted-foreground")}>{t.rank.nextToBeat}</p><p className="truncate font-medium">{ahead.username} · {ordinal(ahead.rank, lang)}</p></div>
          <p className="text-[0.9375rem] font-medium">{ahead.rating - mine.rating === 1 ? t.rank.pointsAhead1 : ahead.rating > mine.rating ? fmt(t.rank.pointsAhead, { n: ahead.rating - mine.rating }) : t.rank.sameRating}</p>
        </div>
      )}

      {(all.length > 0 || following) && (
        <div role="group" aria-label={t.rank.filter} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {filters.map((l) => (
            <button key={l} type="button" onClick={() => onFilter(l)} aria-pressed={filter === l} className={cn(chip, filter === l && "border-foreground bg-foreground text-background")}>
              {l === "all" ? t.rank.all : l === "following" ? t.soc.following : t.leagues[l]}
            </button>
          ))}
        </div>
      )}

      {filter === "following" ? (
        <div className="mt-3 space-y-3">
          <p className="px-2 text-[0.8125rem] text-muted-foreground">{t.rank.followingHint}</p>
          {followed ? <FollowingRows me={me} sport={sport} rows={followed} athleteLinks={athleteLinks} none={following?.count === 0} /> : <FollowingWait following={following} />}
          <Link to="/app/athletes" search={{ tab: "following" }} className="flex min-h-[3.25rem] items-center justify-center gap-1 rounded-full border font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{following?.count === 0 ? t.rank.searchAthletes : t.rank.findAthletes}<ChevronRight className="size-4" aria-hidden /></Link>
        </div>
      ) : <>
      {all.length > 0 && shown.length === 0 ? (
        <p className="mt-10 px-6 text-center text-muted-foreground">{t.rank.leagueEmpty}</p>
      ) : !(away && all.length === 0) && (
        <div className="mt-3 rounded-3xl border p-4">
          <ol className="grid grid-cols-3 items-end gap-2 text-center">
            {podium.map((e, i) => {
              // The city position, as in the rows below and on your card: ties share it, the league filter keeps it.
              const place = [2, 1, 3][i]!;
              return (
                <li key={i} className="flex min-w-0 flex-col items-center">
                  <span className="relative">
                    <Avatar entry={e} className={place === 1 ? "size-[4.5rem] text-xl" : "size-14 text-base"} />
                    <span className={cn("absolute -bottom-2 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-bold", e ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>{e ? e.rank : place}</span>
                  </span>
                  {e && <><p className="mt-3 w-full truncate text-[0.9375rem] font-medium">{e.username}</p><p className="text-xs" style={{ color: LEAGUE_TEXT[e.league] }}>{leagueLine(e)}</p><p className="text-lg font-medium tabular-nums">{e.rating}</p></>}
                </li>
              );
            })}
          </ol>
          {all.length === 0 && <p className="mt-5 text-center text-sm text-muted-foreground">{me.city ? fmt(t.rank.podiumEmptyCity, { city: me.city }) : t.rank.podiumEmpty}</p>}
        </div>
      )}

      {all.length === 0 ? (away ? <p className="mt-10 px-6 text-center text-muted-foreground">{fmt(t.rank.awayEmpty, { city: away.city })}</p> : (
        <div className="mt-3 rounded-3xl border p-2">
          <MyRow me={me} sport={sport} />
          <div className="px-4 pb-4 pt-6 text-center">
            <h2 className="text-lg font-medium">{t.rank.emptyTitle}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t.rank.emptySub}</p>
            <ButtonLink to="/app/events" className="mt-5">{t.rank.seePilot}</ButtonLink>
          </div>
        </div>
      )) : shown.length > 3 && (
        <ol className="mt-3 divide-y rounded-3xl border px-4">
          {shown.slice(3).map((e) => {
            // Your row in the colour of your league, as in Figma E4 («Riga Tu»): black text on the light leagues, white on Cresta and PEAQ.
            const isMe = e.userId === me.userId;
            return (
              <li key={e.userId} className={cn("flex items-center gap-3 py-2", isMe && "-mx-2 rounded-2xl px-2")} style={isMe ? { background: leagueColorVar(e.league), color: leagueInk(e.league) } : undefined}>
                <span className="w-8 shrink-0 font-medium tabular-nums">{e.rank}</span>
                {isMe ? <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-medium text-black" aria-hidden>{initials(e.username)}</span>
                  : <Avatar entry={e} className="size-8 text-xs" />}
                <AthleteLink id={e.userId} on={athleteLinks && !isMe} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center"><span className="block truncate font-medium">{isMe ? `${t.rank.you} · ${e.username}` : e.username}</span><span className="block text-xs" style={isMe ? undefined : { color: LEAGUE_TEXT[e.league] }}>{leagueLine(e)}</span></AthleteLink>
                <span className="text-lg font-medium tabular-nums">{e.rating}</span>
              </li>
            );
          })}
        </ol>
      )}
      {filter !== "all" && filter !== "following" && shown.length > 0 && shown.length < 10 && (away?.city ?? me.city) && (
        <p className="mt-3 px-2 text-[0.8125rem] text-muted-foreground">
          {fmt(shown.length === 1 ? (sport === "run" ? t.rank.fewRun1 : t.rank.fewBike1) : sport === "run" ? t.rank.fewRun : t.rank.fewBike, { n: shown.length, city: (away?.city ?? me.city)!, league: t.leagues[filter] })}{" "}
          {nextLeague(filter) ? fmt(t.rank.fewNeed, { range: leagueRange(filter) }) : fmt(t.rank.fewNeedTop, { n: LEAGUE_FLOOR[filter] })}
        </p>
      )}
      {guests && <p className="mt-3 px-2 text-[0.8125rem] text-muted-foreground">{t.persone31.guestNote}</p>}
      </>}
    </div>
  );
}

/** «Seguiti» (Figma E4 · Seguiti): you and the athletes you follow, with league, city, rating and how far they are from you. */
function FollowingRows({ me, sport, rows, athleteLinks, none }: { me: RankMe; sport: RankSport; rows: FollowEntry[]; athleteLinks: boolean; /** You follow nobody (Figma E4 · nuovo iscritto · Seguiti). */ none?: boolean }) {
  const { t } = useAppLang();
  const myRating = rows.find((e) => e.userId === me.userId)?.rating ?? me.ratings[sport]?.rating;
  if (none) return <div className="rounded-3xl bg-muted p-5 text-center"><h2 className="text-lg font-medium">{t.rank.followNone}</h2><p className="mt-1 text-[0.9375rem] text-muted-foreground">{t.rank.followNoneSub}</p></div>;
  if (!rows.some((e) => e.userId !== me.userId)) return <p className="rounded-3xl bg-muted p-5 text-[0.9375rem] text-muted-foreground">{t.rank.followingEmpty}</p>;
  return (
    <ol className="rounded-3xl border p-2">
      {rows.map((e) => {
        const sub = [t.leagues[e.league], e.city].filter(Boolean).join(" · ");
        if (e.userId === me.userId) return (
          <li key={e.userId} className="flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2" style={{ background: leagueColorVar(e.league), color: leagueInk(e.league) }}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-medium text-black" aria-hidden>{initials(e.username)}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.rank.you} · {e.username}</span><span className="block truncate text-xs">{sub}</span></span>
            <span className="text-lg font-medium tabular-nums">{e.rating}</span>
          </li>
        );
        const gap = myRating != null ? ratingGap(e.rating, myRating) : null;
        return (
          <li key={e.userId} className="flex min-h-14 items-center gap-3 px-3 py-2">
            <Avatar entry={e} className="size-8 text-xs" />
            {/* League and city in the league's colour (Figma E4 · Seguiti). */}
            <AthleteLink id={e.userId} on={athleteLinks} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center"><span className="block truncate font-medium">{e.username}</span><span className="block truncate text-xs" style={{ color: LEAGUE_TEXT[e.league] }}>{sub}</span></AthleteLink>
            <span className="text-right"><span className="block text-lg font-medium tabular-nums leading-tight">{e.rating}</span>{gap && <span className="block text-xs text-muted-foreground">{gap.side === "level" ? t.rank.sameRating : fmt(gap.side === "ahead" ? t.rank.ahead : t.rank.behind, { n: gap.n })}</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The coloured card on top: position, rating and points to the next league, or "not ranked yet". */
function MyCard({ me, sport, mine, total }: { me: RankMe; sport: RankSport; mine: RankEntry | undefined; total: number }) {
  const { t } = useAppLang();
  const r = me.ratings[sport];
  if (!r) return <div className="mt-3 rounded-3xl bg-muted p-5 text-muted-foreground">{sport === "run" ? t.rank.noRun : t.rank.noBike}</div>;
  const league = mine?.league ?? r.league, rating = mine?.rating ?? r.rating;
  const next = nextLeague(league);
  const progress = next ? Math.min(1, Math.max(0, (rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 1;
  return (
    <section className="mt-3 rounded-3xl p-5" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>
      <div className="flex items-start justify-between gap-3">
        <p className={label}>{[t.rank.yourPosition, me.city].filter(Boolean).join(" · ")}</p>
        {/* The league in its colour on white, as in Figma E4 (the dark tone for the light leagues). */}
        <span className="rounded-full bg-white px-3 py-1 text-sm font-medium" style={{ color: LEAGUE_TEXT[league] }}>{t.leagues[league]}</span>
      </div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="flex items-baseline gap-2"><span className="text-[2.5rem] font-medium leading-none tabular-nums">#{mine ? mine.rank : "—"}</span><span className="text-sm">{!mine ? t.rank.notRanked : total === 1 ? (sport === "run" ? t.rank.ofRun1 : t.rank.ofBike1) : fmt(sport === "run" ? t.rank.ofRun : t.rank.ofBike, { n: total })}</span></p>
        {mine && <span className="text-[1.75rem] font-medium tabular-nums leading-none">{rating}</span>}
      </div>
      <div className="mt-4 h-1.5 rounded-full bg-white/40"><div className="h-1.5 rounded-full bg-current" style={{ width: mine ? `${progress * 100}%` : 0 }} /></div>
      <p className="mt-2 text-[0.8125rem]">{!mine ? (me.hidden ? t.rank.hidden : me.raced ? t.rank.unrated : t.rank.firstRace) : next ? fmt(LEAGUE_FLOOR[next] - rating === 1 ? t.rank.toNext1 : t.rank.toNext, { n: LEAGUE_FLOOR[next] - rating, league: t.leagues[next] }) : t.rank.topLeague}</p>
    </section>
  );
}

function MyRow({ me, sport }: { me: RankMe; sport: RankSport }) {
  const { t } = useAppLang();
  const r = me.ratings[sport];
  if (!r) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: leagueColorVar(r.league), color: leagueInk(r.league) }}>
      <span className="w-5 font-medium">—</span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-medium text-black" aria-hidden>{initials(me.username)}</span>
      <div className="min-w-0"><p className="truncate font-medium">{t.rank.you} · {me.username}</p><p className="text-xs">{t.leagues[r.league]}</p></div>
    </div>
  );
}
