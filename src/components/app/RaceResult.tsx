import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Trophy, X } from "lucide-react";
import { paceSuffix, useUnits } from "@/lib/app/units";
import { fmt, ordinal, useAppLang, type AppDict } from "@/lib/app/i18n";
import { dateParts, type AppEvent } from "@/lib/app/events";
import { initials, type RankEntry } from "@/lib/app/rankings";
import { LEAGUE_FLOOR, leagueColorVar, leagueInk, nextLeague, type League } from "@/lib/app/rating";
import { clubHex } from "@/lib/app/clubs";
import { clock, leagueChangeSeen, markLeagueChangeSeen, myGroup, pace, podiumOf, signed, type CityMove, type MyRaceResult, type RaceClub, type RaceGroup, type RaceRow, type XpLine } from "@/lib/app/results";
import { cn } from "@/lib/utils";
import { AthleteLink } from "./Athletes";
import { Bib } from "./Bib";
import { RacePhotosCard } from "./RacePhotos";
import { athletesLabel, cap, groupName, HiddenNote, RaceList } from "./RaceRanking";
import { BackHeader, Bar, ButtonLink, Confetti, CountUp, Notice, RaceBar, RaceHead, bigCardCls, focusCls, iconBtnCls, pageCls, tintBandCls, tintStyle } from "./ui";

const card = `${bigCardCls} p-5`;
const ring = focusCls;
/**
 * The podium card of Figma E1: gold, silver and bronze from left to right, with the cup. `soft` is the colour of the
 * secondary lines: darker than Figma's #5C4500 on silver and bronze, so that it reads at 4.5:1 on the whole gradient.
 */
const MEDAL = {
  1: { bg: "bg-gradient-to-r from-[#ffde6b] to-[#f5b800]", soft: "text-[#5c4500]" },
  2: { bg: "bg-gradient-to-r from-[#edf0f5] to-[#b8bfc9]", soft: "text-[#3d424d]" },
  3: { bg: "bg-gradient-to-r from-[#f7d1ad] to-[#d1915c]", soft: "text-[#3d2e00]" },
} as const;

/** "17 punti a Vetta", or "la lega più alta" in PEAQ. */
const toNext = (league: League, rating: number, t: AppDict) => {
  const next = nextLeague(league);
  if (!next) return t.res.topLeague;
  const n = Math.max(0, LEAGUE_FLOOR[next] - rating);
  return fmt(n === 1 ? t.rank.toNext1 : t.rank.toNext, { n, league: t.leagues[next] });
};
/** How far the rating is inside its league, 0–1, for the thin bar. */
const leagueSpan = (league: League, rating: number) => {
  const next = nextLeague(league);
  return next ? Math.min(1, Math.max(0, (rating - LEAGUE_FLOOR[league]) / (LEAGUE_FLOOR[next] - LEAGUE_FLOOR[league]))) : 1;
};
/** "▲ 21 posizioni", "▼ 3 posizioni", "stessa posizione", or "Sei entrato in classifica" at the first race. */
export const moveLabel = (m: CityMove, t: AppDict) => {
  if (m.gained == null) return t.res.entered;
  if (m.gained === 0) return t.res.samePlace;
  const n = Math.abs(m.gained);
  return `${m.gained > 0 ? "▲" : "▼"} ${n === 1 ? t.res.placesUp1 : fmt(t.res.placesUpN, { n })}`;
};
const places = (m: CityMove) => (m.before != null ? `#${m.before} › #${m.after}` : `#${m.after}`);

/**
 * "Risultato della gara" (Figma E1): my place among those I started with, the podium of my start, rating before and
 * after, the move in the city ranking, the XP line by line and the Stage, then the ranking of my start.
 * Other athletes' times are never shown; mine only when the race recorded one. The promotion or relegation screen
 * (E1b, E1c) opens first, once per race on each phone, and again from the line under the rating.
 */
export function RaceResultScreen({ event: e, result: r, bib, username, groups, cityMove, club, athleteLinks }: {
  event: AppEvent; result: MyRaceResult; bib: number | null; username: string;
  /** The race ranking; undefined while it loads or when it can't be read (the page then shows my result alone). */
  groups?: RaceGroup[] | undefined; cityMove?: CityMove | null | undefined; athleteLinks: boolean;
  /** My club in this race (docs/sql/26); null or undefined: no club or not readable, no club card. */
  club?: RaceClub | null | undefined;
}) {
  const { t, lang } = useAppLang();
  const changed = r.move && r.leagueAfter && r.ratingAfter != null ? { kind: r.move, league: r.leagueAfter, rating: r.ratingAfter } : null;
  const [party, setParty] = useState(() => !!changed && !leagueChangeSeen(e.id));
  const u = useUnits(lang);
  // When the promotion screen closes, the focus goes back where it was: to the line that reopened it, or to the title.
  const heading = useRef<HTMLHeadingElement>(null), reopen = useRef<HTMLButtonElement>(null);
  const openedBy = useRef<"page" | "button">("page"), wasOpen = useRef(party);
  useEffect(() => {
    if (wasOpen.current && !party) (openedBy.current === "button" ? reopen.current : heading.current)?.focus();
    wasOpen.current = party;
  }, [party]);
  if (party && changed) return <LeagueChange {...changed} bib={bib} username={username} sport={r.sport} onClose={() => { markLeagueChangeSeen(e.id); setParty(false); }} />;

  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const raced = r.status === "finished" || r.status === "dnf";
  const medal = r.status === "finished" && (r.place === 1 || r.place === 2 || r.place === 3) ? MEDAL[r.place] : null;
  const mine = groups ? myGroup(groups) : undefined;
  const n = r.classified ?? mine?.classified ?? null;
  const delta = r.ratingBefore != null && r.ratingAfter != null ? r.ratingAfter - r.ratingBefore : null;
  const dec = (v: number) => v.toLocaleString(lang === "it" ? "it-IT" : "en-GB", { maximumFractionDigits: 2 });
  const myPace = r.timeMs && r.sport === "run" && r.km ? clock(u.pace(r.timeMs / r.km)) : null;
  // Bike: the average speed instead of the pace (Figma E1 «Velocità media»), in km/h or mph.
  const mySpeed = r.timeMs && r.sport === "bike" && r.km ? `${u.distanceNumber(r.km / (r.timeMs / 3_600_000))} ${u.units.distance === "mi" ? "mph" : "km/h"}` : null;
  const soft = medal ? medal.soft : "text-muted-foreground";
  // A promotion colours the rating card with the new league, as in Figma E1 «Promozione».
  const promoted = changed?.kind === "up" ? changed.league : null;
  const xpLabel = (l: XpLine) =>
    l.k === "km" ? (r.km != null ? fmt(t.res.xp.km, { n: dec(r.km) }) : t.ev.distance)
    : l.k === "podium" ? (r.place ? fmt(t.res.xp.podium, { n: ordinal(r.place, lang) }) : t.res.xp.podiumAny)
    : l.k === "rating" ? (delta != null ? fmt(t.res.xp.rating, { n: signed(delta) }) : t.res.ratingCol)
    : t.res.xp[l.k];
  const more = "inline-flex min-h-tap shrink-0 items-center gap-0.5 text-body-sm font-medium text-primary underline-offset-4 hover:underline";

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      {/* As on the race page: the bar with only the cross, the title under it, whole. */}
      <RaceBar right={<Link to="/app/events/$eventId" params={{ eventId: e.id }} aria-label={t.res.backToRace} className={cn(iconBtnCls, "-mr-2", ring)}><X className="size-6" aria-hidden /></Link>} />
      <RaceHead className="px-page pb-2" title={t.res.title} titleRef={heading} />

      <div className={pageCls}>
        <section className={cn("rounded-sheet p-5", medal ? cn(medal.bg, "text-gold-ink") : "border-[1.5px]")}>
          <div className="flex items-baseline justify-between gap-3">
            <p className={cn("min-w-0", soft)}>{[e.title, d ? `${d.day} ${d.month}` : null, t.disc[r.sport]].filter(Boolean).join(" · ")}</p>
            {/* Figma E1: «Risultati completi ›» in the corner, besides the list further down. */}
            <Link to="/app/events/$eventId/ranking" params={{ eventId: e.id }} className={cn("-my-3 inline-flex min-h-tap shrink-0 items-center gap-0.5 text-body-sm font-medium underline-offset-4 hover:underline", !medal && "text-primary", ring)}>{t.res.fullTitle}<ChevronRight className="size-4" aria-hidden /></Link>
          </div>
          {r.status === "finished" && r.place ? (
            <div className="mt-1 flex items-center gap-4">
              <p className="text-giant font-medium leading-none tabular-nums">{ordinal(r.place, lang)}</p>
              <div className="min-w-0 flex-1">
                <p className={cn("text-body-sm font-medium uppercase tracking-[0.1em]", !medal && "text-muted-foreground")}>{r.place === 1 ? t.res.first : r.place === 2 ? t.res.second : r.place === 3 ? t.res.third : t.res.position}</p>
                {n != null && <p className={cn("text-body-sm", medal && soft)}>{fmt(t.res.ofGroup, { n })}</p>}
              </div>
              {medal && <Trophy className="size-14 shrink-0" strokeWidth={1.75} aria-hidden />}
            </div>
          ) : (
            <>
              <p className="mt-1 text-figure font-medium leading-tight">{r.status === "dnf" ? t.ev.resultDnf : r.status === "dns" ? t.ev.resultDns : r.status === "dsq" ? t.ev.resultDsq : t.races.status.finished}</p>
              {r.status !== "finished" && <p className="mt-1 text-body-sm text-muted-foreground">{r.status === "dnf" ? t.res.dnfNote : r.status === "dns" ? t.res.dnsNote : t.res.dsqNote}</p>}
            </>
          )}
          {raced && (
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
              {(r.leagueBefore || n != null) && <div className="min-w-0 flex-1"><dt className={cn(cap, soft)}>{t.res.league}</dt><dd className="font-medium">{[r.leagueBefore ? t.leagues[r.leagueBefore] : null, n != null ? athletesLabel(n, t) : null].filter(Boolean).join(" · ")}</dd></div>}
              {r.timeMs != null && <div><dt className={cn(cap, soft)}>{t.res.finishTime}</dt><dd className="font-medium tabular-nums">{clock(r.timeMs)}</dd></div>}
              {myPace && <div><dt className={cn(cap, soft)}>{t.res.pace}</dt><dd className="font-medium tabular-nums">{`${myPace}${paceSuffix(u.units.distance)}`}</dd></div>}
              {mySpeed && <div><dt className={cn(cap, soft)}>{t.res.speed}</dt><dd className="font-medium tabular-nums">{mySpeed}</dd></div>}
            </dl>
          )}
        </section>

        {raced && mine && <Podium group={mine} />}

        {raced && r.ratingAfter != null && (
          <section className={cn(card, promoted ? "border-transparent" : r.leagueAfter && cn("tint-card", tintBandCls))} style={promoted ? { background: leagueColorVar(promoted), color: leagueInk(promoted) } : r.leagueAfter ? tintStyle(leagueColorVar(r.leagueAfter)) : undefined}>
            <h2 className={cn("text-body font-light", !promoted && "text-muted-foreground")}>{r.sport === "run" ? t.app.runRating : t.app.bikeRating}</h2>
            {r.rated && r.ratingBefore != null && delta != null ? (
              <div className="mt-1 flex items-center justify-between gap-3">
                <p className="text-5xl font-medium leading-none tabular-nums"><span className="sr-only">{fmt(t.res.ratingFromTo, { a: r.ratingBefore, b: r.ratingAfter })}</span><span aria-hidden>{r.ratingBefore} <span className="font-light">→</span> <CountUp bare value={r.ratingAfter} from={r.ratingBefore} /></span></p>
                {/* On the colour of the new league the change sits in a white pill (black text, or the league colour on Cresta and PEAQ). */}
                <span className={cn("shrink-0 rounded-full px-5 py-2 text-lead font-medium tabular-nums", promoted ? "bg-white" : "bg-primary text-primary-foreground")}
                  style={promoted ? { color: promoted === "cresta" || promoted === "peaq" ? `var(--league-${promoted})` : "#000000" } : undefined}>{signed(delta)}</span>
              </div>
            ) : <p className="mt-1 text-5xl font-medium leading-none tabular-nums">{r.ratingAfter}</p>}
            {r.leagueAfter && <p className="mt-3">{t.leagues[r.leagueAfter]} · {toNext(r.leagueAfter, r.ratingAfter, t)}</p>}
            {!r.rated && <p className="mt-2 text-body-sm text-muted-foreground">{t.ev.resultNoRating}</p>}
            {changed && (
              <button ref={reopen} type="button" onClick={() => { openedBy.current = "button"; setParty(true); }} className={cn("mt-2 flex min-h-tap items-center gap-1 font-medium underline-offset-4 hover:underline", !promoted && "text-primary", promoted ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current" : ring)}>
                <span aria-hidden>{changed.kind === "up" ? "▲" : "▼"}</span>{fmt(changed.kind === "up" ? t.res.promoted : t.res.relegated, { league: t.leagues[changed.league] })}<ChevronRight className="size-4" aria-hidden />
              </button>
            )}
          </section>
        )}

        {cityMove && r.leagueAfter && (
          <Link to="/app/events/$eventId/position" params={{ eventId: e.id }} className={cn("block rounded-sheet p-5", ring)} style={{ background: leagueColorVar(r.leagueAfter), color: leagueInk(r.leagueAfter) }}>
            <p className={cap}>{cityMove.city ? fmt(t.res.cityOf, { city: cityMove.city }) : t.res.cityAny}</p>
            <div className="mt-0.5 flex items-end justify-between gap-3">
              <p className="text-page-title font-medium leading-tight tabular-nums">{places(cityMove)}</p>
              <p className="flex items-center gap-1 pb-1 text-right font-medium">{moveLabel(cityMove, t)}<ChevronRight className="size-4 shrink-0" aria-hidden /></p>
            </div>
          </Link>
        )}

        {raced && club && <ClubCard club={club} groups={groups} />}

        {/* Figma E1 «Promozione»: the bib of the new league, from the next race. */}
        {promoted && bib != null && (
          <section className="flex items-center gap-4 rounded-sheet border-[1.5px] px-5 py-3">
            <span aria-hidden className="size-9 shrink-0 rounded-mark" style={{ background: leagueColorVar(promoted) }} />
            <div className="min-w-0 flex-1">
              <h2 className={cn(cap, "text-muted-foreground")}>{t.res.bibUnlocked}</h2>
              <p className="truncate font-medium">{fmt(t.res.bibOf, { league: t.leagues[promoted] })}</p>
            </div>
            <p className="max-w-[40%] text-right text-body-sm text-muted-foreground">{t.res.atNextRace}</p>
          </section>
        )}

        {raced && (
          <section className={card}>
            <h2 className="text-body font-light text-muted-foreground">{t.res.xpTitle}</h2>
            <p className="mt-0.5 text-figure font-medium leading-tight tabular-nums"><CountUp value={r.xp} format={(n) => fmt(t.res.xpTotal, { n })} /></p>
            {r.xpLines.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-body">
                {r.xpLines.map((l) => <li key={l.k} className="flex items-baseline justify-between gap-3"><span>{xpLabel(l)}</span><span className="font-medium tabular-nums">+{l.xp}</span></li>)}
              </ul>
            )}
            {r.stage && (
              <Link to="/app/stage" className={cn("mt-3 block rounded-box py-2", ring)}>
                <span className="flex min-h-7 items-baseline justify-between gap-3">
                  <span className="font-medium">{fmt(t.res.stage, { n: r.stage.stage })}{r.stage.up && <> <span aria-hidden>▲</span> {t.res.stageUp}</>}</span>
                  {r.stage.progress && <span className="text-body-sm text-muted-foreground tabular-nums">{fmt(t.res.stageXp, { a: r.stage.progress.have, b: r.stage.progress.need })}</span>}
                </span>
                {r.stage.progress && <Bar value={r.stage.progress.have} max={r.stage.progress.need} className="mt-1.5 h-2.5 bg-border" />}
              </Link>
            )}
          </section>
        )}

        {/* Figma E1 «Foto della gara»: compare solo se il database ha le foto (docs/sql/42) e la gara ne ha. */}
        <RacePhotosCard eventId={e.id} title={e.title} />

        {r.status === "finished" && <ButtonLink to="/app/events/$eventId/share" params={{ eventId: e.id }}>{t.res.share}</ButtonLink>}

        {groups && groups.length > 0 && (
          <section className="space-y-2 pt-2">
            <div className="flex items-end justify-between gap-3 px-1">
              <div className="min-w-0">
                <h2 className="text-section-title font-medium tracking-tight">{mine ? t.res.fullTitle : t.res.ranking}</h2>
                {mine && <p className="text-body-sm text-muted-foreground">{groupName(mine, t)} · {athletesLabel(mine.classified ?? mine.rows.length, t)}</p>}
              </div>
              <Link to="/app/events/$eventId/ranking" params={{ eventId: e.id }} className={more}>{mine && groups.length > 1 ? t.res.allStarts : t.res.ranking}<ChevronRight className="size-4" aria-hidden /></Link>
            </div>
            {mine && <><RaceList group={mine} athleteLinks={athleteLinks} /><HiddenNote groups={[mine]} /></>}
          </section>
        )}

        {/* «Chiudi» as in Figma E1: back to the race page, like the cross at the top. */}
        <ButtonLink to="/app/events/$eventId" params={{ eventId: e.id }} variant="ghost">{t.common.close}</ButtonLink>
      </div>
    </main>
  );
}

/**
 * The club card of Figma E1: the club, the points the race gave it, the clubmates with a published place in this race
 * (same rules as the ranking: never times, never hidden profiles, never who did not finish) and the club ranking.
 * Without «#3 a Milano»: the city position of a club is not worked out.
 */
function ClubCard({ club, groups }: { club: RaceClub; groups: RaceGroup[] | undefined }) {
  const { t, lang } = useAppLang();
  const ids = new Set(club.userIds);
  const mates = (groups ?? []).flatMap((g) => g.rows).filter((r) => ids.has(r.userId) && !r.me && r.status === "finished" && r.place != null)
    .sort((a, b) => a.place! - b.place! || a.username.localeCompare(b.username));
  return (
    <section className={cn(card, "tint-card space-y-1.5", tintBandCls)} style={tintStyle(clubHex(club.color))}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="size-9 shrink-0 rounded-mark" style={{ background: clubHex(club.color) }} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-medium">{club.name}</h2>
          {club.points != null && <p className="text-body-sm font-medium tabular-nums">{fmt(t.outing.myClubPoints, { p: club.points })}</p>}
        </div>
      </div>
      {mates.length > 0 && <p className="text-body">{fmt(t.res.clubMates, { list: mates.map((r) => `${r.username} ${ordinal(r.place!, lang)}`).join(", ") })}</p>}
      <Link to="/app/clubs/$clubId" params={{ clubId: club.id }} className={cn("-mb-2 inline-flex min-h-tap items-center gap-0.5 text-body-sm font-medium text-primary underline-offset-4 hover:underline", ring)}>{t.res.clubRanking}<ChevronRight className="size-4" aria-hidden /></Link>
    </section>
  );
}

/** First, second and third of my start, by name: the same people as the top of the list, never their times. */
function Podium({ group }: { group: RaceGroup }) {
  const { t, lang } = useAppLang();
  const [a, b, c] = podiumOf(group);
  if (!a.length && !b.length && !c.length) return null;
  // Drawn 2-1-3 like a podium: a plain list (not numbered by the screen reader), each name with its place in words.
  // Athletes tied share their step (1, 2, 2, 4: two on the second step, the third stays empty); at most two faces drawn.
  const step = (rs: RaceRow[], place: 1 | 2 | 3) => (
    <li key={place} className="flex min-w-0 flex-1 flex-col items-center">
      {rs.length > 0 && <>
        <span className="flex" aria-hidden>
          {rs.slice(0, 2).map((r, i) => <span key={r.userId} className={cn("flex items-center justify-center rounded-full font-medium ring-2 ring-background", i > 0 && "-ml-3", place === 1 ? "size-14 border-2 border-gold bg-gold-soft" : "size-12 bg-muted")}>{initials(r.username)}</span>)}
        </span>
        <span className="mt-1.5 w-full text-center text-body font-medium">
          <span className="sr-only">{fmt(t.res.podiumPlace, { n: ordinal(place, lang) })}: {rs.map((r) => (r.me ? t.rank.you : r.username)).join(", ")}</span>
          {rs.map((r) => <span key={r.userId} aria-hidden className="block truncate">{r.me ? t.rank.you : r.username}</span>)}
        </span>
      </>}
      <span aria-hidden className={cn("mt-2 flex w-full items-center justify-center rounded-t-box text-lead font-medium text-black", place === 1 ? "h-[4.5rem] bg-gold" : place === 2 ? "h-[3.25rem] bg-silver" : "h-9 bg-bronze")}>{place}</span>
    </li>
  );
  return (
    <section className={cn(card, "pb-0")}>
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-body font-light text-muted-foreground">{t.res.podiumTitle}</h2><span className="text-body-sm text-muted-foreground">{groupName(group, t)}</span></div>
      <ul className="mt-3 flex items-end gap-1 px-3">{step(b, 2)}{step(a, 1)}{step(c, 3)}</ul>
    </section>
  );
}

const CONFETTI: [left: string, top: string, turn: number, color: string][] = [
  ["66%", "5.5rem", -20, "#ffffff"], ["78%", "9.25rem", 25, "#f5c800"], ["89%", "12.75rem", -40, "#ffffff"], ["72%", "14.5rem", -10, "#e1232d"],
  ["58%", "9.25rem", 40, "#000000"], ["64%", "11.5rem", -65, "#82d25a"], ["52%", "13.75rem", 15, "#ffffff"], ["84%", "17rem", -30, "#000000"],
];

/**
 * Promotion (Figma E1b: the whole screen in the colour of the new league) or relegation (E1c: white, same words, no
 * confetti), with the bib in its new colour. Covers the tab bar; "Continua", the cross and Esc go on to the result.
 */
export function LeagueChange({ kind, league, rating, bib, username, sport, onClose }: {
  kind: "up" | "down"; league: League; rating: number; bib: number | null; username: string; sport: "run" | "bike"; onClose: () => void;
}) {
  const { t } = useAppLang();
  const up = kind === "up";
  // White text (and a white button) on Cresta and PEAQ, black on the light leagues and on the white relegation screen.
  const dark = up && (league === "cresta" || league === "peaq");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { onClose(); return; }
      // Tab stays on this screen (it covers the tab bar): from the last control back to the first, and the other way.
      if (ev.key !== "Tab" || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>("button, a[href]")];
      const first = items[0], last = items.at(-1), at = document.activeElement;
      if (!first || !last) return;
      if (!box.current.contains(at)) { ev.preventDefault(); first.focus(); }
      else if (ev.shiftKey && at === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && at === last) { ev.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const line = up ? (league === "valle" ? "" : t.res.line[league]) : t.res.lineDown;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="league-change-title" className="pt-safe pb-safe absolute inset-0 z-40 flex flex-col overflow-y-auto px-page animate-in fade-in duration-300"
      style={{ background: up ? leagueColorVar(league) : "var(--background)", color: up ? leagueInk(league) : "#000000" }}>
      {up && <div className="pointer-events-none absolute inset-0 overflow-hidden motion-safe:animate-in motion-safe:slide-in-from-top-6 motion-safe:duration-700" aria-hidden>
        {CONFETTI.filter(([, , , color]) => !dark || color === "#ffffff").map(([left, top, turn, color], i) => <span key={i} className="absolute h-1.5 w-3.5 rounded-full" style={{ left, top, rotate: `${turn}deg`, background: color, opacity: dark && i % 2 ? 0.6 : 1 }} />)}
      </div>}
      {/* Only a promotion has the falling confetti; with «Riduci movimento» the still ones above are all there is. */}
      {up && <Confetti />}
      <div className="relative flex justify-end"><button type="button" onClick={onClose} aria-label={t.common.close} className="flex size-tap items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-current"><X className="size-6" aria-hidden /></button></div>
      <div className="relative px-2 pt-6">
        <p className={cn("w-fit text-body-sm font-semibold uppercase tracking-label", up && "pop")}><span aria-hidden>{up ? "▲" : "▼"} </span>{up ? t.res.promotedTag : t.res.relegatedTag}</p>
        <h1 id="league-change-title" className={cn("mt-1 whitespace-pre-line font-semibold leading-[1.06] tracking-tight", up && league === "peaq" ? "text-[clamp(2.25rem,11vw,2.875rem)]" : "text-[clamp(3rem,15vw,4rem)]")}>
          {up && league === "peaq" ? t.res.reachedPeaq : fmt(t.res.youAreIn, { league: t.leagues[league] })}
        </h1>
        <p className="mt-3 text-card-title font-medium">{fmt(t.res.ratingLine, { n: rating })} · {toNext(league, rating, t)}</p>
      </div>
      {bib != null && (
        <div className="relative mt-8 px-sheet">
          <p className={cn(cap, "mb-2")}>{up ? t.res.newBib : t.res.nextBib}</p>
          <div className="text-black"><Bib number={bib} username={username} discipline={sport} league={league} animate={up} /></div>
        </div>
      )}
      {line && <p className="relative mt-5 px-2 text-section-title font-semibold leading-tight">{line}</p>}
      <div className="relative mt-auto pt-8">
        <button type="button" autoFocus onClick={onClose} className="flex h-cta w-full items-center justify-center rounded-full text-section-title font-medium press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          style={dark ? { background: "#ffffff", color: `var(--league-${league})` } : { background: "#000000", color: "#ffffff" }}>{t.res.continue}</button>
      </div>
    </div>
  );
}

/**
 * "La tua nuova posizione" (Figma E5): my place in the city ranking right before and right after the race, as the
 * database works it out from the rating history, then the athletes around me today and the next one to beat.
 */
export function CityMoveScreen({ event: e, result: r, move, today, userId, athleteLinks }: {
  event: AppEvent; result: MyRaceResult; move: CityMove | null;
  /** Today's city ranking around me (lib/app/results `around`); null when I am not in it or it could not be read. */
  today: { near: RankEntry[]; mine: RankEntry; ahead: RankEntry | undefined } | null; userId: string; athleteLinks: boolean;
}) {
  const { t, lang } = useAppLang();
  const league = r.leagueAfter;
  const full = <ButtonLink to="/app/rankings">{t.res.fullRanking}</ButtonLink>;
  const avatar = (x: RankEntry, cls: string) => <span className={cn("flex shrink-0 items-center justify-center rounded-full border-2 bg-white font-medium text-black", cls)} style={{ borderColor: `var(--league-${x.league})` }} aria-hidden>{initials(x.username)}</span>;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.res.posTitle} onBack={() => window.history.back()} />
      <div className={pageCls}>
        {!move || !league || r.ratingAfter == null ? <Notice>{t.res.noMove}</Notice> : (
          <section className="rounded-sheet p-5" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>
            <div className="flex items-start justify-between gap-3">
              <p className={cn(cap, "pt-1.5")}>{move.city ? fmt(t.res.after, { city: move.city, race: e.title }) : fmt(t.res.afterNoCity, { race: e.title })}</p>
              <span className="shrink-0 rounded-full bg-white px-3 py-1 text-body-sm font-medium text-black">{t.leagues[league]}</span>
            </div>
            <p className="mt-1 text-figure font-medium leading-none tabular-nums">{places(move)}</p>
            <Bar value={leagueSpan(league, r.ratingAfter)} className="mt-4 h-1.5 bg-white/40" fillClassName="bg-current" />
            <div className="mt-2 flex items-baseline justify-between gap-3 text-body-sm">
              {/* Figma E5: «… · promosso in Vetta» after a promotion, otherwise the points to the next league. */}
              <p>{r.ratingBefore != null && r.ratingBefore !== r.ratingAfter ? `${t.res.ratingCol} ${r.ratingBefore} › ${r.ratingAfter}` : fmt(t.res.ratingLine, { n: r.ratingAfter })} · {r.move === "up" ? fmt(t.res.promotedTo, { league: t.leagues[league] }) : toNext(league, r.ratingAfter, t)}</p>
              <p className="shrink-0 font-medium">{moveLabel(move, t)}</p>
            </div>
          </section>
        )}

        {today && (
          <section className="space-y-2">
            <h2 className={cn(cap, "px-1 pt-2 text-muted-foreground")}>{t.res.today}</h2>
            <ol className="divide-y rounded-card border px-4">
              {today.near.map((x) => {
                const me = x.userId === userId;
                return (
                  <li key={x.userId} className={cn(me && "-mx-2 rounded-box border-transparent px-2")} style={me ? { background: leagueColorVar(x.league), color: leagueInk(x.league) } : undefined}>
                    <AthleteLink id={x.userId} on={athleteLinks && !me} className={cn("flex min-h-row items-center gap-3 py-2", ring)}>
                      <span className="w-8 shrink-0 font-medium tabular-nums">{x.rank}</span>
                      {avatar(x, "size-9 text-note")}
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{me ? `${t.rank.you} · ${x.username}` : x.username}</span><span className={cn("block text-note", !me && "text-muted-foreground")}>{t.leagues[x.league]}</span></span>
                      <span className="shrink-0 text-right">
                        <span className="block text-card-title font-medium tabular-nums">{x.rating}</span>
                        {/* Figma E5: on my row, the places gained (the card above says it in words). */}
                        {me && move?.gained ? <span aria-hidden className="block text-note tabular-nums">{`${move.gained > 0 ? "▲" : "▼"} ${Math.abs(move.gained)}`}</span> : null}
                      </span>
                    </AthleteLink>
                  </li>
                );
              })}
            </ol>
            {today.ahead && (
              <div className="flex items-center gap-3 rounded-card border p-4">
                {avatar(today.ahead, "size-10 text-body-sm")}
                <div className="min-w-0 flex-1"><p className={cn(cap, "text-muted-foreground")}>{t.rank.nextToBeat}</p><p className="truncate font-medium">{today.ahead.username} · {ordinal(today.ahead.rank, lang)}</p></div>
                <p className="shrink-0 text-body-sm font-medium">{today.ahead.rating - today.mine.rating === 1 ? t.res.pointAhead1 : today.ahead.rating > today.mine.rating ? fmt(t.rank.pointsAhead, { n: today.ahead.rating - today.mine.rating }) : t.rank.sameRating}</p>
              </div>
            )}
          </section>
        )}
        {full}
      </div>
    </main>
  );
}
