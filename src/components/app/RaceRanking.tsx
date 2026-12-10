import { useState, type ReactNode } from "react";
;
import { useUnits } from "@/lib/app/units";
import { fmt, useAppLang, type AppDict } from "@/lib/app/i18n";
import { dateParts, isPilotRelay, type AppEvent } from "@/lib/app/events";
import { leagueColorVar, leagueInk, type League } from "@/lib/app/rating";
import { clubHex } from "@/lib/app/clubs";
import { hiddenIn, myGroup, onlyClub, signed, type RaceClub, type RaceGroup } from "@/lib/app/results";
import { cn } from "@/lib/utils";
import { AthleteLink } from "./Athletes";
import { BackHeader, ButtonLink, Notice, PrimaryButton, labelCls, chipCls, Loading, pageCls, EmptyState } from "./ui";

export const cap = labelCls;

/** "Cresta", "Vetta e PEAQ", "Valle, Collina e Passo": the leagues of a start. */
export const leaguesLabel = (leagues: League[], t: AppDict) => {
  const names = leagues.map((l) => t.leagues[l]);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")}${t.res.and}${names.at(-1)}`;
};
/** "Partenza Cresta"; a race without starts has a single one. */
export const groupName = (g: RaceGroup, t: AppDict) => (g.leagues.length ? fmt(t.res.start, { leagues: leaguesLabel(g.leagues, t) }) : t.res.oneStart);
export const athletesLabel = (n: number, t: AppDict) => (n === 1 ? t.res.athletes1 : fmt(t.res.athletesN, { n }));

/** A page while it loads: the wheel, and «Caricamento…» for who uses a screen reader. */
export function Spinner() {
  return <Loading page />;
}

/** A results page that can't show its content: the reason, then "retry" (when it could not be read) or the way back to the race. */
export function Problem({ eventId, tone = "muted", onRetry, children }: { eventId?: string | undefined; tone?: "muted" | "error"; onRetry?: (() => void) | undefined; children: ReactNode }) {
  const { t } = useAppLang();
  return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={tone}>{children}</Notice>
      {onRetry ? <PrimaryButton onClick={onRetry}>{t.common.retry}</PrimaryButton>
        : eventId ? <ButtonLink to="/app/events/$eventId" params={{ eventId }}>{t.res.backToRace}</ButtonLink>
        : <ButtonLink to="/app/events">{t.ev.backToEvents}</ButtonLink>}
    </div>
  );
}

/** The athletes of one start in finishing order: place, name, bib and league, rating change. Never times. My row takes my league colour. */
export function RaceList({ group, athleteLinks }: { group: RaceGroup; athleteLinks: boolean }) {
  const { t } = useAppLang();
  return (
    <div className="rounded-card border px-4 pb-1">
      <div className={cn(cap, "flex items-center gap-3 pb-1 pt-3 text-muted-foreground")} aria-hidden><span className="w-9">{t.res.pos}</span><span className="flex-1" /><span>{t.res.ratingCol}</span></div>
      <ol className="divide-y">
        {group.rows.map((r) => (
          <li key={r.userId} className={cn(r.me && "-mx-2 rounded-box border-transparent px-2", r.me && !r.league && "bg-muted")} style={r.me && r.league ? { background: leagueColorVar(r.league), color: leagueInk(r.league) } : undefined}>
            <AthleteLink id={r.userId} on={athleteLinks && !r.me} className="flex min-h-row items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <span className={cn("w-9 shrink-0 font-medium tabular-nums", r.place != null ? "text-card-title" : "text-body-sm")}>{r.place ?? (r.status === "dnf" ? t.res.dnfShort : "—")}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.me ? fmt(t.res.youTag, { name: r.username }) : r.username}</span>
                <span className={cn("block text-note", !r.me && "text-muted-foreground")}>{[r.bib != null ? `#${r.bib}` : null, r.league ? t.leagues[r.league] : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-body font-medium tabular-nums">{r.delta != null ? signed(r.delta) : "—"}</span>
            </AthleteLink>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Athletes of these starts that I can't see: said in words, so a missing place is not a mistake. */
export function HiddenNote({ groups }: { groups: RaceGroup[] }) {
  const { t } = useAppLang();
  const n = groups.reduce((s, g) => s + hiddenIn(g), 0);
  return n > 0 ? <p className="px-1 text-body-sm text-muted-foreground">{n === 1 ? t.res.hidden1 : fmt(t.res.hiddenN, { n })}</p> : null;
}

/**
 * "Risultati" (Figma E3): the ranking of a race, start by start. It opens on my start; "Tutte" lists every start, each with its own places.
 * «Il mio club» (E3 · My club, when I am in a club) keeps only the members of my club: each keeps the place of their own
 * start (places of different starts are not compared), and a strip says how many of us raced and the club points.
 */
export function RaceRankingScreen({ event, groups, athleteLinks, club }: { event: AppEvent; groups: RaceGroup[]; athleteLinks: boolean; club?: RaceClub | null | undefined }) {
  const { t, lang } = useAppLang();
  const [sel, setSel] = useState<string>(() => (groups.length > 1 ? myGroup(groups)?.key ?? "all" : "all"));
  const [mine, setMine] = useState(false);
  const shown = sel === "all" ? groups : groups.filter((g) => g.key === sel);
  const total = groups.reduce((s, g) => s + (g.classified ?? g.rows.length), 0);
  const d = event.startsAt ? dateParts(event.startsAt, lang) : null;
  const { meters } = useUnits(lang);
  const km = event.distanceM ? meters(event.distanceM) : null;
  // In the pilot relay the lap time counts, not the finishing order of the relay (docs/05).
  const orderNote = isPilotRelay(event) ? t.res.orderNotePilot : t.res.orderNote;
  const chip = chipCls;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.res.rankTitle} onBack={() => window.history.back()} />
      <div className={pageCls}>
        <section className="flex items-center gap-3 rounded-card border-[1.5px] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-section-title font-medium leading-tight">{event.title}</h2>
            <p className="mt-0.5 text-body-sm text-muted-foreground">{[d ? `${d.day} ${d.month}` : null, km, total > 0 ? athletesLabel(total, t) : null].filter(Boolean).join(" · ")}</p>
          </div>
          {club && groups.length > 0 && (
            <button type="button" onClick={() => setMine((m) => !m)} aria-pressed={mine}
              className={cn("min-h-tap shrink-0 rounded-full border-[1.5px] px-4 text-body-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", mine && "border-foreground bg-foreground text-background")}>{t.outing.myClub}</button>
          )}
        </section>

        {club && mine && groups.length > 0 ? <ClubPart club={club} groups={groups} athleteLinks={athleteLinks} orderNote={orderNote} />
        : groups.length === 0 ? <EmptyState art="flag">{t.res.rankEmpty}</EmptyState> : <>
          {groups.length > 1 && (
            <div role="group" aria-label={t.res.filter} className="-mx-page flex gap-2 overflow-x-auto px-page [scrollbar-width:none]">
              {[{ key: "all", label: t.res.all }, ...groups.map((g) => ({ key: g.key, label: g.leagues.length ? leaguesLabel(g.leagues, t) : t.res.oneStart }))].map((c) => (
                <button key={c.key} type="button" onClick={() => setSel(c.key)} aria-pressed={sel === c.key} className={cn(chip, sel === c.key && "border-foreground bg-foreground text-background")}>{c.label}</button>
              ))}
            </div>
          )}
          {shown.map((g) => (
            <section key={g.key} className="space-y-2">
              {groups.length > 1 && <h3 className="flex items-baseline justify-between gap-3 px-1 pt-1"><span className="text-card-title font-medium">{groupName(g, t)}</span><span className="text-body-sm text-muted-foreground">{athletesLabel(g.classified ?? g.rows.length, t)}</span></h3>}
              <RaceList group={g} athleteLinks={athleteLinks} />
            </section>
          ))}
          <HiddenNote groups={shown} />
          <p className="px-1 text-body-sm text-muted-foreground">{orderNote}</p>
        </>}
      </div>
    </main>
  );
}

/** «Il mio club» (Figma E3 · My club): only my club's members, start by start, with the strip of the club and the rule of the points. */
function ClubPart({ club, groups, athleteLinks, orderNote }: { club: RaceClub; groups: RaceGroup[]; athleteLinks: boolean; orderNote: string }) {
  const { t } = useAppLang();
  const to = t.outing;
  const shown = onlyClub(groups, club.userIds);
  const seen = shown.reduce((s, g) => s + g.rows.length, 0);
  const hidden = Math.max(0, club.inRace - seen);
  const hex = clubHex(club.color);
  return (
    <>
      <p className="rounded-full px-4 py-2.5 text-center text-body-sm font-medium" style={{ background: `color-mix(in oklab, ${hex} 9%, white)` }}>
        {[fmt(to.myClubStrip, { name: club.name, n: club.inRace, m: club.members }), club.points != null ? fmt(to.myClubPoints, { p: club.points }) : null].filter(Boolean).join(" · ")}
      </p>
      {shown.length === 0 ? <EmptyState art="flag">{to.myClubNone}</EmptyState> : shown.map((g) => (
        <section key={g.key} className="space-y-2">
          {groups.length > 1 && <h3 className="px-1 pt-1 text-card-title font-medium">{groupName(g, t)}</h3>}
          <RaceList group={g} athleteLinks={athleteLinks} />
        </section>
      ))}
      {hidden > 0 && <p className="px-1 text-body-sm text-muted-foreground">{hidden === 1 ? to.myClubHidden1 : fmt(to.myClubHiddenN, { n: hidden })}</p>}
      {club.points != null && <p className="px-1 text-body-sm text-muted-foreground">{fmt(to.myClubRule, { n: club.finishPoints })}</p>}
      <p className="px-1 text-body-sm text-muted-foreground">{orderNote}</p>
    </>
  );
}
