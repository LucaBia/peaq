import { useState } from "react";
import { Body, BottomBar, Notice, PrimaryButton, Title } from "../ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { athleteService } from "@/lib/app/athlete";
import { leagueFor, WEEKLY_BANDS, weeklyLabel, type WeeklyBand } from "@/lib/app/rating";
import { readPerf, startEstimate, type PerfInput } from "@/lib/app/validation";
import { cn } from "@/lib/utils";
import { useOb } from "./context";

const box = "rounded-[1.75rem] border-[1.5px] p-5 transition-colors";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const big = "min-w-0 border-b-2 border-transparent bg-transparent pb-1 text-5xl font-light tabular-nums leading-none outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground";
const pill = (on: boolean) => cn("min-h-11 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "bg-foreground text-background" : "bg-muted");

/** «Non lo so» (Figma A9b): how many km a week, in four bands. Tapping the chosen band again takes the answer away. */
function WeeklyBands({ sport, value, onChange }: { sport: "run" | "bike"; value: WeeklyBand | null; onChange: (b: WeeklyBand | undefined) => void }) {
  const { t } = useAppLang();
  return (
    <div className="mt-5">
      <h3 id={`weekly-${sport}`} className={cap}>{sport === "run" ? t.ob.perf.weeklyRun : t.ob.perf.weeklyBike}</h3>
      <div role="group" aria-labelledby={`weekly-${sport}`} className="mt-2 flex flex-wrap gap-2">
        {WEEKLY_BANDS.map((b) => <button key={b} type="button" aria-pressed={value === b} onClick={() => onChange(value === b ? undefined : b)} className={cn(pill(value === b), "px-4")}>{weeklyLabel(sport, b)}</button>)}
      </div>
    </div>
  );
}

/** The time and W/kg cards of the sign-up, also shown when a sport is added later (Impostazioni › Sport). Each card has its «Non lo so». */
export function PerfFields({ value, onChange, showRun, showBike }: { value: PerfInput; onChange: (patch: Partial<PerfInput>) => void; showRun: boolean; showBike: boolean }) {
  const { t } = useAppLang();
  const { km, runErr, bikeErr, runUnknown, bikeUnknown, runBand, bikeBand } = readPerf(value, showRun, showBike);
  const dash = "text-5xl font-light leading-none text-muted-foreground";
  return (
    <>
      {showRun && (
        <section className={cn(box, runErr && "border-destructive")}>
          <h2 className={cap}>{runUnknown ? t.ob.perf.runLabelAny : fmt(t.ob.perf.runLabel, { km })}</h2>
          {runUnknown ? <p className={cn(dash, "mt-3 pb-1")} aria-hidden>— : —</p> : (
            <div className="mt-3 flex items-baseline gap-2">
              <input id="run-min" inputMode="numeric" placeholder={t.ob.perf.min.toLowerCase()} aria-label={t.ob.perf.min} maxLength={3} value={value.runMin ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
                onChange={(e) => onChange({ runMin: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-[5.5rem] text-right")} />
              <span className="text-5xl font-light leading-none" aria-hidden>:</span>
              <input id="run-sec" inputMode="numeric" placeholder={t.ob.perf.sec.toLowerCase()} aria-label={t.ob.perf.sec} maxLength={2} value={value.runSec ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
                onChange={(e) => onChange({ runSec: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-[5.5rem]")} />
            </div>
          )}
          <div role="radiogroup" aria-label={t.ob.perf.distance} className="mt-4 flex flex-wrap gap-2">
            {([5, 10] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={!runUnknown && km === k} onClick={() => onChange({ runKm: k, runUnknown: false })} className={pill(!runUnknown && km === k)}>{k} km</button>)}
            <button type="button" role="radio" aria-checked={runUnknown} onClick={() => onChange({ runUnknown: true })} className={pill(runUnknown)}>{t.acc.dontKnow}</button>
          </div>
          {runUnknown && <WeeklyBands sport="run" value={runBand} onChange={(b) => onChange({ runBand: b })} />}
          {runErr && <p id="run-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errRun}</p>}
        </section>
      )}
      {showBike && (
        <section className={cn(box, bikeErr && "border-destructive")}>
          <h2 className={cap}><label htmlFor="wkg">{t.ob.perf.bikeLabel}</label></h2>
          {bikeUnknown ? <p className={cn(dash, "mt-3 pb-1")} aria-hidden>—</p>
            : <input id="wkg" inputMode="decimal" placeholder="0,0" maxLength={4} value={value.wkg ?? ""} aria-invalid={bikeErr || undefined} aria-describedby={bikeErr ? "wkg-err" : undefined}
                onChange={(e) => onChange({ wkg: e.target.value.replace(/[^0-9.,]/g, "") })} className={cn(big, "mt-3 block w-28")} />}
          <div role="radiogroup" aria-label={t.ob.perf.bikeLabel} className="mt-4 flex flex-wrap gap-2">
            <button type="button" role="radio" aria-checked={!bikeUnknown} onClick={() => onChange({ bikeUnknown: false })} className={pill(!bikeUnknown)}>W/kg</button>
            <button type="button" role="radio" aria-checked={bikeUnknown} onClick={() => onChange({ bikeUnknown: true })} className={pill(bikeUnknown)}>{t.acc.dontKnow}</button>
          </div>
          {bikeUnknown && <WeeklyBands sport="bike" value={bikeBand} onChange={(b) => onChange({ bikeBand: b })} />}
          {bikeErr && <p id="wkg-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errBike}</p>}
        </section>
      )}
    </>
  );
}

/** «Parti da» (Figma A9b): the start rating and league that what is on screen gives, for each sport shown. An estimate: the database decides. */
export function StartEstimate({ value, showRun, showBike }: { value: PerfInput; showRun: boolean; showBike: boolean }) {
  const { t } = useAppLang();
  const sports = [...(showRun ? (["run"] as const) : []), ...(showBike ? (["bike"] as const) : [])];
  return (
    <section className="rounded-[1.75rem] bg-muted p-5" aria-live="polite">
      <h2 className={cap}>{t.ob.perf.startFrom}</h2>
      <p className="mt-1 flex flex-wrap justify-between gap-x-6 gap-y-1 text-xl">
        {sports.map((s) => { const r = startEstimate(value, s); return <span key={s}>{t.ev[s]} {r} · {t.leagues[leagueFor(r)]}</span>; })}
      </p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">{t.ob.perf.startNote}</p>
    </section>
  );
}

export function PerformanceStep() {
  const { t } = useAppLang();
  const { data, draft, setDraft, goTo, refresh } = useOb();
  const d = data.profile?.discipline ?? "both";
  const showRun = d !== "bike", showBike = d !== "run";
  const { km, totalSec, wkgNum, runEntered, runErr, bikeEntered, bikeErr, runBand, bikeBand } = readPerf(draft, showRun, showBike);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(false);

  // What was saved before (the athlete came back to this step) still sets the start rating until it is cleared.
  const savedRunBand = data.perf?.run_weekly_band ?? null, savedBikeBand = data.perf?.bike_weekly_band ?? null;
  const saved = !!data.perf && (data.perf.run_time_seconds != null || data.perf.bike_wkg != null || savedRunBand != null || savedBikeBand != null);
  // After saving, the database has moved rating and league: read them again, so the bib that follows has the right colour.
  // The weekly bands go to their own function (docs/sql/23), called only when they change.
  async function send(run: boolean, bike: boolean, bands: { run: WeeklyBand | null; bike: WeeklyBand | null }) {
    setSaving(true); setErr(false);
    try {
      await athleteService.savePerformance(run ? km : null, run ? totalSec : null, bike ? wkgNum : null);
      if (bands.run !== savedRunBand || bands.bike !== savedBikeBand) await athleteService.saveWeeklyVolume(bands.run, bands.bike);
      await refresh(); await goTo(5);
    } catch { setErr(true); } finally { setSaving(false); }
  }
  async function save() {
    if (runErr || bikeErr) return;
    if (!runEntered && !bikeEntered && !runBand && !bikeBand) return saved ? send(false, false, { run: null, bike: null }) : goTo(5);
    await send(runEntered, bikeEntered, { run: runBand, bike: bikeBand });
  }
  // Skipping means starting from the baseline, as the step says: what was typed or chosen goes, and so does what was saved before.
  async function skip() {
    setDraft({ runMin: "", runSec: "", wkg: "", runUnknown: false, runBand: undefined, bikeUnknown: false, bikeBand: undefined });
    if (saved) await send(false, false, { run: null, bike: null }); else await goTo(5);
  }

  return (
    <>
      <Body>
        <Title sub={t.ob.perf.sub}>{t.ob.perf.title}</Title>
        <div className="space-y-4">
          <PerfFields value={draft} onChange={setDraft} showRun={showRun} showBike={showBike} />
          <StartEstimate value={draft} showRun={showRun} showBike={showBike} />
          <p className="px-1 text-[0.9375rem] text-muted-foreground"><strong className="block text-base text-foreground">{t.ob.perf.honest}</strong>{t.ob.perf.integrity}</p>
          {err && <Notice tone="error">{t.common.networkError}</Notice>}
        </div>
      </Body>
      <BottomBar>
        <PrimaryButton onClick={save} loading={saving} disabled={runErr || bikeErr}>{runErr ? t.ob.perf.needRun : bikeErr ? t.ob.perf.needBike : t.common.continue}</PrimaryButton>
        <PrimaryButton variant="ghost" onClick={skip} disabled={saving}>{t.ob.skip}</PrimaryButton>
      </BottomBar>
    </>
  );
}
