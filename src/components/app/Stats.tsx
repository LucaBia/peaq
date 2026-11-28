import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Bib } from "./Bib";
import { BackHeader, PrimaryButton, Segmented } from "./ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, LEAGUES, leagueColorVar, leagueInk, nextLeague, type League } from "@/lib/app/rating";
import { summarize, type RaceResult, type RatingPoint, type StatSport } from "@/lib/app/stats";
import { cn } from "@/lib/utils";

const card = "rounded-[1.75rem] border-[1.5px] p-5";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";

/** Rating after each race, with the league thresholds it crosses. Tap a point to see the race. */
function RatingChart({ points }: { points: RatingPoint[] }) {
  const { t, lang } = useAppLang();
  const [sel, setSel] = useState<number | null>(null);
  const vals = points.map((p) => p.rating), lo = Math.min(...vals) - 30, hi = Math.max(...vals) + 30;
  const x = (i: number) => (points.length === 1 ? 180 : 12 + (i * 336) / (points.length - 1)), y = (v: number) => 150 - ((v - lo) / (hi - lo)) * 140;
  const day = (s: string) => new Date(s).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short" });
  const p = sel != null ? points[sel] : undefined;
  return (
    <div>
      <svg viewBox="0 0 360 160" className="mt-3 w-full" role="img" aria-label={t.stats.chart}>
        {LEAGUES.filter((l) => LEAGUE_FLOOR[l] > lo && LEAGUE_FLOOR[l] < hi).map((l) => (
          <g key={l}><line x1="0" x2="360" y1={y(LEAGUE_FLOOR[l])} y2={y(LEAGUE_FLOOR[l])} stroke="#b9bdc7" strokeWidth="1.5" strokeDasharray="4 4" /><text x="358" y={y(LEAGUE_FLOOR[l]) - 4} textAnchor="end" fontSize="11" fill="#6b7080">{LEAGUE_FLOOR[l]}</text></g>
        ))}
        <polyline points={points.map((q, i) => `${x(i)},${y(q.rating)}`).join(" ")} fill="none" stroke="black" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((q, i) => <circle key={i} cx={x(i)} cy={y(q.rating)} r={sel === i ? 6 : 4} fill={sel === i ? "var(--primary)" : "black"} />)}
        {points.map((q, i) => <circle key={`t${i}`} cx={x(i)} cy={y(q.rating)} r="22" fill="transparent" onClick={() => setSel(i)} className="cursor-pointer" />)}
      </svg>
      <div className="flex justify-between text-xs text-muted-foreground"><span>{day(points[0]!.at)}</span>{points.length > 1 && <span>{day(points.at(-1)!.at)}</span>}</div>
      <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">{p ? <span className="text-foreground">{p.eventTitle ?? "—"} · {day(p.at)} · <strong>{p.rating}</strong> ({p.delta > 0 ? "+" : ""}{p.delta})</span> : <>╌ {t.stats.threshold} · {t.stats.tap}</>}</p>
    </div>
  );
}

/** "I miei numeri" (Figma B2): the bib, the rating and its history, races and results. Empty until the first race. */
export function StatsScreen({ bib, username, ratings, points, results }: {
  bib: number | null; username: string; ratings: { discipline: string; rating: number; league: string }[];
  points: Record<StatSport, RatingPoint[]>; results: RaceResult[];
}) {
  const { t } = useAppLang();
  const s = t.stats;
  const sports = (["run", "bike"] as const).filter((x) => ratings.some((r) => r.discipline === x));
  const [sport, setSport] = useState<StatSport>(sports[0] ?? "run");
  const [last5, setLast5] = useState(false);
  const r = ratings.find((x) => x.discipline === sport);
  const league = (r?.league as League | undefined) ?? "collina", next = nextLeague(league);
  const all = points[sport], shown = last5 ? all.slice(-5) : all;
  const st = summarize(results.filter((x) => x.sport === sport), all, r?.rating ?? null);
  const gain = shown.reduce((sum, p) => sum + p.delta, 0);
  const span = next ? (r ? Math.min(1, Math.max(0, (r.rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 0) : 1;
  const cells: [string, string, string][] = [
    [s.races, String(st.races), sport === "run" ? s.racesRun : s.racesBike],
    [s.podiums, st.races ? fmt(s.ofN, { a: st.podiums, n: st.races }) : s.none, ""],
    [s.km, st.races ? String(st.km).replace(".", ",") : s.none, st.races ? fmt(s.kmAvg, { n: String(Math.round((st.km / st.races) * 10) / 10).replace(".", ",") }) : ""],
    [s.avgPlace, st.avgPlace ? `${st.avgPlace}°` : s.none, st.races ? fmt(s.outOf, { n: st.races }) : ""],
    [s.maxRating, st.maxRating != null ? String(st.maxRating) : s.none, st.maxRating != null && st.maxRating === r?.rating ? s.today : ""],
    [s.best, st.best ? `+${st.best.delta}` : s.none, st.best?.eventTitle ?? ""],
  ];
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={s.title} to="/app" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((x) => ({ value: x, label: t.ev[x] }))} />}
        {bib != null && <div className="px-6 pt-1"><Bib number={bib} username={username} discipline={sport} league={league} /><p className="mt-3 text-center text-[0.8125rem] text-muted-foreground">{s.bibNote}</p></div>}

        {r && (
          <section className={card}>
            <p className="text-sm text-muted-foreground">{sport === "run" ? t.app.runRating : t.app.bikeRating}</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-7xl font-light tabular-nums leading-none">{r.rating}</span>
              <span className="rounded-full px-6 py-2.5 font-semibold" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{t.leagues[league]}</span>
            </div>
            <p className="mt-4 text-sm font-semibold">{next ? fmt(t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - r.rating), league: t.leagues[next] }) : t.rank.topLeague}</p>
            <div className="mt-2 h-2.5 rounded-full bg-[#e0e0e0]" aria-hidden><div className="h-2.5 min-w-2.5 rounded-full" style={{ width: `${span * 100}%`, background: `var(--league-${league})` }} /></div>
          </section>
        )}

        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={cap}>{s.chart}</h2>{all.length > 0 && <p className="mt-1 text-lg font-semibold">{fmt(s.chartDelta, { n: `${gain > 0 ? "+" : ""}${gain}`, k: shown.length })}</p>}</div>
            {all.length > 5 && (
              <div role="group" aria-label={s.chart} className="flex gap-1.5">
                {([[true, s.last5], [false, s.all]] as const).map(([v, l]) => <button key={l} type="button" onClick={() => setLast5(v)} aria-pressed={last5 === v} className={cn("min-h-11 rounded-full border-[1.5px] px-4 text-sm font-medium", last5 === v ? "border-foreground bg-foreground text-background" : "border-border")}>{l}</button>)}
              </div>
            )}
          </div>
          {shown.length > 0 ? <RatingChart key={`${sport}${last5}`} points={shown} /> : <p className="mt-3 text-[0.9375rem] text-muted-foreground">{s.chartEmpty}</p>}
        </section>

        <h2 className="px-1 pt-3 text-2xl font-bold tracking-tight">{s.racesTitle}</h2>
        <section className={cn(card, "grid grid-cols-2 gap-x-4 gap-y-5")}>
          {cells.map(([label, value, note]) => <div key={label}><p className={cap}>{label}</p><p className="mt-1 text-[1.625rem] leading-tight tabular-nums">{value}</p>{note && <p className="truncate text-[0.8125rem] text-muted-foreground">{note}</p>}</div>)}
          {st.races === 0 && <p className="col-span-2 border-t pt-4 text-[0.9375rem] text-muted-foreground">{s.empty}</p>}
        </section>
        {st.races === 0 && <Link to="/app/events" className="block"><PrimaryButton tabIndex={-1}>{t.inbox.find}</PrimaryButton></Link>}

        <nav className="space-y-1 px-1 pt-2">
          <Link to="/app/leagues" className="flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline">{s.leagues}<ChevronRight className="size-4" aria-hidden /></Link>
          <Link to="/app/rating" className="flex min-h-11 items-center gap-1 font-medium underline-offset-4 hover:underline">{s.how}<ChevronRight className="size-4" aria-hidden /></Link>
        </nav>
      </div>
    </main>
  );
}

/** Notifications opened from the bell (Figma B5). Nothing is sent yet, so today it is the empty state. */
export function InboxScreen() {
  const { t } = useAppLang();
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.inbox.title} to="/app" />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-10 text-center">
        <div className="mb-4 flex gap-1" aria-hidden>{LEAGUES.map((l) => <span key={l} className="h-1.5 w-7 rounded-full" style={{ background: `var(--league-${l})` }} />)}</div>
        <h2 className="text-2xl font-bold">{t.inbox.emptyTitle}</h2>
        <p className="text-[0.9375rem] text-muted-foreground">{t.inbox.emptySub}</p>
      </div>
      <div className="pb-safe space-y-2 px-4">
        <Link to="/app/events" className="block"><PrimaryButton tabIndex={-1}>{t.inbox.find}</PrimaryButton></Link>
        <Link to="/app/notifications" className="flex min-h-11 items-center justify-center text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline">{t.inbox.settings}</Link>
      </div>
    </main>
  );
}
