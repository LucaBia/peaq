import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Copy, Loader2, Share2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { accountService, type Details, type Privacy } from "@/lib/app/account";
import { BackHeader, Field, Notice, OptionList, PasswordInput, PrimaryButton, SearchBox, SelectButton, Sheet, TextInput } from "./ui";
import { athleteService, errorCode, type Discipline } from "@/lib/app/athlete";
import { authService, mapAuthError } from "@/lib/app/auth";
import { COUNTRY_CODES, countryName, flag } from "@/lib/app/countries";
import { useAppLang } from "@/lib/app/i18n";
import { isAdult, isEmail, isStrongPassword } from "@/lib/app/validation";
import { LEGAL_PATH, legalVisible } from "@/lib/legal";
import { cn } from "@/lib/utils";

const GENDERS = ["male", "female", "non_binary", "undisclosed"] as const;
type Msg = { tone: "success" | "error"; text: string } | null;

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

/** Personal details (Figma B4.2): the same fields and the same database function as the sign-up; the username stays locked. */
export function PersonalScreen({ username, dob: dob0, gender: gender0, nationality: nat0, cityId: city0, cityLabel: label0, details: d0, onSaved }: {
  username: string; dob: string; gender: string; nationality: string; cityId: string; cityLabel: string; details: Details; onSaved: () => void;
}) {
  const { t, lang } = useAppLang();
  const [dob, setDob] = useState(dob0); const [gender, setGender] = useState(gender0); const [nat, setNat] = useState(nat0);
  const [city, setCity] = useState({ id: city0, label: label0 });
  const [det, setDet] = useState({ first: d0.first_name ?? "", last: d0.last_name ?? "", emName: d0.emergency_contact_name ?? "", emPhone: d0.emergency_contact_phone ?? "" });
  const detDirty = det.first.trim() !== (d0.first_name ?? "") || det.last.trim() !== (d0.last_name ?? "") || det.emName.trim() !== (d0.emergency_contact_name ?? "") || det.emPhone.trim() !== (d0.emergency_contact_phone ?? "");
  const [sheet, setSheet] = useState<null | "gender" | "country" | "city">(null);
  const [q, setQ] = useState(""); const [saving, setSaving] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const countries = useMemo(() => COUNTRY_CODES.map((c) => ({ value: c, label: `${flag(c)}  ${countryName(c, lang)}` })).sort((a, b) => a.label.slice(4).localeCompare(b.label.slice(4), lang)), [lang]);
  const cities = useQuery({ queryKey: ["cities", q], queryFn: () => athleteService.searchCities(q), enabled: sheet === "city" });
  const dobOk = !!dob && isAdult(dob);
  const coreDirty = dob !== dob0 || gender !== gender0 || nat !== nat0 || city.id !== city0;
  const dirty = coreDirty || detDirty;
  const missing = !dob ? t.ob.p.need.dob : !dobOk ? t.ob.p.dobErr.replace(/\.$/, "") : !gender ? t.ob.p.need.gender : !nat ? t.ob.p.need.nationality : !city.id ? t.ob.p.need.city : !dirty ? t.acc.noChanges : null;

  async function save() {
    if (missing || saving) return;
    setSaving(true); setMsg(null);
    try {
      if (coreDirty) await athleteService.savePersonal({ username, dob, gender, nationality: nat, cityId: city.id });
      if (detDirty) await accountService.saveDetails({ first_name: det.first, last_name: det.last, emergency_contact_name: det.emName, emergency_contact_phone: det.emPhone });
      onSaved(); setMsg({ tone: "success", text: t.acc.saved });
    }
    catch (e) { setMsg({ tone: "error", text: errorCode(e) === "underage" ? t.ob.p.dobErr : t.common.networkError }); }
    finally { setSaving(false); }
  }
  return (
    <>
      <Page title={t.acc.personal} onSubmit={save} action={<PrimaryButton type="submit" disabled={!!missing} loading={saving}>{missing ?? t.acc.save}</PrimaryButton>}>
        <Field id="username" label={t.ob.p.username} status={<span className="text-xs text-muted-foreground">{t.acc.locked}</span>}><TextInput id="username" value={username} disabled readOnly className="text-muted-foreground" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="first" label={t.acc.firstName}><TextInput id="first" autoComplete="given-name" maxLength={60} value={det.first} onChange={(e) => setDet({ ...det, first: e.target.value })} /></Field>
          <Field id="last" label={t.acc.lastName}><TextInput id="last" autoComplete="family-name" maxLength={60} value={det.last} onChange={(e) => setDet({ ...det, last: e.target.value })} /></Field>
        </div>
        <p className="px-1 text-sm text-muted-foreground">{t.acc.nameNote}</p>
        <Field id="dob" label={t.ob.p.dob} error={dob && !dobOk ? t.ob.p.dobErr : null}><TextInput id="dob" type="date" min="1900-01-01" value={dob} invalid={!!dob && !dobOk} onChange={(e) => setDob(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="gender" label={t.ob.p.gender}><SelectButton id="gender" placeholder={t.ob.p.choose} value={gender ? t.ob.p.genders[gender as keyof typeof t.ob.p.genders] : undefined} onClick={() => setSheet("gender")} /></Field>
          <Field id="nat" label={t.ob.p.nationality}><SelectButton id="nat" placeholder={t.ob.p.choose} value={nat ? `${flag(nat)}  ${countryName(nat, lang)}` : undefined} onClick={() => { setQ(""); setSheet("country"); }} /></Field>
        </div>
        <Field id="city" label={t.ob.p.city} hint={t.acc.cityNote}><SelectButton id="city" placeholder={t.ob.p.choose} value={city.label || undefined} onClick={() => { setQ(""); setSheet("city"); }} /></Field>
        <h2 className="px-1 pt-3 text-sm text-muted-foreground">{t.acc.emergency}</h2>
        <Field id="em-name" label={t.acc.emName}><TextInput id="em-name" maxLength={120} value={det.emName} onChange={(e) => setDet({ ...det, emName: e.target.value })} /></Field>
        <Field id="em-phone" label={t.acc.emPhone}><TextInput id="em-phone" type="tel" inputMode="tel" maxLength={30} value={det.emPhone} onChange={(e) => setDet({ ...det, emPhone: e.target.value })} /></Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </Page>
      <Sheet open={sheet === "gender"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.gender}>
        <OptionList options={GENDERS.map((g) => ({ value: g, label: t.ob.p.genders[g] }))} value={gender as never} onSelect={(v) => { setGender(v); setSheet(null); }} />
      </Sheet>
      <Sheet open={sheet === "country"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.nationality}>
        <SearchBox value={q} onChange={setQ} placeholder={t.ob.p.searchCountry} />
        <OptionList options={countries.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()))} value={nat} onSelect={(v) => { setNat(v); setSheet(null); }} />
      </Sheet>
      <Sheet open={sheet === "city"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.city}>
        <SearchBox value={q} onChange={setQ} placeholder={t.ob.p.searchCity} />
        {cities.isLoading ? <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
          : cities.isError ? <div className="px-6"><Notice tone="error">{t.common.networkError}</Notice></div>
          : <OptionList options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name, sub: [c.region, countryName(c.country_code, lang)].filter(Boolean).join(" · ") }))}
              value={city.id} onSelect={(v) => { const c = cities.data!.find((x) => x.id === v)!; setCity({ id: v, label: `${c.name}${c.region ? `, ${c.region}` : ""}` }); setSheet(null); }} />}
      </Sheet>
    </>
  );
}

/** My sports (Figma B4.3): the three cards of the sign-up. Leaving a sport keeps its rating. */
export function SportsScreen({ discipline, onSaved }: { discipline: Discipline | null; onSaved: () => void }) {
  const { t } = useAppLang();
  const [sel, setSel] = useState<Discipline | null>(discipline);
  const [saving, setSaving] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  async function save() {
    if (!sel || sel === discipline || saving) return;
    setSaving(true); setMsg(null);
    try { await athleteService.setDiscipline(sel); onSaved(); setMsg({ tone: "success", text: t.acc.saved }); } catch { setMsg({ tone: "error", text: t.common.networkError }); } finally { setSaving(false); }
  }
  return (
    <Page title={t.acc.sports} onSubmit={save} action={<PrimaryButton type="submit" disabled={!sel || sel === discipline} loading={saving}>{!sel ? t.ob.d.need : sel === discipline ? t.acc.noChanges : t.acc.save}</PrimaryButton>}>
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
      <Field id="email-new" label={t.acc.emailNew} hint={t.acc.emailNote}><TextInput id="email-new" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Page>
  );
}

/** Change password (Figma B4.10): the current one is checked first; who forgot it, or signed up with Apple or Google, gets the link by email. */
export function PasswordScreen({ email }: { email: string }) {
  const { t } = useAppLang();
  const [now, setNow] = useState(""); const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState<null | "save" | "reset">(null); const [msg, setMsg] = useState<Msg>(null);
  const missing = !now ? t.acc.pwNeedNow : !isStrongPassword(pw) ? t.auth.errPassword.replace(/\.$/, "") : pw !== pw2 ? t.auth.errMatch.replace(/\.$/, "") : null;
  async function save() {
    if (missing || busy) return;
    setBusy("save"); setMsg(null);
    try { await authService.signIn(email, now); } catch { setBusy(null); return setMsg({ tone: "error", text: t.acc.pwWrong }); }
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

/** Privacy (Figma B4.11): today only the legal texts; the switches arrive when the database has those choices. */
export function PrivacyScreen({ privacy, saving, error, onPrivacy, blocked = [], onUnblock }: {
  privacy?: Privacy | undefined; saving?: boolean; error?: boolean; onPrivacy?: ((p: Privacy) => void) | undefined;
  blocked?: { userId: string; username: string; bib: number | null }[]; onUnblock?: ((userId: string) => void) | undefined;
}) {
  const { t } = useAppLang();
  const switches = [["public_profile", t.acc.pPublic, t.acc.pPublicHint], ["show_in_rankings", t.acc.pRank, t.acc.pRankHint], ["accept_followers", t.acc.pFollow, ""], ["photo_consent", t.acc.pPhoto, t.acc.pPhotoHint]] as const;
  const row = "flex min-h-14 items-center justify-between gap-3 px-5 text-[1.0625rem] hover:bg-muted/50";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.acc.privacy} to="/app/settings" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {privacy && (
          <div className="divide-y overflow-hidden rounded-3xl border">
            {switches.map(([k, label, hint]) => (
              <label key={k} htmlFor={k} className="flex min-h-16 cursor-pointer items-center justify-between gap-4 px-5 py-2.5">
                <span><span className="block">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
                <Switch id={k} checked={privacy[k]} disabled={saving} onCheckedChange={(v) => onPrivacy?.({ ...privacy, [k]: v })} />
              </label>
            ))}
          </div>
        )}
        {error && <Notice tone="error">{t.common.networkError}</Notice>}
        {legalVisible && (
          <div className="divide-y overflow-hidden rounded-3xl border">
            <Link to={LEGAL_PATH.privacy} className={row}>{t.acc.privacyPolicy}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
            <Link to={LEGAL_PATH.terms} className={row}>{t.acc.terms}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
          </div>
        )}
        <p className="px-1 text-[0.9375rem] text-muted-foreground">{t.acc.privacyNow}</p>
        {blocked.length > 0 && (
          <section>
            <h2 className="px-4 pb-2 pt-2 text-sm text-muted-foreground">{t.acc.blocked}</h2>
            <ul className="divide-y overflow-hidden rounded-3xl border">
              {blocked.map((a) => (
                <li key={a.userId} className="flex min-h-14 items-center justify-between gap-3 px-5">
                  <span className="truncate text-[1.0625rem]">{a.username}{a.bib != null && <span className="ml-2 text-sm text-muted-foreground">#{a.bib}</span>}</span>
                  <button type="button" onClick={() => onUnblock?.(a.userId)} className="min-h-11 shrink-0 px-2 text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline">{t.acc.unblock}</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

/** Invite a friend (Figma B7b): the personal link, to copy or share. The prizes are not automatic yet. */
export function InviteScreen({ code }: { code: string }) {
  const { t } = useAppLang();
  const [copied, setCopied] = useState(false);
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/signup?invite=${code}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* the link stays readable on screen */ } };
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.acc.invite} to="/app/settings" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        <section className="rounded-[1.75rem] bg-primary p-6 text-white">
          <p className="text-[1.0625rem]">{t.acc.inviteBody}</p>
          <p className="mt-3 text-sm text-white/85">{t.acc.inviteNote}</p>
        </section>
        <section className="rounded-[1.75rem] border-[1.5px] p-5">
          <h2 className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">{t.acc.inviteLink}</h2>
          <p className="mt-2 select-all break-all text-[1.0625rem]">{link}</p>
        </section>
        <PrimaryButton type="button" onClick={copy}><Copy className="size-5" aria-hidden />{copied ? t.acc.copied : t.acc.copy}</PrimaryButton>
        {canShare && <PrimaryButton type="button" variant="outline" onClick={() => { navigator.share({ url: link, text: t.acc.inviteShare }).catch(() => {}); }}><Share2 className="size-5" aria-hidden />{t.acc.share}</PrimaryButton>}
      </div>
    </main>
  );
}
