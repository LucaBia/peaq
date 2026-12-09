import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { dateParts, matchesSport, singleStart, type AppEvent } from "@/lib/app/events";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { lobbyPhaseAt } from "@/lib/app/lobby";
import { LEAGUE_FLOOR, LEAGUE_TEXT, LEAGUES, leagueColorVar, leagueInk, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import { capital, daysTo, lobbyPhrase, spotHeld, type MyUpcoming } from "@/lib/app/stats";
import { cn } from "@/lib/utils";
import { Counters } from "./Athletes";
import { Crest } from "./Clubs";
import { ButtonLink, Loading, Notice, PrimaryButton, Segmented } from "./ui";

type Sport = "run" | "bike";
export type ProfileRating = { discipline: string; rating: number; league: string; provisional: boolean; placement_races_completed: number; placement_races_required: number };

const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const card = "block rounded-3xl border p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** A change of rating as it is read aloud: +24, −9 (a real minus), 0; with an arrow, so the colour is not the only sign. */
const deltaText = (n: number) => `${n > 0 ? "▲" : n < 0 ? "▼" : "•"} ${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

/** Profile tab (Figma B1): league-coloured top with the bib number, then the sport switch, rating and Stage, the counters and the club, and my next races. */
export function ProfileScreen({ bib, username, ratings, level, xp, racesDone, followers = 0, following = 0, socialLinks = false, upcoming, mine, onUpcomingRetry, actions, club, lastDelta }: {
  /** The line under the counters: the athlete's club, or «join a club» with null. Left out (undefined), no line. */
  club?: { id: string; name: string; color: string } | null | undefined;
  bib: number | null; username: string; ratings: ProfileRating[]; level: number; xp: number; racesDone: number; actions?: ReactNode;
  /**
   * My races still to come, soonest first (see `upcomingMine`); undefined while they are read. The landing passes a
   * sample race without `mine`: every race given is then one where I have a spot.
   */
  upcoming: AppEvent[] | undefined;
  /** My registration to each race of `upcoming`, by race id: status, league I start with, place on the waiting list. */
  mine?: Record<string, MyUpcoming> | undefined;
  /** Set when the races could not be loaded: an error with "try again" instead of "no races". */
  onUpcomingRetry?: (() => void) | undefined;
  followers?: number; following?: number;
  /** Followers and Following open their lists: only once following is switched on (see lib/app/social.ts). */
  socialLinks?: boolean;
  /**
   * How much the last race moved the rating of each sport (Figma B1 «▲ +24 nell'ultima gara»): left out until it is
   * read; null when that race did not move it («invariato»).
   */
  lastDelta?: Partial<Record<Sport, number | null | undefined>> | undefined;
}) {
  const { t } = useAppLang();
  const sports = (["run", "bike"] as const).filter((s) => ratings.some((r) => r.discipline === s));
  const [sport, setSport] = useState<Sport>(sports[0] ?? "run");
  const r = ratings.find((x) => x.discipline === sport);
  const league = (r?.league as League | undefined) ?? "collina";
  const ink = leagueInk(league);
  const next = nextLeague(league);
  const nextXp = xpForNextStage(level), stageXp = xpInStage(level, xp);
  const nextPrize = t.guide.stage.prizes.find((p) => p.s > level);
  const left = r ? Math.max(0, r.placement_races_required - r.placement_races_completed) : 0;
  const delta = lastDelta?.[sport];

  return (
    <main className="flex-1 animate-in fade-in duration-300">
      <section className="relative overflow-hidden pb-12 text-center" style={{ background: leagueColorVar(league), color: ink }}>
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full" aria-hidden>
          <path d="M0 120 L0 70 L90 40 L150 62 L230 14 L300 56 L400 30 L400 120Z" fill="black" opacity="0.08" />
          <path d="M0 120 L0 96 L120 70 L200 92 L290 60 L400 84 L400 120Z" fill="black" opacity="0.1" />
        </svg>
        <header className="pt-safe relative flex items-center justify-between px-6 pb-1 text-left">
          <h1 className="text-[1.75rem] font-normal tracking-tight">{t.prof.title}</h1>
          <div className="-mr-2 flex items-center">{actions}</div>
        </header>
        {/* The words before the number are only for screen readers: a paragraph can't take a name of its own (aria-label). */}
        <p className="font-display relative pt-2 leading-[0.9]" style={{ fontSize: bib && bib >= 1000 ? "6.5rem" : "8.5rem" }}><span className="sr-only">{t.ev.yourBib} </span>{bib ?? "—"}</p>
        <p className="relative mt-2 text-lg font-bold uppercase tracking-wide">{username}</p>
        {r && <p className={cn(label, "relative mt-1.5 inline-block rounded-full bg-white px-3 py-1 text-black")}>{t.leagues[league]} · {t.ev[sport]}</p>}
      </section>

      <div className="relative -mt-6 space-y-3 rounded-t-[1.75rem] bg-background px-4 pb-8 pt-4">
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((s) => ({ value: s, label: t.ev[s] }))} />}

        {r ? (
          <Link to="/app/stats" className={card}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{sport === "run" ? t.app.runRating : t.app.bikeRating}</span>
              <span className="flex items-center gap-0.5 font-medium">{t.prof.stats}<ChevronRight className="size-4" aria-hidden /></span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              {/* In the colour of the league as in Figma B1: the dark shade of the light leagues, readable on white. */}
              <span className="text-6xl font-light tabular-nums leading-none" style={{ color: LEAGUE_TEXT[league] }}>{r.rating}{r.provisional && <span className="text-muted-foreground">?</span>}</span>
              <span className="rounded-full px-6 py-2.5 text-xl font-medium leading-6" style={{ background: leagueColorVar(league), color: ink }}>{t.leagues[league]}</span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              {r.provisional && left > 0 ? <span className="text-muted-foreground">{left === 1 ? t.prof.provisionalLeft1 : fmt(t.prof.provisionalLeft, { n: left })}</span>
                : delta !== undefined ? <span className={cn("tabular-nums", delta != null && delta > 0 ? "text-success" : delta != null && delta < 0 ? "text-destructive" : "text-muted-foreground")}>{fmt(t.prof.lastRace, { n: delta == null || delta === 0 ? t.mieGare.unchanged : deltaText(delta) })}</span>
                : <span />}
              <span className="font-medium">{next ? fmt(LEAGUE_FLOOR[next] - r.rating === 1 ? t.rank.toNext1 : t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - r.rating), league: t.leagues[next] }) : t.rank.topLeague}</span>
            </div>
            <LeagueBar league={league} rating={r.rating} />
          </Link>
        ) : <p className="rounded-3xl bg-muted p-5 text-muted-foreground">{t.prof.noRating}</p>}

        <Link to="/app/stage" className={card}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[1.75rem] font-medium leading-tight">{t.app.level} {level}</span>
            <span className="text-sm tabular-nums text-muted-foreground">{stageXp} / {nextXp} {t.app.xp}</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
            <div className="h-2 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{nextPrize ? fmt(t.prof.nextPrize, { n: nextPrize.s, prize: nextPrize.t }) : t.prof.allPrizes}</p>
        </Link>

        <Counters items={[{ n: racesDone, label: t.soc.races }, { n: followers, label: t.soc.followers, ...(socialLinks && { to: "followers" as const }) }, { n: following, label: t.soc.following, ...(socialLinks && { to: "following" as const }) }]} />

        {club !== undefined && (
          <Link to={club ? "/app/clubs/$clubId" : "/app/clubs"} params={club ? { clubId: club.id } : {}} className="flex min-h-14 items-center gap-3 rounded-3xl border px-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {club && <Crest name={club.name} color={club.color} clubId={club.id} className="size-8 text-[0.6875rem]" />}
            <span className="min-w-0 flex-1 truncate">{club ? <><span className="text-sm text-muted-foreground">{t.club.profileLine} · </span><span className="font-semibold">{club.name}</span></> : <span className="font-medium">{t.club.profileNone}</span>}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        )}

        {/* With two sports the races follow the switch, as in Figma B1 Run and Bike; with one, all of them. */}
        <NextRaces races={upcoming && (sports.length > 1 ? upcoming.filter((e) => matchesSport(e, sport)) : upcoming)} any={(upcoming?.length ?? 0) > 0}
          mine={mine} racesDone={racesDone} onRetry={onUpcomingRetry} />
      </div>
    </main>
  );
}

/**
 * «Prossime gare» (Figma B1): my races still to come. The soonest where the spot is mine is the blue card «La tua prossima
 * gara», with «Lobby ›» once its lobby is open; then two more at most, each with what is still open: the waiting list and
 * my place in it, a spot offered, a payment to make, or when the lobby opens. «Vedi tutte ›» opens «Le mie gare».
 * Without races: «Ancora nessuna gara» for who has never raced (Figma B1 · nuovo iscritto), otherwise «Nessuna gara in
 * programma»; both lead to Events. `any`: I have races to come in some sport (maybe not the one on screen).
 */
function NextRaces({ races, any, mine, racesDone, onRetry }: {
  races: AppEvent[] | undefined; any: boolean; mine: Record<string, MyUpcoming> | undefined; racesDone: number; onRetry: (() => void) | undefined;
}) {
  const { t } = useAppLang();
  const title = <h2 className="px-1 text-[1.375rem] font-bold tracking-tight">{t.prof.nextRaces}</h2>;
  if (onRetry) return <section className="space-y-3 pt-3">{title}<Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></section>;
  if (!races) return <section className="pt-3">{title}<Loading /></section>;
  if (races.length === 0) {
    const first = racesDone === 0 && !any;
    return (
      <section className="mt-3 rounded-[1.75rem] border p-5">
        <h2 className="font-light text-muted-foreground">{t.mieGare.firstLabel}</h2>
        <p className="mt-1 text-2xl">{first ? t.mieGare.firstTitle : t.mieGare.noneTitle}</p>
        <p className="mt-2 font-light">{first ? t.mieGare.firstSub : t.mieGare.noneSub}</p>
        <ButtonLink to="/app/events" className="mt-4">{first ? t.mieGare.firstCta : t.inbox.find}</ButtonLink>
      </section>
    );
  }
  const now = Date.now();
  // Without `mine` (the landing) every race given is one of mine with a spot.
  const my = (e: AppEvent): MyUpcoming => mine?.[e.id] ?? { status: "confirmed", league: null };
  const next = races.find((e) => spotHeld(my(e).status));
  const others = races.filter((e) => e !== next).slice(0, next ? 2 : 3);
  return (
    <section className="space-y-3 pt-3">
      <div className="flex items-center justify-between gap-3">
        {title}
        <Link to="/app/races" className="flex min-h-11 shrink-0 items-center gap-0.5 rounded-full px-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{t.mieGare.seeAll}<ChevronRight className="size-4" aria-hidden /></Link>
      </div>
      {next && <NextCard e={next} my={my(next)} now={now} />}
      {others.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-[1.75rem] border">
          {others.map((e) => <li key={e.id}><OtherRace e={e} my={my(e)} now={now} /></li>)}
        </ul>
      )}
    </section>
  );
}

/** "mar 10 nov · 19:15 · Milano", or "Data in arrivo · Milano". */
function useWhen() {
  const { t, lang } = useAppLang();
  return (e: AppEvent) => {
    const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
    return [d ? d.short : t.ev.dateTbd, d?.time, e.location].filter(Boolean).join(" · ");
  };
}

/**
 * The blue card «La tua prossima gara» (Figma B1): how many days to go, where and when, the league I start with and the
 * lobby. The whole card opens the race; once the lobby is open «Lobby ›» opens it, as a link of its own above the card.
 */
function NextCard({ e, my, now }: { e: AppEvent; my: MyUpcoming; now: number }) {
  const { t, lang } = useAppLang();
  const when = useWhen();
  const days = daysTo(e.startsAt, now);
  const chip = days === 0 ? t.mieGare.today : days === 1 ? t.mieGare.tomorrow : days != null && days > 1 ? fmt(t.mieGare.inDays, { n: days }) : null;
  const open = lobbyPhaseAt(e.startsAt, now) === "open";
  const note = [my.league ? (singleStart(e) ? t.ev.singleStart : fmt(t.mieGare.startWith, { league: t.leagues[my.league] })) : null, lobbyPhrase(t, lang, e.startsAt, now)].filter(Boolean).join(" · ");
  const pill = "flex shrink-0 items-center gap-0.5 rounded-full bg-white px-4 text-[0.9375rem] font-medium text-primary";
  return (
    <div className="relative rounded-[1.75rem] bg-primary p-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-white/90">{t.mieGare.next}</p>
        {chip && <span className={cn(label, "shrink-0 rounded-full bg-white/20 px-2.5 py-1")}>{chip}</span>}
      </div>
      <Link to="/app/events/$eventId" params={{ eventId: e.id }}
        className="mt-1 block truncate text-[1.75rem] font-medium leading-tight outline-none after:absolute after:inset-0 after:rounded-[1.75rem] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring">{e.title}</Link>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-light text-white/90">{when(e)}</p>
          {note && <p className="mt-1 text-[0.8125rem] text-white/90">{capital(note)}</p>}
        </div>
        {open ? (
          // White focus ring: the blue one of the app would disappear on the blue card.
          <Link to="/app/events/$eventId/lobby" params={{ eventId: e.id }} aria-label={`${t.mieGare.lobby} · ${e.title}`}
            className={cn(pill, "relative z-10 min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white")}>{t.mieGare.lobby}<ChevronRight className="size-4" aria-hidden /></Link>
        ) : <span aria-hidden className={cn(pill, "min-h-9")}>{t.mieGare.info}<ChevronRight className="size-4" /></span>}
      </div>
    </div>
  );
}

/** Another race of mine still to come (Figma B1 «Card Altre prossime»): name, when and where, what is still open. */
function OtherRace({ e, my, now }: { e: AppEvent; my: MyUpcoming; now: number }) {
  const { t, lang } = useAppLang();
  const when = useWhen();
  const lobby = spotHeld(my.status) ? lobbyPhrase(t, lang, e.startsAt, now) : null;
  const note = my.status === "waiting" ? (my.waitingPosition ? fmt(t.mieGare.waiting, { n: ordinal(my.waitingPosition, lang) }) : t.races.mine.waiting)
    : my.status === "offered" ? t.races.mine.offered
    : my.status === "pending_payment" ? t.races.mine.toPay
    : lobby && capital(lobby);
  return (
    <Link to="/app/events/$eventId" params={{ eventId: e.id }} className="flex min-h-[4.5rem] flex-col justify-center gap-1 px-6 py-3 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-lg">{e.title}</span>
        <span aria-hidden className="flex shrink-0 items-center text-[0.9375rem]">{t.mieGare.info}<ChevronRight className="size-4" /></span>
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm font-light text-muted-foreground">
        <span>{when(e)}</span>
        {note && <span className="text-[0.8125rem]">{note}</span>}
      </span>
    </Link>
  );
}

/**
 * «Sei offline» (Figma B1 · Offline): the Profile keeps showing what was read last, with the time, and offers to try
 * again. Sits just above the tab bar of the app layout (3.5rem + its bottom safe area + 1px border).
 */
export function OfflineBar({ at, busy, onRetry }: { /** When the data on screen was read. */ at: number; busy?: boolean; onRetry: () => void }) {
  const { t, lang } = useAppLang();
  const time = new Date(at).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="sticky z-20 px-4 pb-2" style={{ bottom: "calc(3.5rem + max(env(safe-area-inset-bottom), 1rem) + 1px)" }}>
      <div role="status" className="flex min-h-11 items-center justify-between gap-3 rounded-full bg-black pl-5 pr-1 text-sm text-white shadow-[0_6px_16px_rgba(0,0,0,0.25)]">
        <span className="truncate">{fmt(t.prof.offline, { time })}</span>
        <button type="button" onClick={onRetry} disabled={busy} className="min-h-11 shrink-0 rounded-full px-4 font-medium text-[#8cb2ff] disabled:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white">{t.common.retry}</button>
      </div>
    </div>
  );
}

/** Six segments, one per league; the athlete's one is full colour with a marker at their rating. */
function LeagueBar({ league, rating }: { league: League; rating: number }) {
  const next = nextLeague(league);
  const pos = next ? Math.min(1, Math.max(0, (rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 0.5;
  return (
    <div className="mt-2 grid grid-cols-6 gap-1" aria-hidden>
      {LEAGUES.map((l) => (
        <span key={l} className="relative h-1.5 rounded-full" style={{ background: `var(--league-${l})`, opacity: l === league ? 1 : 0.3 }}>
          {l === league && <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-background" style={{ left: `${pos * 100}%`, borderColor: `var(--league-${l})` }} />}
        </span>
      ))}
    </div>
  );
}
