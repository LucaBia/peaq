import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutationState } from "@tanstack/react-query";
import { Check, ChevronLeft, MapPin, MoreHorizontal } from "lucide-react";
import { Bib } from "./Bib";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { initials } from "@/lib/app/rankings";
import { LEAGUE_FLOOR, leagueColorVar, leagueInk, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import type { AthletePublic, AthleteRow } from "@/lib/app/social";
import { cn } from "@/lib/utils";
import { BackHeader, Notice, PrimaryButton, SearchBox, Segmented, Sheet } from "./ui";

const caps = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";

type Tab = "followers" | "following";

function FollowButton({ on, busy, onClick }: { on: boolean; busy?: boolean | undefined; onClick: () => void }) {
  const { t } = useAppLang();
  return (
    <button type="button" onClick={onClick} disabled={busy} aria-pressed={on}
      className={cn("min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "border bg-background" : "bg-primary text-primary-foreground")}>
      {on ? t.soc.followingBtn : t.soc.follow}
    </button>
  );
}

/** A link to an athlete's profile, or plain content while following is switched off (`on` false). */
export function AthleteLink({ id, on, className, style, children }: { id: string; on: boolean; className?: string; style?: CSSProperties | undefined; children: ReactNode }) {
  return on ? <Link to="/app/athletes/$userId" params={{ userId: id }} className={className} style={style}>{children}</Link> : <span className={className} style={style}>{children}</span>;
}

/** Three numbers in a row (races, followers, following), as on the Profile and on the other athletes' profiles. */
export function Counters({ items }: { items: { n: number; label: string; to?: Tab }[] }) {
  const cell = "flex min-h-14 flex-col items-center justify-center rounded-2xl";
  return (
    <div className="grid grid-cols-3 rounded-3xl border p-2 text-center">
      {items.map(({ n, label, to }) => {
        const inner = <><span className="text-2xl tabular-nums leading-tight">{n}</span><span className="text-sm text-muted-foreground">{label}</span></>;
        return to ? <Link key={label} to="/app/athletes" search={{ tab: to }} className={cn(cell, "hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring")}>{inner}</Link> : <div key={label} className={cell}>{inner}</div>;
      })}
    </div>
  );
}

function Rows({ list, meId, busyId, onToggle }: { list: AthleteRow[]; meId: string; busyId?: string | null | undefined; onToggle: (a: AthleteRow) => void }) {
  const { t } = useAppLang();
  return (
    <ul className="divide-y rounded-3xl border px-4">
      {list.map((a) => (
        <li key={a.userId} className="flex items-center gap-3 py-3">
          <Link to="/app/athletes/$userId" params={{ userId: a.userId }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium" aria-hidden>{initials(a.username)}</span>
            <span className="min-w-0">
              <span className="block truncate text-[1.0625rem]">{a.username}</span>
              <span className="block truncate text-xs text-muted-foreground">{[a.bib && `#${a.bib}`, a.league && t.leagues[a.league], a.discipline && t.disc[a.discipline], a.city].filter(Boolean).join(" · ")}</span>
            </span>
          </Link>
          {a.userId !== meId && <FollowButton on={a.following} busy={busyId === a.userId} onClick={() => onToggle(a)} />}
        </li>
      ))}
    </ul>
  );
}

/** Followers and following (Figma B6), with the athlete search on top. */
export function AthletesScreen({ meId, followers, following, tab, onTab, query, onQuery, results, busyId, onToggle }: {
  meId: string; followers: AthleteRow[]; following: AthleteRow[]; tab: Tab; onTab: (t: Tab) => void;
  query: string; onQuery: (q: string) => void; results: AthleteRow[]; busyId?: string | null | undefined; onToggle: (a: AthleteRow) => void;
}) {
  const { t } = useAppLang();
  const searching = query.trim().length > 0;
  const list = tab === "followers" ? followers : following;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.soc.title} to="/app" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {!searching && <Segmented label={t.soc.title} value={tab} onChange={onTab} options={[{ value: "followers", label: `${followers.length} ${t.soc.followers}` }, { value: "following", label: `${following.length} ${t.soc.following}` }]} />}
        <SearchBox value={query} onChange={onQuery} placeholder={t.soc.search} />
        {searching ? (
          <>
            <p className="px-4 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{results.length === 1 ? t.soc.count1 : fmt(t.soc.countN, { n: results.length })}</p>
            {results.length > 0 && <Rows list={results} meId={meId} busyId={busyId} onToggle={onToggle} />}
          </>
        ) : list.length > 0 ? <Rows list={list} meId={meId} busyId={busyId} onToggle={onToggle} />
          : <p className="px-6 py-10 text-center text-muted-foreground">{tab === "followers" ? t.soc.noFollowers : t.soc.noFollowing}</p>}
      </div>
    </main>
  );
}

/** Where a rating sits inside its league: a track from the league's floor to the next one (PEAQ ends at 1000). */
function LeagueTrack({ league, rating }: { league: League; rating: number }) {
  const next = nextLeague(league);
  const from = LEAGUE_FLOOR[league], to = next ? LEAGUE_FLOOR[next] : 1000;
  const pos = Math.min(1, Math.max(0, (rating - from) / (to - from)));
  return (
    <div className="mt-4" aria-hidden>
      <div className="relative h-2 rounded-full bg-muted">
        <div className="h-2 min-w-2 rounded-full" style={{ width: `${pos * 100}%`, background: leagueColorVar(league) }} />
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-background shadow" style={{ left: `${pos * 100}%`, background: leagueColorVar(league) }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground"><span>{from}</span><span>{to}</span></div>
    </div>
  );
}

/**
 * Another athlete's profile. Built unlike one's own Profile on purpose: a dark card with their bib pinned on it and the
 * follow button, then the numbers, the rating of each sport with its place inside the league and, when both race the
 * same sport, the two ratings side by side. `mine` = the ratings of who is looking.
 */
export function AthleteScreen({ athlete: a, isMe, busy, error, mine, onToggle, onReport, onBlock }: {
  athlete: AthletePublic; isMe: boolean; busy?: boolean; error?: boolean; mine?: Partial<Record<"run" | "bike", number>> | undefined;
  onToggle: () => void; onReport: () => Promise<void>; onBlock: () => Promise<void>;
}) {
  const { t } = useAppLang();
  const [menu, setMenu] = useState(false);
  const [reported, setReported] = useState(false);
  // The page only says that following failed (`error`); why is in the failed request itself, the last one that went
  // wrong. Who switched off new followers gets a clear answer: "try again" would never work.
  const failure = useMutationState({ filters: { status: "error" }, select: (m) => m.state.error }).at(-1);
  const refused = !!error && String((failure as { message?: unknown } | null | undefined)?.message ?? "").includes("not_accepting");
  const nextXp = xpForNextStage(a.level), stageXp = xpInStage(a.level, a.xp);
  const sports = (["run", "bike"] as const).filter((s) => a.ratings[s]);
  const league = a.league ?? a.ratings.run?.league ?? a.ratings.bike?.league ?? "collina";
  const accent = leagueColorVar(league);
  const shared = isMe ? [] : sports.filter((s) => mine?.[s] != null);
  const points = (n: number) => (n === 1 ? t.soc.pt1 : fmt(t.soc.ptN, { n }));
  const round = "flex size-11 items-center justify-center rounded-full bg-black/45 backdrop-blur hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-white";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <section className="relative overflow-hidden rounded-b-[2rem] bg-[#0b0b0f] px-4 pb-6 text-white">
        <span className="absolute -right-20 -top-24 size-72 rounded-full" style={{ background: accent }} aria-hidden />
        <span className="absolute -left-12 top-56 size-28 rounded-full opacity-35" style={{ background: accent }} aria-hidden />
        <div className="pt-safe relative flex items-center justify-between pb-1">
          <button type="button" onClick={() => window.history.back()} aria-label={t.common.back} className={round}><ChevronLeft className="size-6" aria-hidden /></button>
          {!isMe && <button type="button" onClick={() => setMenu(true)} aria-label={t.soc.menu} className={round}><MoreHorizontal className="size-6" aria-hidden /></button>}
        </div>
        {a.bib != null && <div className="relative mx-auto mt-3 w-[72%] -rotate-[4deg]"><Bib number={a.bib} username={a.username} discipline={a.discipline ?? "run"} league={league} /></div>}
        <div className="relative mt-7">
          <h1 className="font-display truncate text-[2.5rem] uppercase leading-none">{a.username}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
            {a.city && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{a.city}</span>}
            {a.discipline && <span>{t.disc[a.discipline]}</span>}
            <span>{t.app.level} {a.level}</span>
          </p>
        </div>
        {!isMe && (
          <button type="button" onClick={onToggle} disabled={busy} aria-pressed={a.following}
            className={cn("relative mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-base font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
              a.following ? "border border-white/60 text-white hover:bg-white/10" : "bg-white text-black hover:bg-white/90")}>
            {a.following && <Check className="size-5" aria-hidden />}{a.following ? t.soc.followingBtn : t.soc.follow}
          </button>
        )}
      </section>

      <div className="space-y-3 px-4 pb-8 pt-4">
        {(error || reported) && <Notice tone={error ? "error" : "success"}>{refused ? t.soc.notAccepting : error ? t.soc.actionError : t.soc.reported}</Notice>}

        <dl className="grid grid-cols-3 gap-2 text-center">
          {[{ n: a.racesDone, label: t.soc.races }, { n: a.followers, label: t.soc.followers }, { n: a.followingCount, label: t.soc.following }].map(({ n, label }) => (
            <div key={label} className="rounded-2xl bg-muted px-2 py-3">
              <dd className="text-2xl font-bold tabular-nums leading-tight">{n}</dd>
              <dt className="text-xs text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>

        {sports.map((s): ReactNode => {
          const r = a.ratings[s]!, next = nextLeague(r.league);
          return (
            <section key={s} className="flex overflow-hidden rounded-3xl border">
              <span className="w-2 shrink-0" style={{ background: leagueColorVar(r.league) }} aria-hidden />
              <div className="min-w-0 flex-1 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className={cn(caps, "text-muted-foreground")}>{s === "run" ? t.app.runRating : t.app.bikeRating}</h2>
                    <p className="mt-1 text-6xl font-light tabular-nums leading-none">{r.rating}</p>
                  </div>
                  <span className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: leagueColorVar(r.league), color: leagueInk(r.league) }}>{t.leagues[r.league]}</span>
                </div>
                <LeagueTrack league={r.league} rating={r.rating} />
                <p className="mt-2 text-sm text-muted-foreground">{next ? fmt(t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - r.rating), league: t.leagues[next] }) : t.soc.topLeague}</p>
              </div>
            </section>
          );
        })}

        {shared.length > 0 && (
          <section className="rounded-3xl bg-muted p-5">
            <h2 className="text-xl font-bold tracking-tight">{fmt(t.soc.vs, { name: a.username })}</h2>
            <div className="mt-4 space-y-5">
              {shared.map((s) => {
                const theirs = a.ratings[s]!, me = mine![s]!, top = Math.max(me, theirs.rating, 1), diff = me - theirs.rating;
                const bar = (name: string, value: number, fill: string) => (
                  <div className="flex items-center gap-3">
                    <span className="w-20 shrink-0 truncate text-sm">{name}</span>
                    <span className="h-3 flex-1 rounded-full bg-background"><span className="block h-3 min-w-3 rounded-full" style={{ width: `${(value / top) * 100}%`, background: fill }} /></span>
                    <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums">{value}</span>
                  </div>
                );
                return (
                  <div key={s} className="space-y-2">
                    {shared.length > 1 && <p className={cn(caps, "text-muted-foreground")}>{t.disc[s]}</p>}
                    {bar(t.soc.you, me, "var(--foreground)")}
                    {bar(a.username, theirs.rating, leagueColorVar(theirs.league))}
                    <p className="pt-1 font-semibold">{diff > 0 ? fmt(t.soc.ahead, { p: points(diff) }) : diff < 0 ? fmt(t.soc.behind, { name: a.username, p: points(-diff) }) : t.soc.same}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="rounded-3xl border p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight">{t.app.level} {a.level}</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{stageXp} / {nextXp} {t.app.xp}</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
            <div className="h-2 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
          </div>
        </section>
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
