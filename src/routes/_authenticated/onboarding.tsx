import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { AppFrame, LangSwitch, Notice, PrimaryButton, Progress, TopBar } from "@/components/app/ui";
import { athleteService } from "@/lib/app/athlete";
import { takeNext } from "@/lib/app/auth";
import { useAppLang, appDict } from "@/lib/app/i18n";
import { legalAtSignup } from "@/lib/app/legalVersion";
import { OnboardingCtx, type Draft } from "@/components/app/onboarding/context";
import { PersonalStep } from "@/components/app/onboarding/PersonalStep";
import { DisciplineStep } from "@/components/app/onboarding/DisciplineStep";
import { NumberStep } from "@/components/app/onboarding/NumberStep";
import { PerformanceStep } from "@/components/app/onboarding/PerformanceStep";
import { DocumentsStep } from "@/components/app/onboarding/DocumentsStep";
import { BibStep } from "@/components/app/onboarding/BibStep";
import { IntroStep } from "@/components/app/onboarding/IntroStep";
import { NotificationsStep } from "@/components/app/onboarding/NotificationsStep";
import { ClosingStep } from "@/components/app/onboarding/ClosingStep";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [
    { title: appDict.it.titles.onboarding }, { name: "description", content: "Completa il tuo profilo atleta PEAQ e scegli il tuo numero permanente." },
    { property: "og:title", content: "Crea il tuo profilo atleta — PEAQ" }, { property: "og:description", content: "Completa il tuo profilo atleta PEAQ e scegli il tuo numero permanente." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Onboarding,
});

const FORM_STEPS = 5;

function Onboarding() {
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const [step, setStep] = useState<number | null>(null);
  const [draft, setDraftState] = useState<Draft>({});
  const draftRef = useRef(draft); draftRef.current = draft;
  const stepBox = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  // Done: the page asked for before logging in (a race link), or the profile.
  const finish = useCallback(() => { const next = takeNext(); if (next) nav({ href: next, replace: true }); else nav({ to: "/app", replace: true }); }, [nav]);

  // Resume: never past what the stored profile supports.
  useEffect(() => {
    if (!q.data || step !== null) return;
    const { profile, priv, progress } = q.data;
    const maxStep = !profile ? 1 : !profile.discipline ? 2 : !profile.bib_number ? 3 : 9;
    const s = Math.min(progress?.current_step ?? 1, maxStep);
    // A finished sign-up (step 5 done) never starts again: bib, tutorial and notifications (6–8) show only right after
    // step 5, in the same visit. Coming back later (a login on another phone, a confirmed email) opens the app, so «Non
    // ora» can't switch off notifications turned on in Settings in the meantime.
    if (profile?.onboarding_completed_at) { finish(); return; }
    const saved = (progress?.draft ?? {}) as Draft;
    setDraftState({
      ...saved,
      username: saved.username ?? profile?.username ?? undefined, dob: saved.dob ?? priv?.date_of_birth, gender: saved.gender ?? priv?.gender,
      cityId: saved.cityId ?? profile?.city_id ?? undefined,
    });
    if (!saved.cityLabel && profile?.city_id) athleteService.city(profile.city_id).then((c) => c && setDraftState((d) => ({ ...d, cityLabel: `${c.name}${c.region ? `, ${c.region}` : ""}` })));
    // Step 9 is the closing screen, shown only right after the notifications: an unfinished sign-up never resumes there.
    setStep(Math.max(1, s >= 9 ? 5 : s));
  }, [q.data, step, finish]);

  // Debounced draft autosave so closing the app keeps entered values.
  useEffect(() => {
    if (step === null) return;
    const id = setTimeout(() => { athleteService.saveProgress(user.id, step, draftRef.current).catch(() => {}); }, 1000);
    return () => clearTimeout(id);
  }, [draft, step, user.id]);

  const setDraft = useCallback((p: Partial<Draft>) => setDraftState((d) => ({ ...d, ...p })), []);
  const goTo = useCallback(async (n: number) => {
    // Progress only says where to resume: a failed save (weak signal) must not stop the athlete; the autosave tries again.
    await athleteService.saveProgress(user.id, Math.min(n, 9), draftRef.current).catch(() => {});
    // 9 = done: the closing screen (Figma A14) shows for a moment, then `finish` opens the app.
    if (n >= 9) await q.refetch();
    moved.current = true;
    setStep(Math.min(n, 9));
    window.scrollTo({ top: 0 });
  }, [user.id, q]);
  const back = useCallback(() => { moved.current = true; setStep((s) => Math.max(1, (s ?? 1) - 1)); }, []);

  // The button pressed goes away with its step: focus moves to the new title, so a screen reader reads it and the keyboard starts there.
  useEffect(() => {
    if (!moved.current || !stepBox.current) return;
    moved.current = false;
    const h = stepBox.current.querySelector<HTMLElement>("h1, h2") ?? stepBox.current;
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }, [step]);

  const ticked = legalAtSignup(user);
  const ctx = useMemo(() => q.data && { userId: user.id, data: q.data, legalAtSignup: ticked, draft, setDraft, goTo, back, refresh: q.refetch }, [q.data, ticked, draft, setDraft, goTo, back, q.refetch, user.id]);

  if (q.isError) return (
    <AppFrame><div className="flex flex-1 flex-col justify-center gap-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div></AppFrame>
  );
  if (!ctx || step === null) return <AppFrame><div role="status" className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /><span className="sr-only">{t.common.loading}</span></div></AppFrame>;

  const showBack = step > 1 && step <= FORM_STEPS;
  return (
    <OnboardingCtx.Provider value={ctx}>
      <AppFrame>
        {step < 9 && (
          <TopBar onBack={showBack ? back : undefined} right={<LangSwitch />}>
            {step <= FORM_STEPS && <Progress step={step} total={FORM_STEPS} />}
          </TopBar>
        )}
        <div key={step} ref={stepBox} className="flex flex-1 flex-col outline-none [&_h1]:outline-none [&_h2]:outline-none">
          {step === 1 && <PersonalStep />}
          {step === 2 && <DisciplineStep />}
          {step === 3 && <NumberStep />}
          {step === 4 && <PerformanceStep />}
          {step === 5 && <DocumentsStep />}
          {step === 6 && <BibStep />}
          {step === 7 && <IntroStep />}
          {step === 8 && <NotificationsStep />}
          {step === 9 && <ClosingStep onDone={finish} />}
        </div>
      </AppFrame>
    </OnboardingCtx.Provider>
  );
}
