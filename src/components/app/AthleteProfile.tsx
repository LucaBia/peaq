import { useState } from "react";
import { RACE_TZ } from "@/lib/app/events";
import { useMutationState } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Flag, ListOrdered, MapPin, Medal, MoreHorizontal, Route, Star, TrendingUp } from "lucide-react";
import { Crest } from "./Clubs";
import { RatingChart, useStatCells } from "./Stats";
import { ReportReasonForm, reportErrorText } from "./ReportReason";
import { Notice, PrimaryButton, Segmented, Sheet } from "./ui";
import { useUnits } from "@/lib/app/units";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, leagueColorVar, leagueInk, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import { pointsToPass } from "@/lib/app/rankings";
import type { AthletePublic } from "@/lib/app/social";
import { summarize, type AthleteClub, type AthleteStats, type NextRace, type StatSport } from "@/lib/app/stats";
import type { ReportReason } from "@/lib/app/clubs";
import { cn } from "@/lib/utils";

const card = "rounded-[1.75rem] border-[1.5px]";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const heading = "px-1 pt-3 text-xl font-bold tracking-tight";
/** One icon for each of the six numbers of `useStatCells`, in the same order. */
const STAT_ICONS = [Flag, Medal, Route, ListOrdered, TrendingUp, Star];
/** A change of rating as it is read aloud: +27, −6 (a real minus), 0. */
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;
const arrow = (n: number) => (n > 0 ? "▲" : n < 0 ? "▼" : "•");
/** The league colour washed out with white, for backgrounds that hold black text (the plain colour, never the PEAQ gradient). */
const tint = (l: League, pct: number) => `color-mix(in oklab, var(--league-${l}) ${pct}%, white)`;

/** The bib number on a small tile, with the wave of the bib in the league colour: the athlete's "photo". */
function BibTile({ bib, name, league }: { bib: number | null; name: string; league: League }) {
  const { t } = useAppLang();
  return (
    <span role="img" aria-label={bib != null ? fmt(t.soc.bibOf, { n: bib }) : name}
      className="relative -mt-12 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-[1.75rem] bg-white text-black shadow-[0_16px_32px_-14px_rgb(0_0_0/0.4)] ring-[5px] ring-background">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <path d="M0 74 C 14 68, 26 80, 42 74 S 68 66, 82 72 S 96 76, 100 70 L100 100 L0 100Z" fill={`var(--league-${league})`} />
      </svg>
      <span className="font-display relative -mt-3 leading-none tabular-nums" style={{ fontSize: bib != null && bib >= 1000 ? "1.75rem" : "2.375rem" }}>{bib ?? name.slice(0, 2).toUpperCase()}</span>
    </span>
  );
}

/**
 * Another athlete's profile (Figma B9, rearranged on purpose so it doesn't look like one's own Profile). It reads like a
 * public page: a slim cover in the league colour, the bib number on a tile, name, the three counters and a wide Follow;
 * then what the others may know: rating (the one coloured card), the numbers of the races, how the rating went, the
 * latest races, the Stage.
 * `mine` = the ratings of who is looking. `stats` has its own request: undefined while it loads, null when it failed.
 */
export function AthleteScreen({ athlete: a, isMe, busy, error, mine, stats, onStatsRetry, nextRace, club, onToggle, onReport, onBlock }: {
  athlete: AthletePublic; isMe: boolean; busy?: boolean; error?: boolean; mine?: Partial<Record<StatSport, number>> | undefined;
  stats: AthleteStats | null | undefined; onStatsRetry?: () => void;
  /** «Prossima gara» (Figma B9, docs/sql/31): null or missing = nothing to show (none, hidden by the athlete, or not readable). */
  nextRace?: NextRace | null | undefined;
  /** The club with the role (Figma B9 «Whyrun Milano · Vice», docs/sql/36): null or missing = no line. */
  club?: AthleteClub | null | undefined;
  onToggle: () => void; onReport: (reason: ReportReason, details: string) => Promise<void>; onBlock: () => Promise<void>;
}) {
  const { t, lang } = useAppLang();
  const loc = lang === "it" ? "it-IT" : "en-GB";
  const [menu, setMenu] = useState(false);
  // The sheet first offers report or block; «Segnala» turns it into the choice of the reason (docs/sql/31).
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [sending, setSending] = useState<"report" | "block" | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const act = (what: "report" | "block", run: () => Promise<void>, done: () => void) => {
    setSending(what); setSheetError(null);
    run().then(done, (e) => setSheetError(what === "report" ? reportErrorText(e, t) : t.soc.actionError)).finally(() => setSending(null));
  };
  // The page only says that following failed (`error`); why is in the failed request itself, the last one that went
  // wrong. Who switched off new followers gets a clear answer: "try again" would never work.
  const failure = useMutationState({ filters: { status: "error" }, select: (m) => m.state.error }).at(-1);
  const failed = String((failure as { message?: unknown } | null | undefined)?.message ?? "");
  const refused = !!error && failed.includes("not_accepting");
  // The daily limit of docs/sql/31: 50 «segui» a day.
  const tooMany = !!error && failed.includes("too_many_follows");

  const sports = (["run", "bike"] as const).filter((s) => a.ratings[s]);
  // Open on a sport the two have in common, when there is one: that is where the comparison is.
  const [sport, setSport] = useState<StatSport>(() => sports.find((s) => mine?.[s] != null) ?? sports[0] ?? "run");
  const them = a.ratings[sport], me = isMe ? undefined : mine?.[sport];
  const league = them?.league ?? a.league ?? "collina", next = nextLeague(league);
  const span = next && them ? Math.min(1, Math.max(0, (them.rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 1;
  const diff = them && me != null ? me - them.rating : null;
  const points = (n: number) => (n === 1 ? t.soc.pt1 : fmt(t.soc.ptN, { n }));

  const history = stats?.points[sport] ?? [], shown = history.slice(-10);
  const races = (stats?.results ?? []).filter((r) => r.sport === sport);
  // «▲ +12 nell'ultima gara»: the last race run (newest first), also when it did not move the rating («invariato»);
  // the rating history alone would give the last race that moved it.
  const last = races.find((r) => r.status === "finished" || r.status === "dnf");
  const st = summarize(races, history, them?.rating ?? null);
  const cells = useStatCells(sport, st, them?.rating ?? null, history);
  const rank = stats?.cityRank[sport];
  const nextXp = xpForNextStage(a.level), stageXp = xpInStage(a.level, a.xp);
  const day = (s: string | null) => (s ? new Date(s).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: RACE_TZ }) : "—");
  const { meters: km } = useUnits(lang);

  const round = "flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-[0_3px_8px_rgba(0,0,0,0.16)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <section className="relative h-40 overflow-hidden" style={{ background: leagueColorVar(league) }}>
        <span className="absolute -right-12 -top-24 size-64 rounded-full bg-white/25 blur-2xl" aria-hidden />
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-24 w-full" aria-hidden>
          <path d="M0 120 L0 70 L90 40 L150 62 L230 14 L300 56 L400 30 L400 120Z" fill="black" opacity="0.08" />
          <path d="M0 120 L0 96 L120 70 L200 92 L290 60 L400 84 L400 120Z" fill="black" opacity="0.1" />
        </svg>
        <div className="pt-safe relative flex items-center justify-between gap-3 px-4">
          <button type="button" onClick={() => window.history.back()} aria-label={t.common.back} className={round}><ChevronLeft className="size-6" aria-hidden /></button>
          {them && <p className="truncate rounded-full bg-white px-3.5 py-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-black shadow-[0_3px_8px_rgba(0,0,0,0.12)]">{t.leagues[league]} · {t.ev[sport]}</p>}
          {isMe ? <span className="size-11" aria-hidden /> : <button type="button" onClick={() => setMenu(true)} aria-label={t.soc.menu} className={round}><MoreHorizontal className="size-6" aria-hidden /></button>}
        </div>
      </section>

      <div className="relative -mt-7 space-y-4 rounded-t-[2rem] bg-background px-4 pb-8">
        <header className="flex flex-col items-center px-1 text-center">
          <BibTile bib={a.bib} name={a.username} league={league} />
          <h1 className="mt-3 max-w-full truncate text-[1.75rem] font-bold leading-tight tracking-tight">{a.username}</h1>
          <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[0.9375rem] text-muted-foreground">
            {a.city && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{a.city}</span>}
            {a.city && a.discipline && <span aria-hidden>·</span>}
            {a.discipline && <span>{t.disc[a.discipline]}</span>}
          </p>
          {club && (
            <Link to="/app/clubs/$clubId" params={{ clubId: club.id }} className="mt-2.5 flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3.5 text-[0.9375rem] transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <Crest name={club.name} color={club.color} clubId={club.id} className="size-6 text-[0.625rem]" />
              <span className="min-w-0 truncate"><span className="font-semibold">{club.name}</span> · {t.club.roles[club.role]}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          )}
          {stats?.followsMe && <p className="mt-2.5 rounded-full bg-muted px-3 py-1 text-xs font-medium">{t.soc.followsYou}</p>}
          <dl className="mt-5 grid w-full grid-cols-3 divide-x-[1.5px]">
            {[{ n: a.racesDone, label: t.soc.races }, { n: a.followers, label: t.soc.followers }, { n: a.followingCount, label: t.soc.following }].map(({ n, label }) => (
              <div key={label} className="flex flex-col-reverse items-center"><dt className="text-[0.8125rem] text-muted-foreground">{label}</dt><dd className="text-[1.375rem] font-bold leading-tight tabular-nums">{n}</dd></div>
            ))}
          </dl>
          {!isMe && (
            // The words say the state («Segui» / «Segui già»): no aria-pressed, a toggle must keep the same name.
            <button type="button" onClick={onToggle} disabled={busy}
              className={cn("mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full text-base font-semibold transition-colors active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                a.following ? "bg-muted text-foreground" : "bg-primary text-primary-foreground")}>
              {a.following && <Check className="size-[1.125rem]" aria-hidden />}{a.following ? t.soc.followingBtn : t.soc.follow}
            </button>
          )}
        </header>

        {(error || reported) && <Notice tone={error ? "error" : "success"}>{refused ? t.soc.notAccepting : tooMany ? t.persone31.tooManyFollows : error ? t.soc.actionError : t.soc.reported}</Notice>}
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((s) => ({ value: s, label: t.ev[s] }))} />}

        {/* The one coloured card of the page: a wash of the league colour, black text on it for every league. */}
        {them && (
          <section className="rounded-[1.75rem] p-5 text-black" style={{ background: tint(them.league, 16) }}>
            <div className="flex min-h-7 items-center justify-between gap-3">
              <h2 className="text-sm text-black/65">{sport === "run" ? t.app.runRating : t.app.bikeRating}</h2>
              {rank && a.city && <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold">{fmt(t.soc.rankIn, { n: ordinal(rank, lang), city: a.city })}</span>}
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-7xl font-light tabular-nums leading-none">{them.rating}</span>
              <span className="rounded-full px-6 py-2.5 text-xl font-medium leading-6" style={{ background: leagueColorVar(them.league), color: leagueInk(them.league) }}>{t.leagues[them.league]}</span>
            </div>
            <div className="mt-5 h-2.5 rounded-full bg-black/10" aria-hidden><div className="h-2.5 min-w-2.5 rounded-full" style={{ width: `${span * 100}%`, background: leagueColorVar(them.league) }} /></div>
            <p className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
              <span className="font-semibold">{next ? fmt(LEAGUE_FLOOR[next] - them.rating === 1 ? t.rank.toNext1 : t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - them.rating), league: t.leagues[next] }) : t.soc.topLeague}</span>
              {last && last.delta != null && <span className="text-black/65">{fmt(t.soc.lastRace, { n: last.delta === 0 ? t.mieGare.unchanged : `${arrow(last.delta)} ${signed(last.delta)}` })}</span>}
            </p>
            {/* The two ratings side by side, in one sentence: who has more, and by how much. */}
            {diff != null && (
              <p className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/80 px-4 py-3 text-sm">
                <span className="font-medium">
                  {diff > 0 ? fmt(t.soc.ahead, { p: points(diff), name: a.username }) : diff < 0 ? fmt(t.soc.behind, { p: points(-diff), name: a.username }) : t.soc.same}
                  {diff < 0 && <span className="block font-normal text-black/65">{fmt(pointsToPass(them.rating, them.rating + diff) === 1 ? t.rank.toPass1 : t.rank.toPass, { n: pointsToPass(them.rating, them.rating + diff), name: a.username })}</span>}
                </span>
                <span className="shrink-0 text-right text-black/65">{t.soc.you}<strong className="block text-base tabular-nums text-black">{me}</strong></span>
              </p>
            )}
          </section>
        )}

        {nextRace && !isMe && (
          <Link to="/app/events/$eventId" params={{ eventId: nextRace.eventId }} aria-label={fmt(t.persone31.nextRaceOpen, { race: nextRace.title })}
            className={cn(card, "flex min-h-[4.5rem] items-center gap-4 p-5 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full text-black" style={{ background: tint(league, 24) }}><CalendarDays className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className={cn(cap, "block")}>{t.persone31.nextRace}</span>
              <span className="block truncate text-lg font-semibold">{nextRace.title}</span>
              <span className="block truncate text-[0.9375rem] text-muted-foreground">{[new Date(nextRace.startsAt).toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "long", timeZone: RACE_TZ }), nextRace.city].filter(Boolean).join(" · ")}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        )}

        <h2 className={heading}>{t.soc.statsTitle}</h2>
        {stats === undefined ? <div role="status" className="h-56 animate-pulse rounded-[1.75rem] bg-muted/60"><span className="sr-only">{t.common.loading}</span></div>
          : stats === null ? (
            <div className="space-y-3">
              <Notice tone="error">{t.common.networkError}</Notice>
              {onStatsRetry && <PrimaryButton variant="outline" onClick={onStatsRetry}>{t.common.retry}</PrimaryButton>}
            </div>
          ) : st.races === 0 && history.length === 0 && races.length === 0 ? (
            <section className={cn(card, "flex items-center gap-4 p-5")}>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full text-black" style={{ background: tint(league, 24) }}><Flag className="size-5" aria-hidden /></span>
              <div className="min-w-0"><h3 className="font-semibold">{t.soc.noRacesTitle}</h3><p className="text-[0.9375rem] text-muted-foreground">{fmt(t.soc.noRaces, { name: a.username })}</p></div>
            </section>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {cells.map(([label, value, note], i) => {
                  const Icon = STAT_ICONS[i] ?? Flag;
                  return (
                    <div key={label} className="min-w-0 rounded-[1.5rem] border-[1.5px] p-4">
                      <span className="flex size-9 items-center justify-center rounded-full text-black" style={{ background: tint(league, 24) }}><Icon className="size-[1.125rem]" aria-hidden /></span>
                      <p className="mt-3 text-[1.75rem] font-medium leading-none tabular-nums">{value}</p>
                      <p className={cn(cap, "mt-2")}>{label}</p>
                      {note && <p className="mt-0.5 truncate text-[0.8125rem] text-muted-foreground">{note}</p>}
                    </div>
                  );
                })}
              </div>

              {shown.length > 0 && (
                <section className={cn(card, "p-5")}>
                  <h2 className={cap}>{t.stats.chart}</h2>
                  <p className="mt-1 text-lg font-semibold">{fmt(shown.length === 1 ? t.stats.chartDelta1 : t.stats.chartDelta, { n: signed(shown.reduce((n, p) => n + p.delta, 0)), k: shown.length })}</p>
                  <RatingChart key={sport} points={shown} />
                </section>
              )}

              {races.length > 0 && (
                <>
                  <h2 className={heading}>{t.soc.lastRaces}</h2>
                  <ul className={cn(card, "divide-y-[1.5px] overflow-hidden")}>
                    {races.slice(0, 5).map((r, i) => {
                      const place = r.status === "finished" ? r.position : null;
                      return (
                        <li key={i} className="flex min-h-[4.25rem] items-center gap-3.5 px-4 py-3">
                          {/* The place in a round badge: black for the podium. Who retired has a dash, and the word below. */}
                          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full text-[0.9375rem] font-bold tabular-nums", place != null && place <= 3 ? "bg-foreground text-background" : "bg-muted")}>{place != null ? ordinal(place, lang) : "–"}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{r.eventTitle ?? "—"}</span>
                            <span className="block truncate text-sm text-muted-foreground">{day(r.at)}{r.distanceM ? ` · ${km(r.distanceM)}` : ""}{r.status !== "finished" ? ` · ${t.races.status[r.status as "dnf"] ?? r.status}` : ""}</span>
                          </span>
                          {/* A race that left the rating as it was (mostly a start with fewer than 5 classified) says «invariato», as in «Le mie gare». */}
                          {r.delta != null && (r.delta === 0
                            ? <span className="shrink-0 text-sm text-muted-foreground">{t.mieGare.unchanged}</span>
                            : <span className="shrink-0 text-sm font-semibold tabular-nums">{arrow(r.delta)} {signed(r.delta)}</span>)}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}

        <section className={cn(card, "p-5")}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-xl font-bold">{t.app.level} {a.level}</h2>
            {stats?.memberSince && <span className="text-[0.8125rem] text-muted-foreground">{fmt(t.soc.since, { d: new Date(stats.memberSince).toLocaleDateString(loc, { month: "long", year: "numeric", timeZone: RACE_TZ }) })}</span>}
          </div>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
            <div className="h-2 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
          </div>
        </section>
      </div>

      <Sheet open={menu} onOpenChange={(o) => { setMenu(o); if (!o) { setSheetError(null); setReporting(false); } }} title={reporting ? fmt(t.persone31.reportTitle, { name: a.username }) : a.username}>
        {reporting ? (
          <ReportReasonForm name={a.username} busy={sending === "report"} error={sheetError}
            onSend={(reason, details) => act("report", () => onReport(reason, details), () => { setReported(true); setMenu(false); setReporting(false); })}
            onCancel={() => { setReporting(false); setSheetError(null); }} />
        ) : (
          <div className="space-y-3 px-6 pb-2">
            <p className="pb-3 text-muted-foreground">{t.soc.sheetBody}</p>
            {/* A report or a block that fails keeps the sheet open and says so: the athlete must know it did not happen. */}
            {sheetError && <Notice tone="error">{sheetError}</Notice>}
            <PrimaryButton className="bg-destructive text-white" disabled={!!sending} onClick={() => { setSheetError(null); setReporting(true); }}>{t.soc.report}</PrimaryButton>
            <PrimaryButton variant="outline" loading={sending === "block"} disabled={!!sending} onClick={() => act("block", onBlock, () => window.history.back())}>{fmt(t.soc.block, { name: a.username })}</PrimaryButton>
          </div>
        )}
      </Sheet>
    </main>
  );
}
