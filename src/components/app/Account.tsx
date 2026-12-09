import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Copy, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { accountService, detailsProblem, inviteLink, type Details, type Privacy } from "@/lib/app/account";
import { PerfFields, StartEstimate } from "./onboarding/PerformanceStep";
import { BackHeader, Field, Loading, Notice, OptionList, PasswordInput, PrimaryButton, SearchBox, SelectButton, Sheet, TextInput } from "./ui";
import { athleteService, errorCode, lockedDay, type Discipline, type Performance } from "@/lib/app/athlete";
import { authService, mapAuthError } from "@/lib/app/auth";
import { countryName } from "@/lib/app/countries";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { isAdult, isEmail, isStrongPassword, readPerf, type PerfInput } from "@/lib/app/validation";
import { LEGAL_PATH, legalVisible } from "@/lib/legal";
import { cn } from "@/lib/utils";

const GENDERS = ["male", "female", "non_binary", "undisclosed"] as const;
const SPORTS = { run: ["run"], bike: ["bike"], both: ["run", "bike"] } as const satisfies Record<Discipline, readonly ("run" | "bike")[]>;
type Msg = { tone: "success" | "error"; text: string } | null;
type Retry = { run: () => void; busy: boolean };

/** The frame of a settings page with a form: header, fields, and the action at the bottom. */
function Page({ title, children, action, onSubmit }: { title: string; children: ReactNode; action: ReactNode; onSubmit: () => void }) {
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }} noValidate className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={title} to="/app/settings" />
      <div className="flex-1 space-y-3 px-4 pb-6 pt-2">{children}</div>
      <div className="pb-safe sticky bottom-0 bg-background/95 px-4 pt-3 backdrop-blur">{action}</div>
    </form>
  );
}

/**
 * Personal details (Figma B4.2): the same fields and the same database function as the sign-up; the username stays locked.
 * The props are what the database holds now: the page reads them again after every save (`onSettled`), and the fields
 * keep what was typed, so "Salvato." stays on screen until the next change.
 */
export function PersonalScreen({ username, dob: dob0, gender: gender0, cityId: city0, cityLabel: label0, details: d0, cityLockedUntil, onSettled }: {
  username: string; dob: string; gender: string; cityId: string; cityLabel: string; details: Details;
  /** The city changes at most once every 6 months (docs/sql/31): the day (AAAA-MM-GG) it can change again, or null. */
  cityLockedUntil?: string | null | undefined;
  /** Reads the saved values again; called after every try, also a failed one (the first half may have been saved). */
  onSettled: () => Promise<unknown>;
}) {
  const { t, lang } = useAppLang();
  const [dob, setDob] = useState(dob0); const [gender, setGender] = useState(gender0);
  const [city, setCity] = useState({ id: city0, label: label0 });
  const [det, setDet] = useState({ first: d0.first_name ?? "", last: d0.last_name ?? "", emName: d0.emergency_contact_name ?? "", emPhone: d0.emergency_contact_phone ?? "" });
  const detDirty = det.first.trim() !== (d0.first_name ?? "") || det.last.trim() !== (d0.last_name ?? "") || det.emName.trim() !== (d0.emergency_contact_name ?? "") || det.emPhone.trim() !== (d0.emergency_contact_phone ?? "");
  const [sheet, setSheet] = useState<null | "gender" | "city">(null);
  const [q, setQ] = useState(""); const [saving, setSaving] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const cities = useQuery({ queryKey: ["cities", q], queryFn: () => athleteService.searchCities(q), enabled: sheet === "city" });
  const dobOk = !!dob && isAdult(dob);
  const coreDirty = dob !== dob0 || gender !== gender0 || city.id !== city0;
  const dirty = coreDirty || detDirty;
  // The same rules as save_details, so the button says what is missing before the database refuses. They count only
  // when name or contact changed: otherwise save_details is not called, and an old value must not block the rest.
  const bad = detDirty ? detailsProblem(det) : null;
  const [phoneLeft, setPhoneLeft] = useState(false); // the phone is judged once the field is left, not at the first digit
  const missing = !dob ? t.ob.p.need.dob : !dobOk ? t.ob.p.dobErr.replace(/\.$/, "") : !gender ? t.ob.p.need.gender : !city.id ? t.ob.p.need.city
    : bad ? t.acc.need[bad] : !dirty ? t.acc.noChanges : null;
  // A message belongs to the values it was given for: it goes away at the next change.
  useEffect(() => { setMsg(null); }, [dob, gender, city.id, det]);
  const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" });

  async function save() {
    if (missing || saving) return;
    setSaving(true); setMsg(null);
    try {
      if (coreDirty) await accountService.savePersonal({ username, dob, gender, cityId: city.id });
      if (detDirty) await accountService.saveDetails({ first_name: det.first, last_name: det.last, emergency_contact_name: det.emName, emergency_contact_phone: det.emPhone });
      setMsg({ tone: "success", text: t.acc.saved });
    }
    catch (e) { const c = errorCode(e), until = lockedDay(e); setMsg({ tone: "error", text: c === "city_locked" ? (until ? fmt(t.persone31.cityLocked, { d: longDay(until) }) : t.persone31.cityRule) : c === "underage" ? t.ob.p.dobErr : c === "invalid_name" ? t.acc.errName : c === "invalid_contact" ? t.acc.errContact : c === "invalid_phone" ? t.acc.errPhone : t.common.networkError }); }
    // Read again in any case, and before the button comes back: after half a save the form must compare with what is stored.
    finally { await onSettled().catch(() => {}); setSaving(false); }
  }
  return (
    <>
      <Page title={t.acc.personal} onSubmit={save} action={<PrimaryButton type="submit" disabled={!!missing} loading={saving}>{missing ?? t.acc.save}</PrimaryButton>}>
        <Field id="username" label={t.ob.p.username} status={<span className="text-[0.8125rem] normal-case tracking-normal text-muted-foreground">{t.acc.locked}</span>}><TextInput id="username" value={username} disabled readOnly className="text-muted-foreground" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="first" label={t.acc.firstName}><TextInput id="first" autoComplete="given-name" maxLength={60} value={det.first} onChange={(e) => setDet({ ...det, first: e.target.value })} /></Field>
          <Field id="last" label={t.acc.lastName}><TextInput id="last" autoComplete="family-name" maxLength={60} value={det.last} onChange={(e) => setDet({ ...det, last: e.target.value })} /></Field>
        </div>
        <p className="px-1 text-sm text-muted-foreground">{t.acc.nameNote}</p>
        <Field id="dob" label={t.ob.p.dob} error={dob && !dobOk ? t.ob.p.dobErr : null}><TextInput id="dob" type="date" autoComplete="bday" min="1900-01-01" value={dob} invalid={!!dob && !dobOk} onChange={(e) => setDob(e.target.value)} /></Field>
        <Field id="gender" label={t.ob.p.gender}><SelectButton id="gender" placeholder={t.ob.p.choose} value={gender ? t.ob.p.genders[gender as keyof typeof t.ob.p.genders] : undefined} onClick={() => setSheet("gender")} /></Field>
        {/* Changed less than 6 months ago (docs/sql/31): the city shows, locked, with the day it can change again. */}
        {cityLockedUntil ? (
          <Field id="city" label={t.ob.p.city} hint={t.persone31.cityRule} status={<span className="text-[0.8125rem] normal-case tracking-normal text-muted-foreground">{fmt(t.persone31.cityLockedShort, { d: longDay(cityLockedUntil) })}</span>}><TextInput id="city" value={city.label} disabled readOnly className="text-muted-foreground" /></Field>
        ) : <Field id="city" label={t.ob.p.city} hint={t.persone31.cityRule}><SelectButton id="city" placeholder={t.ob.p.choose} value={city.label || undefined} onClick={() => { setQ(""); setSheet("city"); }} /></Field>}
        <h2 className="px-1 pt-3 text-sm text-muted-foreground">{t.acc.emergency}</h2>
        <Field id="em-name" label={t.acc.emName}><TextInput id="em-name" maxLength={120} value={det.emName} onChange={(e) => setDet({ ...det, emName: e.target.value })} /></Field>
        <Field id="em-phone" label={t.acc.emPhone} error={bad === "phone" && phoneLeft ? t.acc.errPhone : null}><TextInput id="em-phone" type="tel" inputMode="tel" maxLength={30} value={det.emPhone} invalid={bad === "phone" && phoneLeft} onChange={(e) => setDet({ ...det, emPhone: e.target.value })} onBlur={() => setPhoneLeft(true)} /></Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </Page>
      <Sheet open={sheet === "gender"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.gender}>
        <OptionList options={GENDERS.map((g) => ({ value: g, label: t.ob.p.genders[g] }))} value={gender as never} onSelect={(v) => { setGender(v); setSheet(null); }} />
      </Sheet>
      <Sheet open={sheet === "city"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.city}>
        <SearchBox value={q} onChange={setQ} placeholder={t.ob.p.searchCity} />
        {cities.isLoading ? <Loading />
          : cities.isError ? <div className="px-6"><Notice tone="error">{t.common.networkError}</Notice></div>
          : <OptionList options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name, sub: [c.region, countryName(c.country_code, lang)].filter(Boolean).join(" · ") }))}
              value={city.id} onSelect={(v) => { const c = cities.data!.find((x) => x.id === v)!; setCity({ id: v, label: `${c.name}${c.region ? `, ${c.region}` : ""}` }); setSheet(null); }} />}
      </Sheet>
    </>
  );
}

type Sport = "run" | "bike";
type Declared = Pick<Performance, "run_distance_km" | "run_time_seconds" | "bike_wkg" | "run_weekly_band" | "bike_weekly_band">;

/**
 * The sports whose declared time (or W/kg, or km a week) can still be fixed: as the guide says, until the first race in
 * that sport. The same rule as the database (docs/sql/29, `peaq_performance_start`): a rating with no race that moved
 * it, and no published result finished or retired in that sport (rules version 4 lock it after the first race run).
 */
export function correctableSports(ratings: { discipline: string; rated_races?: number | null }[], results: { discipline: string; status: string }[]): Sport[] {
  const raced = new Set(results.filter((r) => r.status === "finished" || r.status === "dnf").map((r) => r.discipline));
  return (["run", "bike"] as const).filter((s) => ratings.some((r) => r.discipline === s && (r.rated_races ?? 0) === 0) && !raced.has(s));
}

/**
 * The sports whose declaration is held by a race: the athlete has a place (or waits for one) in a race still to come
 * that has more than one start, so correcting the time could change league and leave the registration in the start of
 * the old one (decided on 9 December: the correction waits; a race with one start only, like the pilot, never holds).
 */
export function sportsHeldByRaces(events: { id: string; discipline: string; startsAt: string | null; waves: unknown[] }[], mine: Record<string, unknown>, now = Date.now()): Sport[] {
  const held = events.filter((e) => e.id in mine && e.waves.length > 1 && (e.startsAt === null || Date.parse(e.startsAt) > now));
  return (["run", "bike"] as const).filter((s) => held.some((e) => e.discipline === s || e.discipline === "both"));
}

/** What was declared for the sports to fix, as the fields show it: the time on its distance, the W/kg, or «Non lo so» with the band. */
function declaredInput(perf: Declared | null, run: boolean, bike: boolean, lang: string): PerfInput {
  const v: PerfInput = {};
  if (run && perf?.run_time_seconds != null) {
    v.runKm = perf.run_distance_km === 10 ? 10 : 5;
    v.runMin = String(Math.floor(perf.run_time_seconds / 60)); v.runSec = String(perf.run_time_seconds % 60).padStart(2, "0");
  } else if (run && perf?.run_weekly_band != null) { v.runUnknown = true; v.runBand = perf.run_weekly_band as PerfInput["runBand"]; }
  if (bike && perf?.bike_wkg != null) v.wkg = lang === "it" ? String(perf.bike_wkg).replace(".", ",") : String(perf.bike_wkg);
  else if (bike && perf?.bike_weekly_band != null) { v.bikeUnknown = true; v.bikeBand = perf.bike_weekly_band as PerfInput["bikeBand"]; }
  return v;
}

/** One sport's declaration as one value (a time counts more than a band), so a fix is seen only when something really changes. */
const declKey = (km: number | null, sec: number | null, band: number | null) => (sec != null ? `t${km ?? 5}:${sec}` : band != null ? `b${band}` : "-");
const wkgKey = (wkg: number | null, band: number | null) => (wkg != null ? `w${wkg}` : band != null ? `b${band}` : "-");

/**
 * My sports (Figma B4.3): the three cards of the sign-up. Leaving a sport keeps its rating. `discipline` is the saved
 * one, read again after every try. A sport added now asks for the level, as in the sign-up; a sport not raced yet
 * (`correctable`) shows what was declared, and it can be fixed (P18: the promise of the guide «Come funziona il rating»).
 */
export function SportsScreen({ discipline, rated, perf, correctable = [], held = [], onSettled }: {
  discipline: Discipline | null;
  /** The sports that already have a rating (also one left before: it is kept and found again). */
  rated: string[];
  /** The time, W/kg and weekly bands declared so far: the sport not being added or fixed keeps them. */
  perf: Declared | null;
  /** The rated sports whose declaration can still be fixed (`correctableSports`). */
  correctable?: Sport[] | undefined;
  /** The sports that could be fixed but are held by a race with several starts (`sportsHeldByRaces`): said, not offered. */
  held?: Sport[] | undefined;
  onSettled: () => Promise<unknown>;
}) {
  const { t, lang } = useAppLang();
  const [sel, setSel] = useState<Discipline | null>(discipline);
  // Only what the athlete changed: the fields of a sport to fix start from what was declared (`declaredInput`).
  const [input, setInput] = useState<PerfInput>({});
  const [saving, setSaving] = useState<null | "save" | "skip">(null); const [msg, setMsg] = useState<Msg>(null);
  // A sport that never had a rating asks for the level, as in the sign-up (time, W/kg or «Non lo so» with the km a week); without it the rating starts from 250.
  const added = sel ? SPORTS[sel].filter((s) => !rated.includes(s)) : [];
  const fixes = sel ? SPORTS[sel].filter((s) => rated.includes(s) && correctable.includes(s)) : [];
  const addRun = added.includes("run"), addBike = added.includes("bike");
  const fixRun = fixes.includes("run"), fixBike = fixes.includes("bike");
  const value = { ...declaredInput(perf, fixRun, fixBike, lang), ...input };
  const p = readPerf(value, addRun || fixRun, addBike || fixBike);

  /** What would be saved. `skip`: «Salta per ora», the new sport starts from the baseline; a sport to fix keeps what it had. */
  const toSave = (skip: boolean) => {
    const run = (addRun || fixRun) && !skip, bike = (addBike || fixBike) && !skip;
    return {
      runKm: run ? (p.runEntered ? p.km : null) : addRun ? null : perf?.run_distance_km ?? null,
      runSec: run ? (p.runEntered ? p.totalSec : null) : addRun ? null : perf?.run_time_seconds ?? null,
      wkg: bike ? (p.bikeEntered ? p.wkgNum : null) : addBike ? null : perf?.bike_wkg ?? null,
      runBand: run ? p.runBand : addRun ? null : perf?.run_weekly_band ?? null,
      bikeBand: bike ? p.bikeBand : addBike ? null : perf?.bike_weekly_band ?? null,
    };
  };
  const next = toSave(false);
  const fixed = declKey(next.runKm, next.runSec, next.runBand) !== declKey(perf?.run_distance_km ?? null, perf?.run_time_seconds ?? null, perf?.run_weekly_band ?? null)
    || wkgKey(next.wkg, next.bikeBand) !== wkgKey(perf?.bike_wkg ?? null, perf?.bike_weekly_band ?? null);
  const changed = sel !== discipline || fixed;
  const missing = !sel ? t.ob.d.need : p.runErr ? t.ob.perf.needRun : p.bikeErr ? t.ob.perf.needBike : !changed ? t.acc.noChanges : null;

  async function save(skip = false) {
    if (!sel || saving || (skip ? !added.length : missing)) return;
    setSaving(skip ? "skip" : "save"); setMsg(null);
    let ok = false;
    try {
      // The level goes in before the sport: the rating of the new sport is born from it (docs/sql/11), and a rating
      // with races already done never moves. A sport not raced yet gets its start rating again from the fix (docs/sql/29).
      const v = toSave(skip);
      if (v.runKm !== (perf?.run_distance_km ?? null) || v.runSec !== (perf?.run_time_seconds ?? null) || v.wkg !== (perf?.bike_wkg ?? null)) await athleteService.savePerformance(v.runKm, v.runSec, v.wkg);
      // «Non lo so»: the km a week (docs/sql/23), sent only when they change.
      if (v.runBand !== (perf?.run_weekly_band ?? null) || v.bikeBand !== (perf?.bike_weekly_band ?? null)) await athleteService.saveWeeklyVolume(v.runBand, v.bikeBand);
      if (sel !== discipline) await athleteService.setDiscipline(sel);
      ok = true; setMsg({ tone: "success", text: t.acc.saved });
    } catch { setMsg({ tone: "error", text: t.common.networkError }); }
    // The fields go back to what is saved only once it has been read again, so they never show the old values for a moment.
    finally { await onSettled().catch(() => {}); if (ok) setInput({}); setSaving(null); }
  }
  const action = (
    <div className="space-y-2">
      <PrimaryButton type="submit" disabled={!!missing || saving === "skip"} loading={saving === "save"}>{missing ?? t.acc.save}</PrimaryButton>
      {added.length > 0 && <PrimaryButton type="button" variant="ghost" onClick={() => save(true)} disabled={saving === "save"} loading={saving === "skip"}>{t.ob.skip}</PrimaryButton>}
    </div>
  );
  return (
    <Page title={t.acc.sports} onSubmit={() => save()} action={action}>
      <div role="radiogroup" aria-label={t.acc.sports} className="space-y-3">
        {(["run", "bike", "both"] as const).map((d) => (
          <button key={d} type="button" role="radio" aria-checked={sel === d} onClick={() => { setSel(d); setMsg(null); }}
            className={cn("flex min-h-[6.75rem] w-full items-center justify-between gap-4 rounded-[1.75rem] border-[1.5px] px-6 text-left transition-all active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", sel === d ? "border-foreground ring-[2.5px] ring-inset ring-foreground" : "hover:border-muted-foreground")}>
            <span><span className="block text-[1.625rem] leading-tight">{t.ob.d[d].t}</span><span className="block text-[0.9375rem] text-muted-foreground">{t.ob.d[d].s}</span></span>
            {sel === d && <Check className="size-7 shrink-0" aria-hidden />}
          </button>
        ))}
      </div>
      <p className="px-1 text-[0.8125rem] text-muted-foreground">{t.acc.sportsNote}</p>
      {(added.length > 0 || fixes.length > 0) && (
        <>
          <h2 className="px-1 pt-3 text-xl font-medium">{t.acc.levelTitle}</h2>
          <p className="px-1 text-[0.9375rem] text-muted-foreground">{added.length > 0 ? t.acc.levelNote : t.acc.fixNote}</p>
          <PerfFields value={value} onChange={(x) => { setInput((v) => ({ ...v, ...x })); setMsg(null); }} showRun={addRun || fixRun} showBike={addBike || fixBike} />
          <StartEstimate value={value} showRun={addRun || fixRun} showBike={addBike || fixBike} />
        </>
      )}
      {sel && SPORTS[sel].some((s) => rated.includes(s) && held.includes(s)) && <Notice>{t.acc.fixHeld}</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Page>
  );
}

/** Email (Figma B4.9): a confirmation link goes to the new address; the email changes only after it is opened. */
export function EmailScreen({ email }: { email: string }) {
  const { t } = useAppLang();
  const [next, setNext] = useState(""); const [saving, setSaving] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const same = next.trim().toLowerCase() === email.toLowerCase();
  const missing = !next.trim() ? t.acc.emailPh : !isEmail(next) ? t.auth.errEmail.replace(/\.$/, "") : same ? t.acc.emailSame : null;
  async function save() {
    if (missing || saving) return;
    setSaving(true); setMsg(null);
    try { await authService.updateEmail(next.trim()); setMsg({ tone: "success", text: t.acc.emailSent }); setNext(""); }
    catch (e) { const k = mapAuthError(e as never); setMsg({ tone: "error", text: k === "network" ? t.common.networkError : t.auth[k] }); }
    finally { setSaving(false); }
  }
  return (
    <Page title={t.acc.email} onSubmit={save} action={<PrimaryButton type="submit" disabled={!!missing} loading={saving}>{missing ?? t.acc.emailCta}</PrimaryButton>}>
      <Field id="email-now" label={t.acc.emailNow}><TextInput id="email-now" value={email} disabled readOnly /></Field>
      <Field id="email-new" label={t.acc.emailNew} hint={t.acc.emailNote}><TextInput id="email-new" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder={t.acc.emailPh} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Page>
  );
}

/** Change password (Figma B4.10): the current one is checked first; who forgot it, or signed up with Apple or Google, gets the link by email. */
export function PasswordScreen({ email }: { email: string }) {
  const { t } = useAppLang();
  const [now, setNow] = useState(""); const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState<null | "save" | "reset">(null); const [msg, setMsg] = useState<Msg>(null);
  const missing = !now ? t.acc.pwNeedNow : !isStrongPassword(pw) ? t.auth.errPassword.replace(/\.$/, "") : pw === now ? t.acc.pwSame : pw !== pw2 ? t.auth.errMatch.replace(/\.$/, "") : null;
  async function save() {
    if (missing || busy) return;
    setBusy("save"); setMsg(null);
    // Only refused credentials mean "wrong password": no network or too many tries get their own message.
    try { await authService.signIn(email, now); }
    catch (e) { const k = mapAuthError(e as never); setBusy(null); return setMsg({ tone: "error", text: k === "errCredentials" ? t.acc.pwWrong : k === "network" ? t.common.networkError : t.auth[k] }); }
    try { await authService.updatePassword(pw); setMsg({ tone: "success", text: t.acc.pwDone }); setNow(""); setPw(""); setPw2(""); }
    catch (e) { const k = mapAuthError(e as never); setMsg({ tone: "error", text: k === "network" ? t.common.networkError : t.auth[k] }); }
    finally { setBusy(null); }
  }
  async function reset() {
    if (busy) return;
    setBusy("reset"); setMsg(null);
    try { await authService.requestReset(email); setMsg({ tone: "success", text: t.set.pwSent }); } catch { setMsg({ tone: "error", text: t.common.networkError }); } finally { setBusy(null); }
  }
  return (
    <Page title={t.acc.password} onSubmit={save} action={<PrimaryButton type="submit" disabled={!!missing} loading={busy === "save"}>{missing ?? t.acc.save}</PrimaryButton>}>
      <Field id="pw-now" label={t.acc.pwNow}><PasswordInput id="pw-now" autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} /></Field>
      <Field id="pw-new" label={t.acc.pwNew} hint={t.auth.pwRules}><PasswordInput id="pw-new" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      <Field id="pw-new2" label={t.acc.pwRepeat}><PasswordInput id="pw-new2" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
      <button type="button" onClick={reset} disabled={busy !== null} className="flex min-h-11 items-center gap-1 px-1 text-left text-[0.8125rem] font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60">{t.acc.pwForgot}<ChevronRight className="size-4 shrink-0" aria-hidden /></button>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Page>
  );
}

/** Privacy (Figma B4.11): who sees what, the athlete's own data to download, the legal texts and the blocked athletes. A part that could not be read says so and offers to try again. */
export function PrivacyScreen({ privacy, saving, error, onPrivacy, retry, blocked = [], blockedRetry, unblockError, unblockingId, onUnblock, onDownload, nextRace }: {
  /** «Mostra la mia prossima gara» (docs/sql/31), saved on its own; missing = not shown (database without script 31). */
  nextRace?: { on: boolean; saving?: boolean; onChange: (v: boolean) => void } | undefined;
  /** «Scarica i miei dati»: saves the file on the device; `true` when a part could not be read and is missing from it. Rejects when nothing could be saved. */
  onDownload?: (() => Promise<boolean>) | undefined;
  /** Undefined while it is not read: no switches then, because one tap would save guesses over the real choices. */
  privacy?: Privacy | undefined; saving?: boolean; error?: boolean; onPrivacy?: ((p: Privacy) => void) | undefined;
  /** Given when reading the choices failed: how to try again, and whether it is trying now. The same for the blocked list. */
  retry?: Retry | undefined; blockedRetry?: Retry | undefined;
  blocked?: { userId: string; username: string; bib: number | null }[]; unblockError?: boolean; unblockingId?: string | null | undefined;
  onUnblock?: ((userId: string) => void) | undefined;
}) {
  const { t } = useAppLang();
  // Figma B4.11: who sees what in the first card, the data and the legal texts in the second, then the photo consent on its own.
  const switches = [["public_profile", t.acc.pPublic, t.acc.pPublicHint], ["show_in_rankings", t.acc.pRank, t.acc.pRankHint], ["accept_followers", t.acc.pFollow, ""]] as const;
  // The focus ring is drawn inside the row: the card around it cuts off whatever is drawn outside.
  const row = "flex min-h-[3.75rem] items-center justify-between gap-3 px-5 text-[1.0625rem] font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  const switchRow = (id: string, label: string, hint: string, sw: ReactNode) => (
    <label key={id} htmlFor={id} className="flex min-h-16 cursor-pointer items-center justify-between gap-4 px-5 py-2.5">
      <span><span className="block font-medium">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>{sw}
    </label>
  );
  const again = (r: Retry) => <PrimaryButton type="button" variant="outline" loading={r.busy} onClick={r.run}>{t.common.retry}</PrimaryButton>;
  const [dl, setDl] = useState<null | "busy" | "done" | "partial" | "error">(null);
  async function download() {
    if (!onDownload || dl === "busy") return;
    setDl("busy");
    try { setDl((await onDownload()) ? "partial" : "done"); } catch { setDl("error"); }
  }
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.acc.privacy} to="/app/settings" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {privacy && (
          <div className="divide-y overflow-hidden rounded-3xl border">
            {switches.map(([k, label, hint]) => switchRow(k, label, hint,
              <Switch id={k} checked={privacy[k]} disabled={saving} onCheckedChange={(v) => onPrivacy?.({ ...privacy, [k]: v })} />))}
            {nextRace && switchRow("show_next_race", t.persone31.nextRaceSwitch, t.persone31.nextRaceHint,
              <Switch id="show_next_race" checked={nextRace.on} disabled={nextRace.saving} onCheckedChange={nextRace.onChange} />)}
          </div>
        )}
        {(error || retry) && <Notice tone="error">{t.common.networkError}</Notice>}
        {retry && again(retry)}
        {(onDownload || legalVisible) && (
          <div className="divide-y overflow-hidden rounded-3xl border">
            {onDownload && <button type="button" onClick={download} disabled={dl === "busy"} aria-busy={dl === "busy"} className={cn(row, "w-full text-left disabled:opacity-60")}>{t.acc.download}{dl === "busy" ? <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden /> : <ChevronRight className="size-5 text-muted-foreground" aria-hidden />}</button>}
            {legalVisible && <Link to={LEGAL_PATH.privacy} className={row}>{t.acc.privacyPolicy}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>}
            {legalVisible && <Link to={LEGAL_PATH.terms} className={row}>{t.acc.terms}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>}
          </div>
        )}
        {dl === "done" && <Notice tone="success">{t.acc.downloadDone}</Notice>}
        {dl === "partial" && <Notice>{t.acc.downloadPartial}</Notice>}
        {dl === "error" && <Notice tone="error">{t.common.networkError}</Notice>}
        {privacy && <div>{switchRow("photo_consent", t.acc.pPhoto, t.acc.pPhotoHint,
          <Switch id="photo_consent" checked={privacy.photo_consent} disabled={saving} onCheckedChange={(v) => onPrivacy?.({ ...privacy, photo_consent: v })} />)}</div>}
        <p className="px-1 text-[0.9375rem] text-muted-foreground">{t.acc.privacyNow}</p>
        {(blocked.length > 0 || blockedRetry) && (
          <section>
            <h2 className="px-4 pb-2 pt-2 text-sm text-muted-foreground">{t.acc.blocked}</h2>
            {blocked.length > 0 && (
              <ul className="divide-y overflow-hidden rounded-3xl border">
                {blocked.map((a) => (
                  <li key={a.userId} className="flex min-h-14 items-center justify-between gap-3 px-5">
                    <span className="truncate text-[1.0625rem]">{a.username}{a.bib != null && <span className="ml-2 text-sm text-muted-foreground">#{a.bib}</span>}</span>
                    {/* «Sblocca elenab»: with several athletes in the list, every button says whom it unblocks. */}
                    <button type="button" onClick={() => onUnblock?.(a.userId)} disabled={unblockingId === a.userId} aria-label={fmt(t.acc.unblockName, { name: a.username })} className="min-h-11 shrink-0 px-2 text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60">{t.acc.unblock}</button>
                  </li>
                ))}
              </ul>
            )}
            {/* Not read is not "nobody blocked": the list says it could not be loaded. A failed unblock leaves the athlete in the list. */}
            {(blockedRetry || unblockError) && <div className="space-y-3 pt-3"><Notice tone="error">{t.common.networkError}</Notice>{blockedRetry && again(blockedRetry)}</div>}
          </section>
        )}
      </div>
    </main>
  );
}

/**
 * Invite a friend (Figma B7b): what both get, the personal link with «Copia» beside it, and «Condividi il link» at the
 * bottom. Where the browser can't share (a computer), the big button copies and the small «Copia» is not repeated.
 * The prizes arrive by themselves (docs/sql/31).
 */
export function InviteScreen({ code }: { code: string }) {
  const { t } = useAppLang();
  const link = inviteLink(code);
  // Figma «Toast – Link invito copiato»: the toast is also read out by screen readers.
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast(t.acc.copied); } catch { /* the link stays readable on screen */ } };
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.acc.invite} to="/app/settings" />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-8 pt-2">
        <p className="px-2 text-[0.9375rem]">{t.acc.inviteBody}</p>
        <section className="flex items-center gap-2 rounded-3xl border-[1.5px] py-3 pl-6 pr-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">{t.acc.inviteLink}</h2>
            <p className="mt-1 select-all break-all text-lg font-medium">{link}</p>
          </div>
          {canShare && <button type="button" onClick={copy} aria-label={t.acc.copy} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3 text-[0.8125rem] text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">{t.acc.copyShort}</button>}
        </section>
        <p className="px-2 text-[0.8125rem] text-muted-foreground">{t.acc.inviteNote}</p>
        <div className="mt-auto pt-4">
          {canShare
            ? <PrimaryButton type="button" onClick={() => { navigator.share({ url: link, text: t.acc.inviteShare }).catch(() => {}); }}><Share2 className="size-5" aria-hidden />{t.acc.share}</PrimaryButton>
            : <PrimaryButton type="button" onClick={copy}><Copy className="size-5" aria-hidden />{t.acc.copy}</PrimaryButton>}
        </div>
      </div>
    </main>
  );
}
