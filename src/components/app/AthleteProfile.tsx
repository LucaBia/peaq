import { useState } from "react";
import { useMutationState } from "@tanstack/react-query";
import { Check, ChevronLeft, MapPin, MoreHorizontal } from "lucide-react";
import { RatingChart, useStatCells } from "./Stats";
import { Notice, PrimaryButton, Segmented, Sheet } from "./ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, leagueColorVar, leagueInk, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import type { AthletePublic } from "@/lib/app/social";
import { summarize, type AthleteStats, type StatSport } from "@/lib/app/stats";
import { cn } from "@/lib/utils";

const card = "rounded-[1.75rem] border-[1.5px]";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const heading = "px-1 pt-3 text-xl font-bold tracking-tight";
/** A change of rating as it is read aloud: +27, −6 (a real minus), 0. */
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;
const arrow = (n: number) => (n > 0 ? "▲" : n < 0 ? "▼" : "•");

/** The bib number on a small tile, with the wave of the bib in the league colour: the athlete's "photo". */
function BibTile({ bib, name, league }: { bib: number | null; name: string; league: League }) {
  const { t } = useAppLang();
  return (
    <span role="img" aria-label={bib != null ? fmt(t.soc.bibOf, { n: bib }) : name}
      className="relative -mt-11 flex size-[5.5rem] shrink-0 items-center justify-center overflow-hidden rounded-[1.5rem] bg-white text-black shadow-[0_14px_30px_-14px_rgb(0_0_0/0.45)] ring-4 ring-background">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <path d="M0 74 C 14 68, 26 80, 42 74 S 68 66, 82 72 S 96 76, 100 70 L100 100 L0 100Z" fill={leagueColorVar(league)} />
      </svg>
      <span className="font-display relative -mt-3 leading-none tabular-nums" style={{ fontSize: bib != null && bib >= 1000 ? "1.625rem" : "2.125rem" }}>{bib ?? name.slice(0, 2).toUpperCase()}</span>
    </span>
  );
}

/**
 * Another athlete's profile (Figma B9, rearranged on purpose so it doesn't look like one's own Profile). It reads like a
 * public page: a slim cover in the league colour, the bib number on a tile, name and Follow; then what the others may
 * know: rating, the numbers of the races, how the rating went, the latest races, the Stage.
 * `mine` = the ratings of who is looking. `stats` has its own request: undefined while it loads, null when it failed.
 */
export function AthleteScreen({ athlete: a, isMe, busy, error, mine, stats, onStatsRetry, onToggle, onReport, onBlock }: {
  athlete: AthletePublic; isMe: boolean; busy?: boolean; error?: boolean; mine?: Partial<Record<StatSport, number>> | undefined;
  stats: AthleteStats | null | undefined; onStatsRetry?: () => void;
  onToggle: () => void; onReport: () => Promise<void>; onBlock: () => Promise<void>;
}) {
  const { t, lang } = useAppLang();
  const loc = lang === "it" ? "it-IT" : "en-GB";
  const [menu, setMenu] = useState(false);
  const [reported, setReported] = useState(false);
  // The page only says that following failed (`error`); why is in the failed request itself, the last one that went
  // wrong. Who switched off new followers gets a clear answer: "try again" would never work.
  const failure = useMutationState({ filters: { status: "error" }, select: (m) => m.state.error }).at(-1);
  const refused = !!error && String((failure as { message?: unknown } | null | undefined)?.message ?? "").includes("not_accepting");

  const sports = (["run", "bike"] as const).filter((s) => a.ratings[s]);
  // Open on a sport the two have in common, when there is one: that is where the comparison is.
  const [sport, setSport] = useState<StatSport>(() => sports.find((s) => mine?.[s] != null) ?? sports[0] ?? "run");
  const them = a.ratings[sport], me = isMe ? undefined : mine?.[sport];
  const league = them?.league ?? a.league ?? "collina", next = nextLeague(league);
  const span = next && them ? Math.min(1, Math.max(0, (them.rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 1;
  const diff = them && me != null ? me - them.rating : null;
  const points = (n: number) => (n === 1 ? t.soc.pt1 : fmt(t.soc.ptN, { n }));

  const history = stats?.points[sport] ?? [], shown = history.slice(-10), last = history.at(-1);
  const races = (stats?.results ?? []).filter((r) => r.sport === sport);
  const st = summarize(races, history, them?.rating ?? null);
  const cells = useStatCells(sport, st, them?.rating ?? null);
  const rank = stats?.cityRank[sport];
  const nextXp = xpForNextStage(a.level), stageXp = xpInStage(a.level, a.xp);
  const day = (s: string | null) => (s ? new Date(s).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" }) : "—");
  const km = (m: number) => `${(m / 1000).toLocaleString(loc, { maximumFractionDigits: 1, useGrouping: false })} km`;

  const round = "flex size-11 items-center justify-center rounded-full bg-white text-black shadow-[0_3px_8px_rgba(0,0,0,0.16)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <section className="relative h-40 overflow-hidden" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full" aria-hidden>
          <path d="M0 120 L0 70 L90 40 L150 62 L230 14 L300 56 L400 30 L400 120Z" fill="black" opacity="0.08" />
          <path d="M0 120 L0 96 L120 70 L200 92 L290 60 L400 84 L400 120Z" fill="black" opacity="0.1" />
        </svg>
        <div className="pt-safe relative flex items-center justify-between px-4">
          <button type="button" onClick={() => window.history.back()} aria-label={t.common.back} className={round}><ChevronLeft className="size-6" aria-hidden /></button>
          {!isMe && <button type="button" onClick={() => setMenu(true)} aria-label={t.soc.menu} className={round}><MoreHorizontal className="size-6" aria-hidden /></button>}
        </div>
      </section>

      <div className="relative -mt-6 space-y-4 rounded-t-[1.75rem] bg-background px-4 pb-8">
        <div className="px-1">
          <div className="flex items-end justify-between gap-3">
            <BibTile bib={a.bib} name={a.username} league={league} />
            {!isMe && (
              <button type="button" onClick={onToggle} disabled={busy} aria-pressed={a.following}
                className={cn("flex min-h-11 items-center gap-1.5 rounded-full px-6 text-[0.9375rem] font-semibold transition-colors active:scale-[0.97] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  a.following ? "border-[1.5px] bg-background" : "bg-primary text-primary-foreground")}>
                {a.following && <Check className="size-4" aria-hidden />}{a.following ? t.soc.followingBtn : t.soc.follow}
              </button>
            )}
          </div>
          <h1 className="mt-3 truncate text-[1.75rem] font-bold leading-tight tracking-tight">{a.username}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] text-muted-foreground">
            {a.city && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{a.city}</span>}
            {a.city && a.discipline && <span aria-hidden>·</span>}
            {a.discipline && <span>{t.disc[a.discipline]}</span>}
            {stats?.followsMe && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">{t.soc.followsYou}</span>}
          </p>
          <dl className="mt-4 flex gap-6">
            {[{ n: a.racesDone, label: t.soc.races }, { n: a.followers, label: t.soc.followers }, { n: a.followingCount, label: t.soc.following }].map(({ n, label }) => (
              <div key={label} className="flex flex-row-reverse items-baseline gap-1.5"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-lg font-bold tabular-nums">{n}</dd></div>
            ))}
          </dl>
        </div>

        {(error || reported) && <Notice tone={error ? "error" : "success"}>{refused ? t.soc.notAccepting : error ? t.soc.actionError : t.soc.reported}</Notice>}
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((s) => ({ value: s, label: t.ev[s] }))} />}

        {them && (
          <section className={cn(card, "p-5")}>
            <h2 className="text-sm text-muted-foreground">{sport === "run" ? t.app.runRating : t.app.bikeRating}</h2>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-7xl font-light tabular-nums leading-none">{them.rating}</span>
              <span className="rounded-full px-6 py-2.5 font-semibold" style={{ background: leagueColorVar(them.league), color: leagueInk(them.league) }}>{t.leagues[them.league]}</span>
            </div>
            <p className="mt-4 text-sm font-semibold">{next ? fmt(t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - them.rating), league: t.leagues[next] }) : t.soc.topLeague}</p>
            <div className="mt-2 h-2.5 rounded-full bg-[#e0e0e0]" aria-hidden><div className="h-2.5 min-w-2.5 rounded-full" style={{ width: `${span * 100}%`, background: leagueColorVar(them.league) }} /></div>
            {(last || (rank && a.city)) && (
              <p className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t-[1.5px] pt-4 text-sm">
                {last && <span className="font-semibold">{arrow(last.delta)} {fmt(t.stats.chartDelta1, { n: signed(last.delta) })}</span>}
                {rank && a.city && <span className="text-muted-foreground">{fmt(t.soc.rankIn, { n: rank, city: a.city })}</span>}
              </p>
            )}
            {/* The two ratings side by side, in one sentence: who has more, and by how much. */}
            {diff != null && (
              <p className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3 text-sm">
                <span className="font-medium">
                  {diff > 0 ? fmt(t.soc.ahead, { p: points(diff), name: a.username }) : diff < 0 ? fmt(t.soc.behind, { p: points(-diff), name: a.username }) : t.soc.same}
                  {diff < 0 && <span className="block font-normal text-muted-foreground">{fmt(t.rank.toPass, { n: -diff + 1, name: a.username })}</span>}
                </span>
                <span className="shrink-0 text-right text-muted-foreground">{t.soc.you}<strong className="block text-base tabular-nums text-foreground">{me}</strong></span>
              </p>
            )}
          </section>
        )}

        <h2 className={heading}>{t.soc.statsTitle}</h2>
        {stats === undefined ? <div className={cn(card, "h-56 animate-pulse bg-muted/60")} aria-busy="true" aria-label={t.common.loading} />
          : stats === null ? (
            <div className="space-y-3">
              <Notice tone="error">{t.common.networkError}</Notice>
              {onStatsRetry && <PrimaryButton variant="outline" onClick={onStatsRetry}>{t.common.retry}</PrimaryButton>}
            </div>
          ) : (
            <>
              <section className={cn(card, "grid grid-cols-2 overflow-hidden")}>
                {cells.map(([label, value, note], i) => (
                  <div key={label} className={cn("min-w-0 px-5 py-4", i % 2 === 0 && "border-r-[1.5px]", i > 1 && "border-t-[1.5px]")}>
                    <p className={cap}>{label}</p>
                    <p className="mt-1 text-[1.625rem] leading-tight tabular-nums">{value}</p>
                    {note && <p className="truncate text-[0.8125rem] text-muted-foreground">{note}</p>}
                  </div>
                ))}
                {st.races === 0 && <p className="col-span-2 border-t-[1.5px] px-5 py-4 text-[0.9375rem] text-muted-foreground">{fmt(t.soc.noRaces, { name: a.username })}</p>}
              </section>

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
                    {races.slice(0, 5).map((r, i) => (
                      <li key={i} className="flex min-h-16 items-center justify-between gap-3 px-5 py-3">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.eventTitle ?? "—"}</span>
                          <span className="block text-sm text-muted-foreground">{day(r.at)}{r.distanceM ? ` · ${km(r.distanceM)}` : ""}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-lg font-semibold leading-tight tabular-nums">{r.status === "finished" && r.position ? `${r.position}°` : t.races.status[r.status as "dnf"] ?? r.status}</span>
                          {r.delta != null && <span className="block text-sm tabular-nums text-muted-foreground">{arrow(r.delta)} {signed(r.delta)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}

        <section className={cn(card, "p-5")}>
          <h2 className="text-2xl font-bold">{t.app.level} {a.level}</h2>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
            <div className="h-2 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
          </div>
        </section>
        {stats?.memberSince && <p className="text-center text-[0.8125rem] text-muted-foreground">{fmt(t.soc.since, { d: new Date(stats.memberSince).toLocaleDateString(loc, { month: "long", year: "numeric" }) })}</p>}
      </div>

      <Sheet open={menu} onOpenChange={setMenu} title={a.username}>
        <div className="space-y-3 px-6 pb-2">
          <p className="pb-3 text-muted-foreground">{t.soc.sheetBody}</p>
          <PrimaryButton className="bg-destructive text-white" onClick={() => onReport().then(() => { setReported(true); setMenu(false); }, () => setMenu(false))}>{t.soc.report}</PrimaryButton>
          <PrimaryButton variant="outline" onClick={() => onBlock().then(() => window.history.back(), () => setMenu(false))}>{fmt(t.soc.block, { name: a.username })}</PrimaryButton>
        </div>
      </Sheet>
    </main>
  );
}
