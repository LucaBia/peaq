import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutationState } from "@tanstack/react-query";
import { Check, ChevronLeft, MapPin, MoreHorizontal, RotateCw } from "lucide-react";
import { Bib } from "./Bib";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { initials } from "@/lib/app/rankings";
import { LEAGUE_FLOOR, LEAGUES, leagueColorVar, leagueInk, leagueRange, nextLeague, xpForNextStage, xpInStage, type League } from "@/lib/app/rating";
import type { AthletePublic } from "@/lib/app/social";
import { cn } from "@/lib/utils";
import { Notice, PrimaryButton, Segmented, Sheet } from "./ui";

type Sport = "run" | "bike";
const caps = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const pill = "flex h-8 max-w-[10rem] items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-xs text-black shadow-[0_3px_8px_rgba(0,0,0,0.16)]";
const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The mountain of the scene, in a 400 × 400 box: a rating of 0 stands at BASE, 1000 on the summit.
const SCENE = 400, BASE = 356, PER_POINT = 0.29, PEAK = 200;
const altitude = (rating: number) => BASE - Math.min(1000, Math.max(0, rating)) * PER_POINT;
const OUTLINE = "M-22 400L30 330L44 338L84 268L100 280L128 212L142 222L170 140L180 148L200 64L224 120L236 112L262 190L276 182L306 262L322 254L360 332L374 326L422 400Z";
/** How far from the middle of the mountain a climber stands at a given height: the mountain narrows towards the top. */
const spread = (y: number) => 14 + (y - 72) * 0.2;

/** A number that counts up to its value when it appears. */
function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(() => (still() ? value : 0));
  useEffect(() => {
    if (still()) { setN(value); return; }
    const start = performance.now(), ms = 900;
    let frame = requestAnimationFrame(function tick(now) {
      const p = Math.min(1, (now - start) / ms);
      setN(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{n}</>;
}

/**
 * One athlete on the mountain: a round badge at the height of the rating, with a name tag. The athlete of the page climbs
 * the left slope with the tag above the badge (a long name fits there); who is looking climbs the right one, tag beside.
 */
function Climber({ rating, side, up, delay, badge, children }: { rating: number; side: "left" | "right"; up: boolean; delay: number; badge: ReactNode; children: ReactNode }) {
  const y = altitude(rating), x = PEAK + (side === "left" ? -1 : 1) * spread(y);
  return (
    <div className={cn("absolute flex items-center gap-1.5 transition-[top] duration-[1400ms] ease-out motion-reduce:transition-none", side === "left" ? "flex-col-reverse" : "")}
      style={{ top: up ? y : BASE, left: `${(x / SCENE) * 100}%`, transform: side === "left" ? "translate(-50%, calc(-100% + 22px))" : "translate(-18px, -50%)", transitionDelay: `${delay}ms` }}>
      {badge}
      <span className={pill}>{children}</span>
    </div>
  );
}

/**
 * The scene on top of the page, in the style of the mountain of the rankings: sky, sun, and the PEAQ mountain striped
 * with the six leagues from Valle at the foot to PEAQ on the summit. The athlete climbs to the height of the rating, and
 * so does who is looking. Touching a league lights it up and tells its range.
 */
function MountainScene({ name, them, me, league, onPick }: {
  name: string; them: { rating: number; league: League } | undefined; me: number | undefined; league: League | null; onPick: (l: League) => void;
}) {
  const { t } = useAppLang();
  const [up, setUp] = useState(false);
  useEffect(() => { const id = setTimeout(() => setUp(true), 80); return () => clearTimeout(id); }, []);
  return (
    <div className="relative overflow-hidden" style={{ height: SCENE, background: "linear-gradient(#b5d2ff, #eef5ff)" }}>
      <svg viewBox={`0 0 ${SCENE} ${SCENE}`} preserveAspectRatio="none" className="absolute inset-0 size-full">
        <g aria-hidden>
          <circle cx="330" cy="92" r="52" fill="#FFD84D" opacity="0.28" /><circle cx="330" cy="92" r="31" fill="#FFD84D" />
          <g fill="white" opacity="0.9"><ellipse cx="46" cy="150" rx="74" ry="18" /><ellipse cx="96" cy="134" rx="50" ry="16" /><ellipse cx="372" cy="214" rx="70" ry="16" /></g>
          <path d="M-30 400L-30 300L50 232L104 280L150 250L210 310L276 236L330 284L392 226L440 290L440 400Z" fill="#869FF9" opacity="0.55" />
        </g>
        <defs><clipPath id="athlete-mountain"><path d={OUTLINE} /></clipPath></defs>
        <g clipPath="url(#athlete-mountain)">
          {LEAGUES.map((l) => {
            const next = nextLeague(l), top = altitude(next ? LEAGUE_FLOOR[next] : 1000), bottom = l === "valle" ? SCENE : altitude(LEAGUE_FLOOR[l]);
            return (
              <rect key={l} x="-30" width="460" y={l === "peaq" ? 0 : top} height={bottom - (l === "peaq" ? 0 : top)} fill={`var(--league-${l})`}
                role="button" tabIndex={0} aria-label={`${t.leagues[l]}, ${leagueRange(l)}`} aria-pressed={league === l}
                onClick={() => onPick(l)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(l); } }}
                className="cursor-pointer outline-none transition-opacity duration-300 focus-visible:opacity-100" style={{ opacity: league && league !== l ? 0.35 : 1 }} />
            );
          })}
          <path d="M200 64L224 120L236 112L262 190L276 182L306 262L322 254L360 332L374 326L422 400L200 400Z" fill="black" opacity="0.1" pointerEvents="none" />
        </g>
        <g aria-hidden pointerEvents="none">
          <path d="M200 64L216 101L210 97L205 111L199 100L194 111L190 104Z" fill="white" opacity="0.96" />
          <rect x="199" y="20" width="3" height="46" fill="#0a1f7a" /><path d="M202 20L238 32L202 44Z" fill="#E1232D" />
          <path d="M200 96L178 138L224 180L170 224L232 268L162 314L214 366" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeDasharray="0.1 10" />
        </g>
      </svg>

      <div className="pointer-events-none absolute inset-0">
        {them && (
          <Climber rating={them.rating} side="left" up={up} delay={150}
            badge={<span className="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] border-white text-sm font-bold shadow-[0_4px_10px_rgba(0,0,0,0.25)]" style={{ background: leagueColorVar(them.league), color: leagueInk(them.league) }}>{initials(name)}</span>}>
            <span className="truncate font-semibold">{name}</span><span className="tabular-nums text-black/60">{them.rating}</span>
          </Climber>
        )}
        {me != null && (
          <Climber rating={me} side="right" up={up} delay={350}
            badge={<span className="flex size-9 shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-black text-[0.6875rem] font-bold uppercase text-white shadow-[0_4px_10px_rgba(0,0,0,0.25)]">{t.soc.you}</span>}>
            <span className="tabular-nums font-semibold">{me}</span>
          </Climber>
        )}
      </div>
    </div>
  );
}

/** The bib, to turn over with a touch: on the back, the athlete's numbers. */
function FlipBib({ athlete: a, league, facts }: { athlete: AthletePublic; league: League; facts: { name: string; value: ReactNode }[] }) {
  const { t } = useAppLang();
  const [back, setBack] = useState(false);
  if (a.bib == null) return null;
  return (
    <section>
      <button type="button" onClick={() => setBack((v) => !v)} aria-pressed={back} aria-label={fmt(t.soc.flip, { name: a.username })}
        className="block w-full rounded-3xl text-left [perspective:1200px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        <div className={cn("relative transition-transform duration-700 [transform-style:preserve-3d] motion-reduce:transition-none", back && "[transform:rotateY(180deg)]")}>
          <div className="[backface-visibility:hidden]"><Bib number={a.bib} username={a.username} discipline={a.discipline ?? "run"} league={league} /></div>
          <div className="absolute inset-0 [backface-visibility:hidden] [container-type:inline-size] [transform:rotateY(180deg)]" aria-hidden={!back}>
            <div className="flex h-full flex-col justify-between overflow-hidden rounded-[7cqw] bg-[#0b0b0f] p-[5cqw] text-white shadow-[0_20px_44px_-22px_rgb(0_0_0/0.4)]">
              <div className="flex items-center justify-between gap-3">
                <span className={caps}>{t.soc.card}</span>
                <span className="font-display text-[8cqw] leading-none" style={{ color: leagueColorVar(league) }}>#{a.bib}</span>
              </div>
              <div>
                <p className="truncate font-display text-[10cqw] uppercase leading-none">{a.username}</p>
                <div className="mt-[3cqw] flex gap-[1.2cqw]" aria-hidden>
                  {LEAGUES.map((l) => <span key={l} className={cn("h-[1.6cqw] flex-1 rounded-full", l !== league && "opacity-25")} style={{ background: leagueColorVar(l) }} />)}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-[4cqw] gap-y-[3cqw]">
                {facts.map((f) => (
                  <div key={f.name}><dt className="text-xs text-white/70">{f.name}</dt><dd className="text-[5.5cqw] font-semibold leading-tight">{f.value}</dd></div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </button>
      <p className={cn(caps, "mt-3 flex items-center justify-center gap-1.5 text-muted-foreground")}><RotateCw className="size-3.5" aria-hidden />{t.soc.flipHint}</p>
    </section>
  );
}

/** A handful of league-coloured dots flying off the follow button: the small party of a new follow. */
function Burst({ run }: { run: number }) {
  if (!run || still()) return null;
  return (
    <span key={run} className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
      {Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2, far = 46 + (i % 3) * 16;
        return <span key={i} className="absolute size-2.5 rounded-full" style={{ background: `var(--league-${LEAGUES[i % LEAGUES.length]})`, animation: "peaq-burst 800ms ease-out forwards", "--dx": `${Math.cos(angle) * far}px`, "--dy": `${Math.sin(angle) * far}px` } as CSSProperties} />;
      })}
    </span>
  );
}

/**
 * Another athlete's profile. Unlike one's own Profile on purpose, and made to play with: the mountain with the two
 * climbers at the height of their ratings (touch a league to light it up), a follow button that celebrates, the bib to
 * turn over. `mine` = the ratings of who is looking.
 */
export function AthleteScreen({ athlete: a, isMe, busy, error, mine, onToggle, onReport, onBlock }: {
  athlete: AthletePublic; isMe: boolean; busy?: boolean; error?: boolean; mine?: Partial<Record<Sport, number>> | undefined;
  onToggle: () => void; onReport: () => Promise<void>; onBlock: () => Promise<void>;
}) {
  const { t } = useAppLang();
  const [menu, setMenu] = useState(false);
  const [reported, setReported] = useState(false);
  const [picked, setPicked] = useState<League | null>(null);
  // The page only says that following failed (`error`); why is in the failed request itself, the last one that went
  // wrong. Who switched off new followers gets a clear answer: "try again" would never work.
  const failure = useMutationState({ filters: { status: "error" }, select: (m) => m.state.error }).at(-1);
  const refused = !!error && String((failure as { message?: unknown } | null | undefined)?.message ?? "").includes("not_accepting");

  const sports = (["run", "bike"] as const).filter((s) => a.ratings[s]);
  // Open on a sport the two have in common, when there is one: that is where the comparison is.
  const [sport, setSport] = useState<Sport>(() => sports.find((s) => mine?.[s] != null) ?? sports[0] ?? "run");
  const them = a.ratings[sport], me = isMe ? undefined : mine?.[sport];
  const league = them?.league ?? a.league ?? "collina";
  const next = nextLeague(league);
  const diff = them && me != null ? me - them.rating : null;
  const points = (n: number) => (n === 1 ? t.soc.pt1 : fmt(t.soc.ptN, { n }));
  const nextXp = xpForNextStage(a.level), stageXp = xpInStage(a.level, a.xp);

  // A new follow gets its little party; it starts only when the answer has arrived.
  const [party, setParty] = useState(0);
  const was = useRef(a.following);
  useEffect(() => { if (a.following && !was.current) setParty((n) => n + 1); was.current = a.following; }, [a.following]);

  const round = "flex size-11 items-center justify-center rounded-full bg-white/85 text-black shadow-[0_3px_8px_rgba(0,0,0,0.16)] backdrop-blur hover:bg-white focus-visible:outline-2 focus-visible:outline-ring";
  const shown = picked ?? league;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <div className="relative">
        <MountainScene name={a.username} them={them} me={me} league={picked} onPick={(l) => setPicked((v) => (v === l ? null : l))} />
        <div className="pt-safe absolute inset-x-0 top-0 flex items-start justify-between px-4">
          <button type="button" onClick={() => window.history.back()} aria-label={t.common.back} className={round}><ChevronLeft className="size-6" aria-hidden /></button>
          {!isMe && <button type="button" onClick={() => setMenu(true)} aria-label={t.soc.menu} className={round}><MoreHorizontal className="size-6" aria-hidden /></button>}
        </div>
        {/* What the touched league is; before any touch, an invitation to try. */}
        <p className="pointer-events-none absolute left-4 top-[4.75rem] flex h-8 items-center gap-2 rounded-full bg-white/85 px-3 text-xs font-semibold text-black shadow-[0_3px_8px_rgba(0,0,0,0.12)] backdrop-blur" aria-live="polite">
          <span className="size-2.5 rounded-full" style={{ background: leagueColorVar(shown) }} aria-hidden />
          {picked ? `${t.leagues[picked]} · ${leagueRange(picked)}` : t.soc.tapMountain}
        </p>
      </div>

      <div className="relative -mt-7 space-y-4 rounded-t-[1.75rem] bg-background px-4 pb-8 pt-5">
        <div className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <h1 className="font-display truncate text-[2.25rem] uppercase leading-none">{a.username}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {a.city && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{a.city}</span>}
              {a.discipline && <span>{t.disc[a.discipline]}</span>}
            </p>
          </div>
          {!isMe && (
            <span className="relative shrink-0">
              <button type="button" onClick={onToggle} disabled={busy} aria-pressed={a.following}
                className={cn("relative flex min-h-11 items-center gap-1.5 rounded-full px-5 text-sm font-semibold transition-[transform,background-color,color] duration-200 active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  a.following ? "border border-foreground bg-background" : "bg-primary text-primary-foreground")}>
                {a.following && <Check className="size-4" aria-hidden />}{a.following ? t.soc.followingBtn : t.soc.follow}
              </button>
              <Burst run={party} />
            </span>
          )}
        </div>

        {(error || reported) && <Notice tone={error ? "error" : "success"}>{refused ? t.soc.notAccepting : error ? t.soc.actionError : t.soc.reported}</Notice>}
        {sports.length > 1 && <Segmented label={t.rank.sport} value={sport} onChange={(s) => { setSport(s); setPicked(null); }} options={sports.map((s) => ({ value: s, label: t.ev[s] }))} />}

        {them && (
          <section className="overflow-hidden rounded-3xl" style={{ background: leagueColorVar(them.league), color: leagueInk(them.league) }}>
            <div className="flex items-end justify-between gap-3 px-5 pt-5">
              <div>
                <h2 className={caps}>{sport === "run" ? t.app.runRating : t.app.bikeRating}</h2>
                <p className="font-display mt-1 text-[5rem] leading-[0.85] tabular-nums"><CountUp value={them.rating} /></p>
              </div>
              <p className="pb-1 text-right"><span className="block text-lg font-bold leading-tight">{t.leagues[them.league]}</span><span className="text-sm opacity-80">{next ? fmt(t.rank.toNext, { n: Math.max(0, LEAGUE_FLOOR[next] - them.rating), league: t.leagues[next] }) : t.soc.topLeague}</span></p>
            </div>
            {/* The comparison, in the words of the mountain: who is higher, and by how much. */}
            {diff != null ? (
              <p className="mt-4 bg-black/10 px-5 py-3.5 font-semibold">
                {diff > 0 ? fmt(t.soc.ahead, { p: points(diff), name: a.username }) : diff < 0 ? fmt(t.soc.behind, { p: points(-diff), name: a.username }) : t.soc.same}
                {diff < 0 && <span className="block text-sm font-normal opacity-85">{fmt(t.rank.toPass, { n: -diff + 1, name: a.username })}</span>}
              </p>
            ) : <div className="pb-5" />}
          </section>
        )}

        <dl className="grid grid-cols-3 gap-2 text-center">
          {[{ n: a.racesDone, label: t.soc.races }, { n: a.followers, label: t.soc.followers }, { n: a.followingCount, label: t.soc.following }].map(({ n, label }) => (
            <div key={label} className="rounded-2xl bg-muted px-2 py-3">
              <dd className="font-display text-3xl leading-none tabular-nums"><CountUp value={n} /></dd>
              <dt className="mt-1.5 text-xs text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>

        <FlipBib athlete={a} league={league} facts={[
          ...sports.map((s) => ({ name: s === "run" ? t.app.runRating : t.app.bikeRating, value: `${a.ratings[s]!.rating} · ${t.leagues[a.ratings[s]!.league]}` })),
          { name: t.app.level, value: a.level }, { name: t.soc.races, value: a.racesDone },
        ]} />

        <section className="flex items-center gap-4 rounded-3xl border p-5">
          <span className="relative flex size-16 shrink-0 items-center justify-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden>
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--muted)" strokeWidth="4" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(stageXp > 0 ? 3 : 0, Math.min(100, (stageXp / nextXp) * 100))} 100`} />
            </svg>
            <span className="font-display text-2xl leading-none">{a.level}</span>
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight">{t.app.level} {a.level}</h2>
            <p className="text-sm tabular-nums text-muted-foreground" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>{stageXp} / {nextXp} {t.app.xp}</p>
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
