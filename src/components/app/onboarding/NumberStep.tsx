import { useEffect, useState } from "react";
import { Check, Lock } from "lucide-react";
import { Body, BottomBar, Notice, PrimaryButton, Title } from "../ui";
import { useAppLang } from "@/lib/app/i18n";
import { athleteService, errorCode } from "@/lib/app/athlete";
import { BIB_MAX, BIB_MIN, bibRangeStatus, type BibStatus } from "@/lib/app/validation";
import { cn } from "@/lib/utils";
import { useOb, type OnboardingData } from "./context";

export function NumberStep() {
  const { t } = useAppLang();
  const { data, draft, setDraft, goTo, refresh } = useOb();
  const assigned = data.profile?.bib_number ?? null;
  const value = draft.bibInput ?? "";
  // "error": the check itself failed (weak signal). It says so, with «Riprova», instead of looking like an empty field.
  const [status, setStatus] = useState<BibStatus | "checking" | "error" | null>(null);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (assigned || !value) return setStatus(null);
    const n = Number(value);
    const local = bibRangeStatus(n);
    if (local) return setStatus(local);
    setStatus("checking");
    const id = setTimeout(async () => { try { setStatus(await athleteService.bibStatus(n)); } catch { setStatus("error"); } }, 350);
    return () => clearTimeout(id);
  }, [value, assigned, tries]);

  async function pick() {
    setBusy(true); setErr(null);
    // A random free number with three digits: the database's own pick goes up to 9999, so the app draws and checks.
    try {
      let found: number | null = null;
      for (let i = 0; i < 25 && found === null; i++) {
        const n = BIB_MIN + Math.floor(Math.random() * (BIB_MAX - BIB_MIN + 1));
        if ((await athleteService.bibStatus(n)) === "available") found = n;
      }
      if (found === null) setErr(t.ob.n.noneFree); else setDraft({ bibInput: String(found) });
    } catch { setErr(t.common.networkError); } finally { setBusy(false); }
  }
  async function confirm() {
    if (assigned) return goTo(4);
    setBusy(true); setErr(null);
    try { await athleteService.claimBib(Number(value)); await refresh(); await goTo(4); }
    catch (e) {
      const c = errorCode(e);
      if (c === "taken") { setStatus("taken"); setErr(t.ob.n.conflict); }
      else if (c === "reserved") setStatus("reserved");
      else if (c === "already_assigned") {
        // A number is already mine: an earlier «Conferma» was saved but its answer got lost (weak signal), or the
        // sign-up is open in two browsers. Read the profile again: the step then shows that number, with «Avanti».
        const r = (await refresh()) as { data?: OnboardingData } | undefined;
        if (!r?.data?.profile?.bib_number) setErr(t.common.networkError);
      }
      else setErr(t.common.networkError);
    } finally { setBusy(false); }
  }

  const label = status && status !== "checking" && status !== "error" ? t.ob.n[status] : null;
  const free = status === "available";
  return (
    <>
      <Body>
        <Title>{t.ob.n.title}</Title>
        {assigned ? (
          <div className="flex flex-col items-center gap-4 rounded-[1.75rem] border-[1.5px] border-success p-8">
            <span className="text-[5rem] font-bold leading-none tabular-nums">{assigned}</span>
            <span className="flex items-center gap-2 text-sm font-medium text-success"><Lock className="size-4" />{t.ob.n.assigned}</span>
          </div>
        ) : (
          <>
            <label htmlFor="bib" className="sr-only">{t.ob.n.placeholder}</label>
            {/* Four digits fit, so a fourth one is not dropped without a word (1234 would become 123, and the number is
                for good): a number over 999 stays written and is refused with «Scegli un numero da 101 a 999».
                Sizes as in Figma A8b: the number 80 px Medium, the placeholder 30 px Light. */}
            <input id="bib" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={4} placeholder={t.ob.n.placeholder} value={value}
              onChange={(e) => setDraft({ bibInput: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              aria-describedby="bib-status" aria-invalid={status === "taken" || status === "reserved" || status === "invalid" || undefined}
              className={cn("h-[9.375rem] w-full rounded-[1.75rem] border-[1.5px] bg-background text-center text-[5rem] font-bold leading-none tabular-nums outline-none transition-colors placeholder:text-[1.875rem] placeholder:font-light placeholder:text-muted-foreground focus:border-foreground",
                free && "border-success focus:border-success", (status === "taken" || status === "reserved" || status === "invalid") && "border-destructive focus:border-destructive")} />
            <p id="bib-status" aria-live="polite" className={cn("mt-3 flex min-h-6 items-center justify-center gap-1 text-center", !label ? "text-[0.9375rem] text-muted-foreground" : free ? "font-medium text-success" : "font-medium text-destructive")}>{free && <Check className="size-4 shrink-0" />}{label ?? t.ob.n.hint}</p>
            {/* With a free number on screen the same button draws another one (Figma A8b «libero»: «Provane un altro»). */}
            <button type="button" onClick={pick} disabled={busy} className={cn("mx-auto mt-4 flex min-h-12 items-center rounded-full border-[1.5px] px-6 text-[1.0625rem] font-medium transition-all hover:bg-muted active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", free ? "border-border" : "border-foreground")}>{free ? t.ob.n.another : t.ob.n.pick}</button>
            <ul className="mt-8 space-y-4">
              {t.ob.n.facts.map((f) => (
                <li key={f.t} className="flex gap-3"><span className="mt-[0.625rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden /><p><span className="block text-[1.0625rem] font-medium">{f.t}</span><span className="block text-sm text-muted-foreground">{f.d}</span></p></li>
              ))}
            </ul>
          </>
        )}
        {!assigned && status === "error" && (
          <div className="mt-6 space-y-3">
            <Notice tone="error">{t.common.networkError}</Notice>
            <PrimaryButton variant="outline" onClick={() => setTries((n) => n + 1)}>{t.common.retry}</PrimaryButton>
          </div>
        )}
        {err && <div className="mt-6"><Notice tone="error">{err}</Notice></div>}
      </Body>
      <BottomBar>
        <PrimaryButton onClick={confirm} loading={busy && !!value} disabled={!assigned && status !== "available"}>{assigned ? t.common.continue : status === "available" ? t.ob.n.confirm : status === "error" ? t.ob.n.needCheck : t.ob.n.need}</PrimaryButton>
      </BottomBar>
    </>
  );
}
