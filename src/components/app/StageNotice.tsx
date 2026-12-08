import { fmt, useAppLang } from "@/lib/app/i18n";
import { xpForNextStage, xpInStage } from "@/lib/app/rating";
import { LeagueBars, PrimaryButton } from "./ui";

/**
 * «Nuova Tappa» (Figma N · B7): shown once on the Profile when the athlete has reached a new Stage (notification
 * 'new_stage', docs/sql/23). `stage` is the Stage of the notice; the XP bar is there only while it is still the
 * athlete's Stage (`level`), the prize only when that Stage unlocks one.
 */
export function StageNoticeScreen({ stage, level, xp, busy, onDone }: { stage: number; level: number; xp: number; busy?: boolean; onDone: () => void }) {
  const { t } = useAppLang();
  const prize = t.guide.stage.prizes.find((p) => p.s === stage);
  const nextXp = xpForNextStage(level), stageXp = xpInStage(level, xp);
  return (
    <main className="flex flex-1 flex-col animate-in fade-in zoom-in-95 duration-500 motion-reduce:animate-none">
      <div className="pt-safe flex flex-1 flex-col items-center px-4 pt-16 text-center">
        <LeagueBars className="mb-6" />
        <p className="text-[0.9375rem] uppercase tracking-[0.08em] text-muted-foreground">{t.prof.stageNew}</p>
        <h1 className="mt-1 text-[clamp(3.5rem,19vw,5.25rem)] font-light leading-none">{t.app.level} {stage}</h1>
        {stage === level && (
          <div className="mt-10 w-full max-w-[20.5rem]">
            <div className="h-2.5 rounded-full bg-muted" role="progressbar" aria-valuenow={stageXp} aria-valuemax={nextXp} aria-label={t.app.xp}>
              <div className="h-2.5 min-w-1 rounded-full bg-foreground" style={{ width: `${Math.min(100, (stageXp / nextXp) * 100)}%` }} />
            </div>
            <p className="mt-2.5 text-sm tabular-nums text-muted-foreground">{fmt(t.prof.stageToNext, { xp: stageXp, need: nextXp, s: level + 1 })}</p>
          </div>
        )}
        {prize && (
          <section className="mt-10 w-full rounded-3xl border p-5 text-left">
            <h2 className="text-xs uppercase tracking-[0.08em] text-muted-foreground">{t.prof.stageUnlocked}</h2>
            <p className="mt-1 text-[1.375rem] font-medium leading-tight">{prize.t}</p>
          </section>
        )}
      </div>
      <div className="pb-safe px-4 pt-6"><PrimaryButton onClick={onDone} loading={!!busy}>{t.prof.stageCta}</PrimaryButton></div>
    </main>
  );
}
