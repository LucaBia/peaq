import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Bib } from "./Bib";
import { LeagueScale } from "./Guides";
import { BottomBar, PrimaryButton, iconBtnCls } from "./ui";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { leagueColorVar, leagueInk, PROVISIONAL_BASELINE, type League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";

const SLIDES = 6;
const cap = "text-label font-semibold";

/** `away`: a slide not on screen, hidden from screen readers so they read only the page shown. */
function Slide({ title, items, visual, away }: { title: string; items: ReactNode[]; visual: ReactNode; away: boolean }) {
  return (
    <section aria-hidden={away || undefined} className="flex w-full shrink-0 snap-center flex-col px-sheet pt-2">
      <div className="flex h-64 items-center justify-center rounded-sheet bg-muted p-5">{visual}</div>
      <h2 className="mt-7 whitespace-pre-line text-[clamp(1.875rem,8.4vw,2.125rem)] font-bold leading-[1.12] tracking-tight">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-card-title">
        {items.map((x, k) => <li key={k} className="flex gap-3"><span className="mt-[0.5625rem] size-2 shrink-0 rounded-full bg-primary" aria-hidden /><span>{x}</span></li>)}
      </ul>
    </section>
  );
}

/**
 * "How PEAQ works" in six slides (Figma A15). Used at the end of the onboarding and from Help (`fromHelp`, Figma B4.12:
 * «Chiudi» at the top and «Fatto» on the last slide instead of «Salta» and «Avanti»).
 */
export function Tutorial({ bib, username, discipline, rating = PROVISIONAL_BASELINE.rating, league = PROVISIONAL_BASELINE.league, onDone, onSkip, fromHelp }: {
  bib: number; username: string; discipline: "run" | "bike" | "both"; rating?: number | undefined; league?: League | undefined; onDone: () => void; onSkip: () => void; fromHelp?: boolean;
}) {
  const { t, lang } = useAppLang();
  const s = t.ob.intro;
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  // A slide comes in sliding, unless the phone asks for less motion.
  const still = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const go = (n: number) => ref.current?.scrollTo({ left: n * ref.current.clientWidth, behavior: still() ? "auto" : "smooth" });
  const last = i === SLIDES - 1;
  const mini = "rounded-box bg-background p-2.5 shadow-raised";
  const bar = "h-1.5 rounded-full bg-border";

  // One h1 for the page (the slide titles are h2) and a main landmark, as on the other pages.
  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">{s.label}</h1>
      <div className="grid grid-cols-3 items-center px-4">
        <div>{i > 0 && <button type="button" onClick={() => go(i - 1)} aria-label={t.common.back} className={iconBtnCls}><ChevronLeft className="size-6" /></button>}</div>
        {/* Read again when the slide changes, so a screen reader hears where it is. */}
        <p className="text-center text-body-sm tabular-nums text-muted-foreground" aria-live="polite">{fmt(s.count, { n: i + 1, t: SLIDES })}</p>
        <button type="button" onClick={onSkip} className="min-h-tap justify-self-end px-2 text-body font-medium text-muted-foreground hover:text-foreground">{fromHelp ? t.common.close : t.common.skip}</button>
      </div>
      <div ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} role="region" aria-roledescription={s.carousel} aria-label={s.label}
        className="flex flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Slide away={i !== 0} title={CLUBS_OPEN ? s.s1.t4 : s.s1.t} items={[[s.s1.profile, s.s1.profileD], [s.s1.events, s.s1.eventsD], [s.s1.rankings, s.s1.rankingsD], ...(CLUBS_OPEN ? [[s.s1.clubs, s.s1.clubsD]] : [])].map(([b, d]) => <span key={b}><strong>{b}:</strong> {d}</span>)} visual={
          <div className={cn("grid w-full gap-2", CLUBS_OPEN ? "grid-cols-4" : "grid-cols-3")}>
            <div className={cn(mini, "space-y-2")}>
              <div className="flex h-12 items-center justify-center rounded-mark font-display text-lead" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{bib}</div>
              <div className={bar}><div className="h-1.5 w-3/5 rounded-full bg-foreground" /></div><div className={cn(bar, "w-2/3")} />
              <p className={cn(cap, "pt-1 text-center")}>{s.s1.profile}</p>
            </div>
            <div className={cn(mini, "space-y-2")}>
              {[0, 1, 2].map((k) => <div key={k} className="flex h-[1.125rem] items-center gap-1.5 rounded-mark bg-muted px-1.5"><span className="size-1.5 rounded-full bg-primary" /><span className={cn(bar, "flex-1")} /></div>)}
              <p className={cn(cap, "pt-1 text-center")}>{s.s1.events}</p>
            </div>
            <div className={cn(mini, "space-y-2")}>
              {[1, 2, 3, 4].map((k) => <div key={k} className="flex h-3 items-center gap-1.5"><span className="w-2 text-label leading-none text-muted-foreground">{k}</span><span className={cn("h-1.5 flex-1 rounded-full", k === 3 ? "" : "bg-border")} style={k === 3 ? { background: leagueColorVar(league) } : undefined} /></div>)}
              <p className={cn(cap, "pt-1 text-center")}>{s.s1.rankings}</p>
            </div>
            {CLUBS_OPEN && (
              <div className={cn(mini, "space-y-2")}>
                <div className="h-6 rounded-mark bg-primary" />
                {[0, 1].map((k) => <div key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-muted-foreground/40" /><span className={cn(bar, "flex-1")} /></div>)}
                <p className={cn(cap, "pt-1 text-center")}>{s.s1.clubs}</p>
              </div>
            )}
          </div>} />
        <Slide away={i !== 1} title={s.s2.t} items={s.s2.items} visual={<div className="w-full max-w-64"><Bib number={bib} username={username} discipline={discipline} league={league} /></div>} />
        <Slide away={i !== 2} title={s.s3.t} items={s.s3.items} visual={
          <div className="flex w-full flex-col justify-between self-stretch">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-body-sm text-muted-foreground">{discipline === "bike" ? t.app.bikeRating : t.app.runRating}</p><p className="text-5xl font-light leading-none tabular-nums">{rating}</p></div>
              <span className="rounded-full px-4 py-2 text-body-sm font-semibold" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{t.leagues[league]}</span>
            </div>
            <LeagueScale you={league} />
          </div>} />
        {/* Colours of Figma A15 4: the Tappa you are at in ink, the next one in blue, the others grey. */}
        <Slide away={i !== 3} title={s.s4.t} items={s.s4.items} visual={
          <div className="flex w-full flex-col justify-between self-stretch">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-body-sm text-muted-foreground">{s.s4.yours}</p><p className="text-5xl font-light leading-none">1</p></div>
              <span className="rounded-full bg-foreground px-4 py-2 text-body-sm font-semibold tabular-nums text-background">0 / 200 XP</span>
            </div>
            <div>
              <p className="mb-2 text-body-sm font-semibold text-primary">{s.s4.bonus}</p>
              <ol className="grid grid-cols-5 gap-1 text-center">
                {s.s4.steps.map((x, k) => (
                  <li key={x.s}>
                    <span className={cn("mx-auto flex size-9 items-center justify-center rounded-full border-2 text-body font-semibold", k === 0 ? "border-ink bg-ink text-white" : k === 1 ? "border-primary bg-background text-primary" : "border-border bg-background text-muted-foreground")}>{x.s}</span>
                    <span className={cn("mt-1 block text-label leading-tight", k === 0 && "font-semibold text-ink")}>{x.t}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>} />
        <Slide away={i !== 4} title={s.s5.t} items={s.s5.items} visual={
          <div className="w-full space-y-2.5">
            <div className="rounded-box bg-background p-3.5 shadow-raised">
              <div className="flex items-center justify-between gap-3">
                <div><p className="font-semibold">{s.s5.event}</p><p className="text-note text-muted-foreground">{s.s5.when}</p></div>
                <span className="rounded-full bg-primary px-3 py-1.5 text-note font-semibold text-primary-foreground">{s.s5.register}</span>
              </div>
            </div>
            <div className="rounded-box bg-background p-3.5 shadow-raised">
              <p className={cn(cap, "uppercase tracking-label text-muted-foreground")}>{s.s5.lobby}</p>
              <div className="mt-2 grid grid-cols-4 gap-1 text-center text-note font-medium">{s.s5.tabs.map((x) => <span key={x} className="rounded-full border py-1">{x}</span>)}</div>
              <div className="mt-2.5 rounded-full py-1.5 text-center text-note font-semibold" style={{ background: leagueColorVar("collina"), color: leagueInk("collina") }}>{s.s5.go}</div>
            </div>
            <p className="rounded-full bg-primary py-3 text-center text-body-sm font-semibold text-primary-foreground">{s.s5.checkin}</p>
          </div>} />
        <Slide away={i !== 5} title={s.s6.t} items={s.s6.items} visual={
          <div className="w-full max-w-64 space-y-2">
            <div className="rounded-box p-4" style={{ background: "linear-gradient(135deg, #ffde6b, var(--color-gold))", color: "var(--color-gold-ink)" }}>
              <p className="text-note">{t.pilot.title}</p>
              <div className="mt-1 flex items-end gap-3"><span className="text-5xl font-light leading-none">{ordinal(1, lang)}</span><span><span className={cn(cap, "block uppercase tracking-label")}>{s.s6.first}</span><span className="block text-note">{s.s6.of}</span></span></div>
            </div>
            <div className="grid grid-cols-3 items-end gap-2 rounded-box bg-background p-3 pb-0 text-center shadow-raised">
              {([[2, "h-7", "var(--color-silver)"], [1, "h-11", "var(--color-gold)"], [3, "h-5", "var(--color-bronze)"]] as const).map(([n, h, c]) => <div key={n} className={cn(cap, "flex items-center justify-center rounded-t-mark text-gold-ink", h)} style={{ background: c }}>{n}</div>)}
            </div>
          </div>} />
      </div>
      <BottomBar>
        <div className="flex justify-center gap-2" aria-hidden>{Array.from({ length: SLIDES }, (_, k) => <span key={k} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-foreground" : "w-1.5 bg-border")} />)}</div>
        <PrimaryButton onClick={() => (last ? onDone() : go(i + 1))}>{last && fromHelp ? s.done : s.next}</PrimaryButton>
      </BottomBar>
    </main>
  );
}
