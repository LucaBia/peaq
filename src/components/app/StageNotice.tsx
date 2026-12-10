import { fmt, useAppLang } from "@/lib/app/i18n";
import { xpForNextStage, xpInStage } from "@/lib/app/rating";
import { LeagueBars, PrimaryButton } from "./ui";

/**
 * «Nuova Tappa» (Figma N · B7): shown once on the Profile when the athlete has reached a new Stage (notification
 * 'new_stage', docs/sql/23). `stage` is the Stage of the notice; the XP bar is there only while it is still the
 * athlete's Stage (`level`), the prize only when that Stage unlocks one.
 */
export function StageNoticeScreen({ stage, level, xp, earned, race, busy, onDone }: { stage: number; level: number; xp: number; earned?: number | undefined; race?: string | undefined; busy?: boolean; onDone: () => void }) {
  const { t } = useAppLang();
  const prize = t.guide.stage.prizes.find((p) => p.s === stage);
  const prizeLine = prize ? t.guide.stage.prizeText[stage] : undefined;
  const nextXp = xpForNextStage(level), stageXp = xpInStage(level, xp);
  return (
    <main className="flex flex-1 flex-col animate-in fade-in zoom-in-95 duration-500 motion-reduce:animate-none">
      <div className="pt-safe flex flex-1 flex-col items-center px-page pt-16 text-center">
        <LeagueBars className="mb-6" />
        <p className="text-body uppercase tracking-label text-muted-foreground">{t.prof.stageNew}</p>
        <h1 className="mt-1 text-[clamp(3.5rem,19vw,5.25rem)] font-light leading-none">{t.app.level} {stage}</h1>
        {/* «+252 XP da Night 10K» (docs/sql/37): only when the Stage came from a race; without the race, the XP alone. */}
        {earned ? <p className="mt-3 text-card-title font-medium tabular-nums">{race ? fmt(t.prof.stageEarned, { xp: earned, race }) : fmt(t.prof.stageEarnedAny, { xp: earned })}</p> : null}
        {stage === level && (
          <div className="mt-10 w-full max-w-[20.5rem]">
            <div className="h-2.5 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
              <div className="h-2.5 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
            </div>
            <p className="mt-2.5 text-body-sm tabular-nums text-muted-foreground">{fmt(t.prof.stageToNext, { xp: stageXp, need: nextXp, s: level + 1 })}</p>
          </div>
        )}
        {prize && (
          <section className="mt-10 w-full rounded-card border p-5 text-left">
            <h2 className="text-note uppercase tracking-label text-muted-foreground">{t.prof.stageUnlocked}</h2>
            <p className="mt-1 text-section-title font-medium leading-tight">{prize.t}</p>
            {prizeLine && <p className="mt-1.5 text-body text-muted-foreground">{prizeLine}</p>}
          </section>
        )}
      </div>
      <div className="pb-safe px-page pt-6"><PrimaryButton onClick={onDone} loading={!!busy}>{t.prof.stageCta}</PrimaryButton></div>
    </main>
  );
}
