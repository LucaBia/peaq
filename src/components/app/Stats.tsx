import { useState } from "react";
import { dateParts, RACE_TZ } from "@/lib/app/events";
import { Link } from "@tanstack/react-router";
import { CalendarX, ChevronRight, Flag, IdCard, Megaphone, Ticket, Trophy } from "lucide-react";
import { Bib } from "./Bib";
import { BackHeader, PrimaryButton, Segmented } from "./ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { LEAGUE_FLOOR, LEAGUE_TEXT, LEAGUES, leagueColorVar, leagueInk, nextLeague, type League } from "@/lib/app/rating";
import type { AppNotification } from "@/lib/app/account";
import type { AppEvent } from "@/lib/app/events";
import { mineLabel } from "@/lib/app/registration";
import { summarize, type RaceResult, type RatingPoint, type SportStats, type StatSport } from "@/lib/app/stats";
import { useUnits } from "@/lib/app/units";
import { cn } from "@/lib/utils";

const card = "rounded-[1.75rem] border-[1.5px] p-5";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";

const clock = (ms: number) => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };
/** Best finishing time for each race distance. */
function bestTimes(results: RaceResult[]) {
  const best = new Map<number, { km: number; ms: number; title: string; at: string | null }>();
  for (const r of results) if (r.status === "finished" && r.timeMs && r.distanceM) { const km = r.distanceM / 1000, b = best.get(km); if (!b || r.timeMs < b.ms) best.set(km, { km, ms: r.timeMs, title: r.eventTitle ?? "", at: r.at }); }
  return [...best.values()].sort((a, b) => a.km - b.km);
}
/** "7 giu", "7 Jun": the day of a race in the short form of the chart and of the notes (Figma B2). */
const shortDay = (s: string, lang: string) => new Date(s).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", timeZone: RACE_TZ });

/**
 * "Le mie gare" (Figma B3): what is coming up and what has been raced. `mine` is the status of my registration to each
 * upcoming race, as a tag under its name with the colours of the Events list: green when the spot is mine (Iscritto,
 * or Confermato for a race that is only confirmed), blue while something is still open (to pay, waiting list, offered).
 * Upcoming races have the day on a tile; races done have the place in a round badge (black for the podium) and, being
 * my own results, distance and time.
 */
export function RacesScreen({ upcoming, results, mine = {} }: { upcoming: AppEvent[]; results: RaceResult[]; mine?: Record<string, string> | undefined }) {
  const { t, lang } = useAppLang();
  const { meters } = useUnits(lang);
  const [tab, setTab] = useState<"next" | "done">("next");
  const day = (s: string | null) => (s ? new Date(s).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: RACE_TZ }) : t.ev.dateTbd);
  const row = "flex min-h-16 items-center gap-3.5 px-4 py-3";
  const title = "block truncate text-[1.0625rem] font-medium", meta = "block text-[0.8125rem] text-muted-foreground";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.races.title} to="/app" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        <Segmented label={t.races.title} value={tab} onChange={setTab} options={[{ value: "next", label: t.races.next }, { value: "done", label: t.races.done }]} />
        {tab === "next" ? (upcoming.length === 0 ? <p className="px-1 text-muted-foreground">{t.app.noMyRaces} <Link to="/app/events" className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4">{t.app.seeEvents}</Link></p> : (
          <ul className="divide-y overflow-hidden rounded-3xl border">
            {upcoming.map((e) => {
              const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
              const status = mine[e.id], open = mineLabel(status);
              const tag = open ? t.races.mine[open] : status === "confirmed" || status === "checked_in" ? (e.signup === "register" ? t.reg.registeredTag : t.ev.tagConfirmed) : null;
              const line = d ? [d.weekday.slice(0, 3), d.time, e.location, e.distanceM ? meters(e.distanceM) : null] : [t.ev.dateTbd, e.location];
              return (
                <li key={e.id}>
                  <Link to="/app/events/$eventId" params={{ eventId: e.id }} className={cn(row, "min-h-24 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}>
                    <span className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-muted leading-none">
                      {d ? <><span className="text-2xl font-bold tabular-nums">{d.day}</span><span className="mt-1 text-[0.6875rem] font-bold uppercase text-muted-foreground">{d.month}</span></> : <span className="text-2xl font-bold" aria-hidden>?</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={title}>{e.title}</span>
                      <span className={meta}>{line.filter(Boolean).join(" · ")}</span>
                      {tag && <span className={cn("mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em]", open ? "bg-primary text-primary-foreground" : "bg-success text-white")}>{tag}</span>}
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )) : results.length === 0 ? <p className="px-1 text-muted-foreground">{t.races.noneDone}</p> : (
          <ul className="divide-y overflow-hidden rounded-3xl border">
            {results.map((r, i) => {
              const place = r.status === "finished" ? r.position : null;
              const line = [day(r.at), t.ev[r.sport], r.distanceM ? meters(r.distanceM) : null, r.status === "finished" && r.timeMs ? clock(r.timeMs) : null, r.status !== "finished" ? t.races.status[r.status as "dnf"] ?? r.status : null];
              return (
                <li key={i} className={row}>
                  {/* Who retired or didn't start has a dash here and the word in the line below. */}
                  <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full text-[0.9375rem] font-bold tabular-nums", place != null && place <= 3 ? "bg-foreground text-background" : "bg-muted")}>{place != null ? `${place}°` : "–"}</span>
                  <span className="min-w-0 flex-1"><span className={title}>{r.eventTitle ?? "—"}</span><span className={meta}>{line.filter(Boolean).join(" · ")}</span></span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

/** Rating after each race, with the league thresholds it crosses. Tap a point to see the race. */
export function RatingChart({ points }: { points: RatingPoint[] }) {
  const { t, lang } = useAppLang();
  const [sel, setSel] = useState<number | null>(null);
  const vals = points.map((p) => p.rating), lo = Math.min(...vals) - 30, hi = Math.max(...vals) + 30;
  // The line starts after the league names on the left (Figma B2), so the first point never covers them.
  const x = (i: number) => (points.length === 1 ? 200 : 52 + (i * 296) / (points.length - 1)), y = (v: number) => 150 - ((v - lo) / (hi - lo)) * 140;
  const day = (s: string) => shortDay(s, lang);
  const p = sel != null ? points[sel] : undefined;
  return (
    <div>
      {/* A group, not an image: each point is a button that the keyboard reaches and a screen reader reads (race, date, rating). */}
      <svg viewBox="0 0 360 160" className="mt-3 w-full" role="group" aria-label={t.stats.chart}>
        {/* Each threshold with the league that starts there, in its colour readable on white (Figma B2: «Cresta» above 500). */}
        {LEAGUES.filter((l) => LEAGUE_FLOOR[l] > lo && LEAGUE_FLOOR[l] < hi).map((l) => (
          <g key={l} aria-hidden><line x1="0" x2="360" y1={y(LEAGUE_FLOOR[l])} y2={y(LEAGUE_FLOOR[l])} stroke="#b9bdc7" strokeWidth="1.5" strokeDasharray="4 4" /><text x="2" y={y(LEAGUE_FLOOR[l]) - 4} fontSize="11" fill={LEAGUE_TEXT[l]}>{t.leagues[l]}</text><text x="358" y={y(LEAGUE_FLOOR[l]) - 4} textAnchor="end" fontSize="11" fill="#6b7080">{LEAGUE_FLOOR[l]}</text></g>
        ))}
        <polyline points={points.map((q, i) => `${x(i)},${y(q.rating)}`).join(" ")} fill="none" stroke="black" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden />
        {points.map((q, i) => <circle key={i} cx={x(i)} cy={y(q.rating)} r={sel === i ? 6 : 4} fill={sel === i ? "var(--primary)" : "black"} aria-hidden />)}
        {/* r 25 = 50 of 360: about 44px on a phone card. Focus selects the point, so Tab shows the same line as a tap. */}
        {points.map((q, i) => (
          <circle key={`t${i}`} cx={x(i)} cy={y(q.rating)} r="25" fill="transparent" role="button" tabIndex={0} aria-pressed={sel === i}
            aria-label={fmt(t.stats.point, { race: q.eventTitle ?? "—", date: day(q.at), rating: q.rating, delta: `${q.delta > 0 ? "+" : ""}${q.delta}` })}
            onClick={() => setSel(i)} onFocus={() => setSel(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(i); } }}
            className="cursor-pointer outline-none focus-visible:stroke-primary focus-visible:[stroke-width:2]" />
        ))}
      </svg>
      <div className="flex justify-between text-xs text-muted-foreground"><span>{day(points[0]!.at)}</span>{points.length > 1 && <span>{day(points.at(-1)!.at)}</span>}</div>
      <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">{p ? <span className="text-foreground">{p.eventTitle ?? "—"} · {day(p.at)} · <strong>{p.rating}</strong> ({p.delta > 0 ? "+" : ""}{p.delta})</span> : <>╌ {t.stats.threshold} · {t.stats.tap}</>}</p>
    </div>
  );
}

/**
 * The six numbers of "Gare e risultati" as label, value and note: the same on one's own page and on another athlete's.
 * `points` (the rating history of the sport) gives the day and the race of the highest rating, as in Figma B2.
 */
export function useStatCells(sport: StatSport, st: SportStats, rating: number | null, points: RatingPoint[] = []): [string, string, string][] {
  const { t, lang } = useAppLang();
  const s = t.stats;
  // Km or miles as chosen in Settings › Units; decimals as the app's language writes them (3,5 km, 3.5 km).
  const u = useUnits(lang);
  // The latest race after which the rating was the highest; none when the highest is the one before the first race.
  const peak = st.maxRating != null ? points.filter((p) => p.rating === st.maxRating).at(-1) : undefined;
  const raceOn = (title: string | null, at: string, dayFirst = false) => (dayFirst ? [shortDay(at, lang), title] : [title, shortDay(at, lang)]).filter(Boolean).join(" · ");
  return [
    [s.races, String(st.races), sport === "run" ? s.racesRun : s.racesBike],
    [s.podiums, st.races ? fmt(s.ofN, { a: st.podiums, n: st.races }) : s.none, ""],
    [u.units.distance === "mi" ? t.profilo.units.racedMi : s.km, st.races ? u.distanceNumber(st.km) : s.none, st.races ? fmt(t.profilo.units.avg, { n: u.distance(st.km / st.races) }) : ""],
    [s.avgPlace, st.avgPlace ? `${st.avgPlace}°` : s.none, st.races === 1 ? s.outOf1 : st.races ? fmt(s.outOf, { n: st.races }) : ""],
    [s.maxRating, st.maxRating != null ? String(st.maxRating) : s.none, st.maxRating != null && st.maxRating === rating ? s.today : peak ? raceOn(peak.eventTitle, peak.at, true) : ""],
    [s.best, st.best ? `+${st.best.delta}` : s.none, st.best ? raceOn(st.best.eventTitle, st.best.at) : ""],
  ];
}

/** "I miei numeri" (Figma B2): the bib, the rating and its history, races and results. Empty until the first race. */
export function StatsScreen({ bib, username, ratings, points, results }: {
  bib: number | null; username: string; ratings: { discipline: string; rating: number; league: string }[];
  points: Record<StatSport, RatingPoint[]>; results: RaceResult[];
}) {
  const { t, lang } = useAppLang();
  const s = t.stats;
  const u = useUnits(lang);
  const sports = (["run", "bike"] as const).filter((x) => ratings.some((r) => r.discipline === x));
  const [sport, setSport] = useState<StatSport>(sports[0] ?? "run");
  const [last5, setLast5] = useState(false);
  const r = ratings.find((x) => x.discipline === sport);
  const league = (r?.league as League | undefined) ?? "collina", next = nextLeague(league);
  const all = points[sport], shown = last5 ? all.slice(-5) : all;
  const st = summarize(results.filter((x) => x.sport === sport), all, r?.rating ?? null);
  const gain = shown.reduce((sum, p) => sum + p.delta, 0);
  const records = bestTimes(results.filter((x) => x.sport === sport));
  const span = next ? (r ? Math.min(1, Math.max(0, (r.rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 0) : 1;
  const cells = useStatCells(sport, st, r?.rating ?? null, all);
  const link = "flex min-h-11 items-center gap-1 font-medium underline-offset-4 hover:underline";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={s.title} to="/app" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={setSport} options={sports.map((x) => ({ value: x, label: t.ev[x] }))} />}
        {bib != null && <div className="px-6 pt-1"><Bib number={bib} username={username} discipline={sport} league={league} /><p className="mt-3 text-center text-[0.8125rem] text-muted-foreground">{s.bibNote}</p></div>}

        {r && (
          <section className={card}>
            <p className="text-muted-foreground">{sport === "run" ? t.app.runRating : t.app.bikeRating}</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-7xl font-light tabular-nums leading-none">{r.rating}</span>
              <span className="rounded-full px-6 py-2.5 text-xl font-medium leading-6" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{t.leagues[league]}</span>
            </div>
            <p className="mt-4">{next ? fmt(LEAGUE_FLOOR[next] - r.rating === 1 ? t.rank.toNext1 : t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - r.rating), league: t.leagues[next] }) : t.rank.topLeague}</p>
            <div className="mt-2 h-2.5 rounded-full bg-[#e0e0e0]" aria-hidden><div className="h-2.5 min-w-2.5 rounded-full" style={{ width: `${span * 100}%`, background: `var(--league-${league})` }} /></div>
          </section>
        )}

        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-[0.9375rem] text-muted-foreground">{s.chart}</h2>{all.length > 0 && <p className="mt-1 font-medium">{fmt(shown.length === 1 ? s.chartDelta1 : s.chartDelta, { n: `${gain > 0 ? "+" : ""}${gain}`, k: shown.length })}</p>}</div>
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
          {cells.map(([label, value, note]) => <div key={label}><p className={cap}>{label}</p><p className="mt-1 text-[1.625rem] font-medium leading-tight tabular-nums">{value}</p>{note && <p className="truncate text-[0.8125rem] text-muted-foreground">{note}</p>}</div>)}
          {st.races === 0 && <p className="col-span-2 border-t pt-4 text-[0.9375rem] text-muted-foreground">{s.empty}</p>}
        </section>
        {st.races === 0 && <Link to="/app/events" className="block"><PrimaryButton tabIndex={-1}>{t.inbox.find}</PrimaryButton></Link>}
        {/* Right under the numbers, as in Figma B2. */}
        <Link to="/app/races" className={cn(link, "px-1 text-[0.9375rem] text-primary")}>{t.races.all}<ChevronRight className="size-4" aria-hidden /></Link>
        {records.length > 0 && (
          <section>
            <h2 className="px-1 text-[1.375rem] font-bold tracking-tight">{s.records}</h2>
            <ul className={cn(card, "mt-3 divide-y py-2")}>{records.map((x) => <li key={x.km} className="flex items-baseline justify-between gap-3 py-2.5"><span className="font-medium">{u.distance(x.km, u.units.distance === "km" ? 3 : 2)}</span><span className="min-w-0 flex-1 truncate text-[0.9375rem]">{[x.title, x.at && shortDay(x.at, lang)].filter(Boolean).join(" · ")}</span><span className="tabular-nums">{clock(x.ms)}</span></li>)}</ul>
          </section>
        )}

        <nav className="space-y-1 px-1 pt-2">
          <Link to="/app/leagues" className={cn(link, "text-[0.9375rem] text-primary")}>{s.leagues}<ChevronRight className="size-4" aria-hidden /></Link>
          <Link to="/app/rating" className={link}>{s.how}<ChevronRight className="size-4" aria-hidden /></Link>
        </nav>
      </div>
    </main>
  );
}

/**
 * Notifications opened from the bell (Figma B5): who started following, the races whose results were published,
 * a spot offered from the waiting list of a race (12 hours to take it: docs/sql/19), the new Stages reached (docs/sql/23)
 * the messages PEAQ writes to the athletes of a race (docs/sql/25) and the PEAQ membership request handled, ready or
 * not accepted (docs/sql/31: both open the PEAQ membership page, where the reason of a refusal is written).
 * A kind this version doesn't know is skipped, so a new one in the database never shows as something else.
 */
export function InboxScreen({ items = [] }: { items?: AppNotification[] }) {
  const { t, lang } = useAppLang();
  const loc = lang === "it" ? "it-IT" : "en-GB";
  // «Oggi» and «Precedenti» as in Figma B5, by the Italian calendar day; today's ones say the time, the others the day.
  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: RACE_TZ });
  const today = dayKey(new Date()), isToday = (s: string) => dayKey(new Date(s)) === today;
  const when = (s: string) => (isToday(s) ? new Date(s).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", timeZone: RACE_TZ }) : new Date(s).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: RACE_TZ }));
  const known = items.filter((n) => n.kind === "new_follower" || n.kind === "race_result" || n.kind === "waitlist_offer" || n.kind === "new_stage" || n.kind === "membership_done" || n.kind === "membership_rejected" || (n.kind === "event_message" && !!n.body)
    // Races missed without cancelling (docs/sql/30): the warning after the first, the pause from the second.
    || n.kind === "absence_warning" || n.kind === "absence_pause");
  const groups = ([[t.inbox.today, known.filter((n) => isToday(n.created_at))], [t.inbox.earlier, known.filter((n) => !isToday(n.created_at))]] as const).filter(([, list]) => list.length > 0);
  const row = "flex min-h-16 items-center gap-3 px-5 py-2.5", tap = "hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  const item = (n: AppNotification) => {
    const result = n.kind === "race_result", offer = n.kind === "waitlist_offer", stage = n.kind === "new_stage", message = n.kind === "event_message";
    const card = n.kind === "membership_done" ? "done" : n.kind === "membership_rejected" ? "rejected" : null;
    const absence = n.kind === "absence_warning" || n.kind === "absence_pause";
    const inner = <>
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold", result || offer || stage || message || card || absence ? "bg-muted" : "bg-primary text-white")} aria-hidden>{card ? <IdCard className="size-5" /> : absence ? <CalendarX className="size-5" /> : message ? <Megaphone className="size-5" /> : result ? <Flag className="size-5" /> : offer ? <Ticket className="size-5" /> : stage ? <Trophy className="size-5" /> : (n.actor_username ?? "?").slice(0, 2).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <span className="block">{card ? (card === "done" ? t.persone31.membershipDone : t.persone31.membershipRejected) : absence ? (n.kind === "absence_pause" ? t.gare30.inbox.pause : n.event_title ? fmt(t.gare30.inbox.warning, { race: n.event_title }) : t.gare30.inbox.warningAny) : message ? <><span className="block font-medium">{n.event_title ? fmt(t.inbox.message, { race: n.event_title }) : t.inbox.messageAny}</span><span className="block whitespace-pre-line text-[0.9375rem]">{n.body}</span></> : stage ? t.inbox.stage : offer ? (n.event_title ? fmt(t.inbox.offer, { race: n.event_title }) : t.inbox.offerAny) : result ? (n.event_title ? fmt(t.inbox.result, { race: n.event_title }) : t.inbox.resultAny) : fmt(t.inbox.follower, { name: n.actor_username ?? "—" })}</span>
        <span className="block text-[0.8125rem] text-muted-foreground">{when(n.created_at)}</span>
      </span>
      {/* The dot is only a colour: screen readers get the word, read as part of the row. */}
      {n.unread && <span className="size-2.5 shrink-0 rounded-full bg-primary"><span className="sr-only">{t.inbox.unread}</span></span>}
    </>;
    return (
      <li key={n.id}>
        {/* A result opens its own page, an offered spot the race page; without the race (deleted) fall back to the list of my races. */}
        {card ? <Link to="/app/documents" search={{ doc: "peaq" }} className={cn(row, tap)}>{inner}</Link>
          : absence ? <Link to="/app/absences" className={cn(row, tap)}>{inner}</Link>
          : message ? (n.event_id ? <Link to="/app/events/$eventId" params={{ eventId: n.event_id }} className={cn(row, tap)}>{inner}</Link> : <div className={row}>{inner}</div>)
          : stage ? <Link to="/app/stage" className={cn(row, tap)}>{inner}</Link>
          : result ? (n.event_id ? <Link to="/app/events/$eventId/result" params={{ eventId: n.event_id }} className={cn(row, tap)}>{inner}</Link> : <Link to="/app/races" className={cn(row, tap)}>{inner}</Link>)
          : offer ? (n.event_id ? <Link to="/app/events/$eventId" params={{ eventId: n.event_id }} className={cn(row, tap)}>{inner}</Link> : <Link to="/app/races" className={cn(row, tap)}>{inner}</Link>)
          : n.actor_id ? <Link to="/app/athletes/$userId" params={{ userId: n.actor_id }} className={cn(row, tap)}>{inner}</Link>
          : <div className={row}>{inner}</div>}
      </li>
    );
  };
  if (known.length > 0) return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.inbox.title} to="/app" />
      <div className="mb-8 mt-2 space-y-5 px-4">
        {groups.map(([label, list]) => (
          <section key={label}>
            <h2 className="px-4 pb-2">{label}</h2>
            <ul className="divide-y overflow-hidden rounded-3xl border">{list.map(item)}</ul>
          </section>
        ))}
      </div>
    </main>
  );
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.inbox.title} to="/app" />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-10 text-center">
        <div className="mb-4 flex gap-1" aria-hidden>{LEAGUES.map((l) => <span key={l} className="h-1.5 w-7 rounded-full" style={{ background: `var(--league-${l})` }} />)}</div>
        <h2 className="text-2xl font-bold">{t.inbox.emptyTitle}</h2>
        <p className="text-[0.9375rem] text-muted-foreground">{t.inbox.emptySub}</p>
      </div>
      {/* No link to the notification switches here: they are for the phone app's push and don't change this list. */}
      <div className="pb-safe space-y-2 px-4">
        <Link to="/app/events" className="block"><PrimaryButton tabIndex={-1}>{t.inbox.find}</PrimaryButton></Link>
      </div>
    </main>
  );
}
