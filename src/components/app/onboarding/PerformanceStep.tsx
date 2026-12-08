import { useState } from "react";
import { Body, BottomBar, Notice, PrimaryButton, Title } from "../ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { athleteService } from "@/lib/app/athlete";
import { leagueFor, PROVISIONAL_BASELINE, WEEKLY_BANDS, weeklyLabel, type WeeklyBand } from "@/lib/app/rating";
import { readPerf, startEstimate, type PerfInput } from "@/lib/app/validation";
import { cn } from "@/lib/utils";
import { useOb } from "./context";

// Sizes and colours of Figma A9b: the time and the W/kg at 30 px on the same row as their pills (the pills go under
// them on a narrow phone), white pills with a grey border and the chosen one black. Pills stay 44 px high to be tapped.
const box = "rounded-[1.75rem] border-[1.5px] p-5 transition-colors";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const big = "min-w-0 border-b-2 border-transparent bg-transparent pb-1 text-[1.875rem] font-light tabular-nums leading-none outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground";
const row = "mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2";
const pill = (on: boolean) => cn("min-h-11 rounded-full border-[1.5px] px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "border-foreground bg-foreground text-background" : "border-border bg-background");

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
  const dash = "pb-1 text-[1.875rem] font-light leading-none";
  const noTime = !value.runMin && !value.runSec;
  return (
    <>
      {showRun && (
        <section className={cn(box, runErr && "border-destructive")}>
          <h2 id="run-label" className={cap}>{runUnknown ? t.ob.perf.runLabelAny : fmt(t.ob.perf.runLabel, { km })}</h2>
          <div className={row}>
            {runUnknown ? <p className={dash} aria-hidden>— : —</p> : (
              <div role="group" aria-labelledby="run-label" className="flex items-baseline gap-1.5">
                <input id="run-min" inputMode="numeric" placeholder={t.ob.perf.min.toLowerCase()} aria-label={t.ob.perf.min} maxLength={3} value={value.runMin ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
                  onChange={(e) => onChange({ runMin: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-14 text-right")} />
                <span className={cn("text-[1.875rem] font-light leading-none", noTime && "text-muted-foreground")} aria-hidden>:</span>
                <input id="run-sec" inputMode="numeric" placeholder={t.ob.perf.sec.toLowerCase()} aria-label={t.ob.perf.sec} maxLength={2} value={value.runSec ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
                  onChange={(e) => onChange({ runSec: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-14")} />
              </div>
            )}
            <div role="radiogroup" aria-label={t.ob.perf.distance} className="flex flex-wrap gap-2">
              {([5, 10] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={!runUnknown && km === k} onClick={() => onChange({ runKm: k, runUnknown: false })} className={pill(!runUnknown && km === k)}>{k} km</button>)}
              <button type="button" role="radio" aria-checked={runUnknown} onClick={() => onChange({ runUnknown: true })} className={pill(runUnknown)}>{t.acc.dontKnow}</button>
            </div>
          </div>
          {runUnknown && <WeeklyBands sport="run" value={runBand} onChange={(b) => onChange({ runBand: b })} />}
          {runErr && <p id="run-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errRun}</p>}
        </section>
      )}
      {showBike && (
        <section className={cn(box, bikeErr && "border-destructive")}>
          <h2 className={cap}><label htmlFor="wkg">{t.ob.perf.bikeLabel}</label></h2>
          <div className={row}>
            {bikeUnknown ? <p className={dash} aria-hidden>—</p>
              : <input id="wkg" inputMode="decimal" placeholder="W/kg" maxLength={4} value={value.wkg ?? ""} aria-invalid={bikeErr || undefined} aria-describedby={bikeErr ? "wkg-err" : undefined}
                  onChange={(e) => onChange({ wkg: e.target.value.replace(/[^0-9.,]/g, "") })} className={cn(big, "block w-24")} />}
            <div role="radiogroup" aria-label={t.ob.perf.bikeLabel} className="flex flex-wrap gap-2">
              <button type="button" role="radio" aria-checked={!bikeUnknown} onClick={() => onChange({ bikeUnknown: false })} className={pill(!bikeUnknown)}>W/kg</button>
              <button type="button" role="radio" aria-checked={bikeUnknown} onClick={() => onChange({ bikeUnknown: true })} className={pill(bikeUnknown)}>{t.acc.dontKnow}</button>
            </div>
          </div>
          {bikeUnknown && <WeeklyBands sport="bike" value={bikeBand} onChange={(b) => onChange({ bikeBand: b })} />}
          {bikeErr && <p id="wkg-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errBike}</p>}
        </section>
      )}
    </>
  );
}

/**
 * «Parti da» (Figma A9b): the start rating and league that what is on screen gives, for each sport shown. An estimate: the database decides.
 * `skipNote` (the sign-up, which has «Salta per ora»): while nothing is typed or chosen the box says where skipping starts, as Figma A9b «vuoto».
 */
export function StartEstimate({ value, showRun, showBike, skipNote }: { value: PerfInput; showRun: boolean; showBike: boolean; skipNote?: boolean }) {
  const { t } = useAppLang();
  const sports = [...(showRun ? (["run"] as const) : []), ...(showBike ? (["bike"] as const) : [])];
  const p = readPerf(value, showRun, showBike);
  const empty = skipNote && !p.runEntered && !p.bikeEntered && !p.runUnknown && !p.bikeUnknown;
  return (
    <section className="rounded-[1.75rem] bg-muted p-5" aria-live="polite">
      {empty ? <p className="text-[0.9375rem] text-foreground">{fmt(t.ob.perf.provisional, { r: PROVISIONAL_BASELINE.rating, league: t.leagues[PROVISIONAL_BASELINE.league] })}</p> : (
        <>
          <h2 className={cap}>{t.ob.perf.startFrom}</h2>
          <p className="mt-1 flex flex-wrap justify-between gap-x-6 gap-y-1 text-xl font-medium">
            {sports.map((s) => { const r = startEstimate(value, s); return <span key={s}>{t.ev[s]} {r} · {t.leagues[leagueFor(r)]}</span>; })}
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">{t.ob.perf.startNote}</p>
        </>
      )}
    </section>
  );
}

export function PerformanceStep() {
  const { t } = useAppLang();
  const { data, draft, setDraft, goTo, refresh } = useOb();
  const d = data.profile?.discipline ?? "both";
  const showRun = d !== "bike", showBike = d !== "run";
  const { km, totalSec, wkgNum, runEntered, runErr, bikeEntered, bikeErr, runBand, bikeBand, runUnknown, bikeUnknown } = readPerf(draft, showRun, showBike);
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
          <StartEstimate value={draft} showRun={showRun} showBike={showBike} skipNote />
          {/* Figma A9b: with «Non lo so» the start is an estimate; otherwise «Sii sincero», said for the W/kg when there is only the bike. */}
          {runUnknown || bikeUnknown ? <p className="px-5 text-sm text-muted-foreground">{t.ob.perf.estimate}</p>
            : <p className="px-5 text-sm text-muted-foreground"><strong className="block text-[1.0625rem] font-medium text-foreground">{t.ob.perf.honest}</strong>{showRun ? t.ob.perf.integrity : t.ob.perf.integrityBike}</p>}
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
