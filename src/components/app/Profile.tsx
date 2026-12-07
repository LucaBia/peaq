import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { dateParts, type AppEvent } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, LEAGUES, leagueColorVar, leagueInk, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Counters } from "./Athletes";
import { Crest } from "./Clubs";
import { Notice, PrimaryButton, Segmented } from "./ui";

type Sport = "run" | "bike";
export type ProfileRating = { discipline: string; rating: number; league: string; provisional: boolean; placement_races_completed: number; placement_races_required: number };

const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const card = "block rounded-3xl border p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Profile tab: league-coloured top with the bib number, the counters right under it, then rating, Stage and upcoming races. */
export function ProfileScreen({ bib, username, ratings, level, xp, racesDone, followers = 0, following = 0, socialLinks = false, upcoming, onUpcomingRetry, actions, club }: {
  /** The line under the counters: the athlete's club, or «join a club» with null. Left out (undefined), no line. */
  club?: { id: string; name: string; color: string } | null | undefined;
  bib: number | null; username: string; ratings: ProfileRating[]; level: number; xp: number; racesDone: number; upcoming: AppEvent[]; actions?: ReactNode;
  /** Set when the races could not be loaded: an error with "try again" instead of "no races scheduled". */
  onUpcomingRetry?: (() => void) | undefined;
  followers?: number; following?: number;
  /** Followers and Following open their lists: only once following is switched on (see lib/app/social.ts). */
  socialLinks?: boolean;
}) {
  const { t, lang } = useAppLang();
  const sports = (["run", "bike"] as const).filter((s) => ratings.some((r) => r.discipline === s));
  const [sport, setSport] = useState<Sport>(sports[0] ?? "run");
  const r = ratings.find((x) => x.discipline === sport);
  const league = (r?.league as League | undefined) ?? "collina";
  const ink = leagueInk(league);
  const next = nextLeague(league);
  const nextXp = xpForNextStage(level), stageXp = xpInStage(level, xp);
  const nextPrize = t.guide.stage.prizes.find((p) => p.s > level);
  const left = r ? Math.max(0, r.placement_races_required - r.placement_races_completed) : 0;

  return (
    <main className="flex-1 animate-in fade-in duration-300">
      <section className="relative overflow-hidden pb-12 text-center" style={{ background: leagueColorVar(league), color: ink }}>
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full" aria-hidden>
          <path d="M0 120 L0 70 L90 40 L150 62 L230 14 L300 56 L400 30 L400 120Z" fill="black" opacity="0.08" />
          <path d="M0 120 L0 96 L120 70 L200 92 L290 60 L400 84 L400 120Z" fill="black" opacity="0.1" />
        </svg>
        <header className="pt-safe relative flex items-center justify-between px-6 pb-1 text-left">
          <h1 className="text-[1.75rem] font-bold tracking-tight">{t.prof.title}</h1>
          <div className="-mr-2 flex items-center">{actions}</div>
        </header>
        <p className="font-display relative pt-2 leading-[0.9]" style={{ fontSize: bib && bib >= 1000 ? "6.5rem" : "8.5rem" }} aria-label={`${t.ev.yourBib} ${bib ?? ""}`}>{bib ?? "—"}</p>
        <p className="relative mt-2 text-lg font-bold uppercase tracking-wide">{username}</p>
        {r && <p className={cn(label, "relative mt-1.5 inline-block rounded-full bg-white px-3 py-1 text-black")}>{t.leagues[league]} · {t.ev[sport]}</p>}
      </section>

      <div className="relative -mt-6 space-y-3 rounded-t-[1.75rem] bg-background px-4 pb-8 pt-4">
        <Counters items={[{ n: racesDone, label: t.soc.races }, { n: followers, label: t.soc.followers, ...(socialLinks && { to: "followers" as const }) }, { n: following, label: t.soc.following, ...(socialLinks && { to: "following" as const }) }]} />

        {club !== undefined && (
          <Link to={club ? "/app/clubs/$clubId" : "/app/clubs"} params={club ? { clubId: club.id } : {}} className="flex min-h-14 items-center gap-3 rounded-3xl border px-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {club && <Crest name={club.name} color={club.color} className="size-8 text-[0.6875rem]" />}
            <span className="min-w-0 flex-1 truncate">{club ? <><span className="text-sm text-muted-foreground">{t.club.profileLine} · </span><span className="font-semibold">{club.name}</span></> : <span className="font-medium">{t.club.profileNone}</span>}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        )}

        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((s) => ({ value: s, label: t.ev[s] }))} />}

        {r ? (
          <Link to="/app/stats" className={card}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">{sport === "run" ? t.app.runRating : t.app.bikeRating}</span>
              <span className="flex items-center gap-0.5 text-sm font-semibold">{t.prof.stats}<ChevronRight className="size-4" aria-hidden /></span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-6xl font-light tabular-nums leading-none">{r.rating}{r.provisional && <span className="text-muted-foreground">?</span>}</span>
              <span className="rounded-full px-5 py-2.5 font-semibold" style={{ background: leagueColorVar(league), color: ink }}>{t.leagues[league]}</span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{r.provisional ? fmt(t.prof.provisionalLeft, { n: left }) : ""}</span>
              <span className="font-semibold">{next ? fmt(t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - r.rating), league: t.leagues[next] }) : t.rank.topLeague}</span>
            </div>
            <LeagueBar league={league} rating={r.rating} />
          </Link>
        ) : <p className="rounded-3xl bg-muted p-5 text-muted-foreground">{t.prof.noRating}</p>}

        <Link to="/app/stage" className={card}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-2xl font-bold">{t.app.level} {level}</span>
            <span className="text-sm tabular-nums text-muted-foreground">{stageXp} / {nextXp} {t.app.xp}</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
            <div className="h-2 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{nextPrize ? fmt(t.prof.nextPrize, { n: nextPrize.s, prize: nextPrize.t }) : t.prof.allPrizes}</p>
        </Link>

        <section className="pt-3">
          <h2 className="px-1 text-xl font-bold tracking-tight">{t.prof.nextRaces}</h2>
          {onUpcomingRetry ? <div className="mt-3 space-y-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onUpcomingRetry}>{t.common.retry}</PrimaryButton></div>
          : upcoming.length === 0 ? <p className="mt-2 px-1 text-sm text-muted-foreground">{t.app.noUpcoming}</p> : (
            <ul className="mt-3 space-y-3">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <Link to="/app/events/$eventId" params={{ eventId: e.id }} className="relative flex h-32 flex-col justify-between overflow-hidden rounded-3xl bg-black p-4 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/20 to-black/80" />
                    <div className="relative flex items-start justify-between gap-2">
                      {/* On its own dark chip: over a light photo the shade alone does not reach 4.5:1. */}
                      <span className={cn(label, "rounded-full bg-black/60 px-2.5 py-1")}>{e.startsAt ? dateParts(e.startsAt, lang).full : t.ev.dateTbd}</span>
                      {e.inviteOnly && <span className={cn(label, "rounded-full bg-white px-2.5 py-1 text-black")}>{t.ev.inviteOnly}</span>}
                    </div>
                    <div className="relative"><p className="font-display text-2xl uppercase leading-none">{e.title}</p><p className="mt-1 text-xs text-white/90">{e.location}</p></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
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
