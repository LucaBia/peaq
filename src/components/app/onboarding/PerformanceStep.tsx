import { useState } from "react";
import { Body, BottomBar, Notice, PrimaryButton, Title } from "../ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { athleteService } from "@/lib/app/athlete";
import { readPerf, type PerfInput } from "@/lib/app/validation";
import { cn } from "@/lib/utils";
import { useOb } from "./context";

const box = "rounded-[1.75rem] border-[1.5px] p-5 transition-colors";
const cap = "text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const big = "min-w-0 border-b-2 border-transparent bg-transparent pb-1 text-5xl font-light tabular-nums leading-none outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground";

/** The time and W/kg cards of the sign-up, also shown when a sport is added later (Impostazioni › Sport). */
export function PerfFields({ value, onChange, showRun, showBike }: { value: PerfInput; onChange: (patch: Partial<PerfInput>) => void; showRun: boolean; showBike: boolean }) {
  const { t } = useAppLang();
  const { km, runErr, bikeErr } = readPerf(value, showRun, showBike);
  return (
    <>
      {showRun && (
        <section className={cn(box, runErr && "border-destructive")}>
          <h2 className={cap}>{fmt(t.ob.perf.runLabel, { km })}</h2>
          <div className="mt-3 flex items-baseline gap-2">
            <input id="run-min" inputMode="numeric" placeholder={t.ob.perf.min.toLowerCase()} aria-label={t.ob.perf.min} maxLength={3} value={value.runMin ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
              onChange={(e) => onChange({ runMin: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-[5.5rem] text-right")} />
            <span className="text-5xl font-light leading-none" aria-hidden>:</span>
            <input id="run-sec" inputMode="numeric" placeholder={t.ob.perf.sec.toLowerCase()} aria-label={t.ob.perf.sec} maxLength={2} value={value.runSec ?? ""} aria-invalid={runErr || undefined} aria-describedby={runErr ? "run-err" : undefined}
              onChange={(e) => onChange({ runSec: e.target.value.replace(/\D/g, "") })} className={cn(big, "w-[5.5rem]")} />
          </div>
          <div role="radiogroup" aria-label={t.ob.perf.distance} className="mt-4 flex gap-2">
            {([5, 10] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={km === k} onClick={() => onChange({ runKm: k })}
                className={cn("min-h-11 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", km === k ? "bg-foreground text-background" : "bg-muted")}>{k} km</button>
            ))}
          </div>
          {runErr && <p id="run-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errRun}</p>}
        </section>
      )}
      {showBike && (
        <section className={cn(box, bikeErr && "border-destructive")}>
          <h2 className={cap}><label htmlFor="wkg">{t.ob.perf.bikeLabel}</label></h2>
          <div className="mt-3 flex items-baseline gap-3">
            <input id="wkg" inputMode="decimal" placeholder="0,0" maxLength={4} value={value.wkg ?? ""} aria-invalid={bikeErr || undefined} aria-describedby={bikeErr ? "wkg-err" : undefined}
              onChange={(e) => onChange({ wkg: e.target.value.replace(/[^0-9.,]/g, "") })} className={cn(big, "w-28")} />
            <span className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background" aria-hidden>W/kg</span>
          </div>
          {bikeErr && <p id="wkg-err" role="alert" className="mt-3 text-sm text-destructive">{t.ob.perf.errBike}</p>}
        </section>
      )}
    </>
  );
}

export function PerformanceStep() {
  const { t } = useAppLang();
  const { data, draft, setDraft, goTo, refresh } = useOb();
  const d = data.profile?.discipline ?? "both";
  const showRun = d !== "bike", showBike = d !== "run";
  const { km, totalSec, wkgNum, runEntered, runErr, bikeEntered, bikeErr } = readPerf(draft, showRun, showBike);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(false);

  // A time or W/kg saved before (the athlete came back to this step) still sets the start rating until it is cleared.
  const saved = !!data.perf && (data.perf.run_time_seconds != null || data.perf.bike_wkg != null);
  // After saving, the database has moved rating and league: read them again, so the bib that follows has the right colour.
  async function send(run: boolean, bike: boolean) {
    setSaving(true); setErr(false);
    try { await athleteService.savePerformance(run ? km : null, run ? totalSec : null, bike ? wkgNum : null); await refresh(); await goTo(5); }
    catch { setErr(true); } finally { setSaving(false); }
  }
  async function save() {
    if (runErr || bikeErr) return;
    if (!runEntered && !bikeEntered) return saved ? send(false, false) : goTo(5);
    await send(runEntered, bikeEntered);
  }
  // Skipping means starting from the baseline, as the step says: what was typed goes, and so does a time saved before.
  async function skip() {
    setDraft({ runMin: "", runSec: "", wkg: "" });
    if (saved) await send(false, false); else await goTo(5);
  }

  return (
    <>
      <Body>
        <Title sub={t.ob.perf.sub}>{t.ob.perf.title}</Title>
        <div className="space-y-4">
          <PerfFields value={draft} onChange={setDraft} showRun={showRun} showBike={showBike} />
          <Notice>{t.ob.perf.provisional}</Notice>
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
