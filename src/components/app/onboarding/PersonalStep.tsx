import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { Body, BottomBar, Field, Notice, OptionList, PrimaryButton, SearchBox, SelectButton, Sheet, TextInput, Title } from "../ui";
import { useAppLang } from "@/lib/app/i18n";
import { accountService } from "@/lib/app/account";
import { athleteService, errorCode } from "@/lib/app/athlete";
import { countryName } from "@/lib/app/countries";
import { LEGAL_VERSION } from "@/lib/app/legalVersion";
import { isAdult, isValidUsername } from "@/lib/app/validation";
import { useOb } from "./context";

const GENDERS = ["male", "female", "non_binary", "undisclosed"] as const;

function maxDob() { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); }

export function PersonalStep() {
  const { t, lang } = useAppLang();
  const { draft, setDraft, goTo, data, legalAtSignup } = useOb();
  const locked = !!data.profile?.onboarding_completed_at;
  const username = draft.username ?? "";
  const [sheet, setSheet] = useState<null | "gender" | "city">(null);
  const [q, setQ] = useState("");
  // "error": the check itself failed (weak signal). It says so, with «Riprova», instead of asking for a name already written.
  const [uState, setUState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid" | "error">("idle");
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dobTouched, setDobTouched] = useState(false);

  useEffect(() => {
    if (!username) return setUState("idle");
    if (!isValidUsername(username)) return setUState("invalid");
    setUState("checking");
    const id = setTimeout(async () => {
      try { setUState((await athleteService.usernameAvailable(username)) ? "ok" : "taken"); } catch { setUState("error"); }
    }, 400);
    return () => clearTimeout(id);
  }, [username, tries]);

  const cities = useQuery({ queryKey: ["cities", q], queryFn: () => athleteService.searchCities(q), enabled: sheet === "city" });

  const dobOk = !!draft.dob && isAdult(draft.dob);
  const valid = uState === "ok" && dobOk && !!draft.gender && !!draft.cityId;
  // What the switched-off button says: the first thing still missing.
  const need = t.ob.p.need;
  const missing = uState === "checking" ? t.ob.p.checking : uState === "error" ? need.check : uState !== "ok" ? need.username : !draft.dob ? need.dob : !dobOk ? t.ob.p.dobErr.replace(/\.$/, "") : !draft.gender ? need.gender : need.city;

  async function next() {
    if (!valid || saving) return;
    setSaving(true); setErr(null);
    try {
      await accountService.savePersonal({ username, dob: draft.dob!, gender: draft.gender!, cityId: draft.cityId! });
      // The profile exists now: the Terms and Privacy accepted before (the sign-up box, or the one above Apple and
      // Google) are saved with their version, once. Only when that box was the current version: an account made with an
      // older text (the old site, or before a new version) saves nothing here, and the app's Terms and Privacy screen
      // asks after the sign-up. A failure doesn't stop the sign-up either: the app asks again later.
      if (draft.legal !== LEGAL_VERSION && legalAtSignup === LEGAL_VERSION) await accountService.acceptLegal(LEGAL_VERSION).then(() => setDraft({ legal: LEGAL_VERSION }), () => {});
      await goTo(2);
    } catch (e) {
      const c = errorCode(e);
      if (c === "username_taken") setUState("taken");
      // "blocked_word" (docs/sql/49): the username has a word of the blocked list.
      else setErr(c === "underage" ? t.ob.p.dobErr : c === "username_locked" ? t.ob.p.errLocked : c === "blocked_word" ? t.ob.p.errBlocked : t.common.networkError);
    } finally { setSaving(false); }
  }

  const uStatus = { idle: null, checking: <span className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" />{t.ob.p.checking}</span>,
    ok: <span className="flex items-center gap-1 text-xs font-medium text-success"><Check className="size-3" />{t.ob.p.available}</span>,
    taken: <span className="flex items-center gap-1 text-xs font-medium text-destructive"><X className="size-3" />{t.ob.p.taken}</span>,
    invalid: <span className="text-xs font-medium text-destructive">{t.ob.p.invalidUser}</span>, error: null }[uState];

  return (
    <>
      <Body>
        <Title>{t.ob.p.title}</Title>
        <div className="space-y-3">
          <Field id="username" label={t.ob.p.username} status={uStatus} hint={t.ob.p.usernameHint}>
            <TextInput id="username" autoComplete="nickname" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} disabled={locked}
              value={username} ok={uState === "ok"} invalid={uState === "taken" || uState === "invalid"}
              onChange={(e) => setDraft({ username: e.target.value.toLowerCase().replace(/\s/g, "") })} />
          </Field>
          {uState === "error" && (
            <div className="space-y-3">
              <Notice tone="error">{t.common.networkError}</Notice>
              <PrimaryButton variant="outline" onClick={() => setTries((n) => n + 1)}>{t.common.retry}</PrimaryButton>
            </div>
          )}
          <Field id="dob" label={t.ob.p.dob} error={dobTouched && draft.dob && !dobOk ? t.ob.p.dobErr : null}>
            <TextInput id="dob" type="date" autoComplete="bday" max={maxDob()} min="1900-01-01" value={draft.dob ?? ""} invalid={dobTouched && !!draft.dob && !dobOk}
              onChange={(e) => setDraft({ dob: e.target.value })} onBlur={() => setDobTouched(true)} />
          </Field>
          <Field id="gender" label={t.ob.p.gender}>
            <SelectButton id="gender" placeholder={t.ob.p.choose} value={draft.gender ? t.ob.p.genders[draft.gender as keyof typeof t.ob.p.genders] : undefined} onClick={() => setSheet("gender")} />
          </Field>
          {/* The note on the city sits at the foot of the list of cities, as in Figma A8 «menu City». */}
          <Field id="city" label={t.ob.p.city}>
            <SelectButton id="city" placeholder={t.ob.p.choose} value={draft.cityLabel} onClick={() => { setQ(""); setSheet("city"); }} />
          </Field>
          {err && <Notice tone="error">{err}</Notice>}
        </div>
      </Body>
      <BottomBar><PrimaryButton onClick={next} disabled={!valid} loading={saving}>{valid ? t.common.continue : missing}</PrimaryButton></BottomBar>

      <Sheet open={sheet === "gender"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.gender}>
        <OptionList options={GENDERS.map((g) => ({ value: g, label: t.ob.p.genders[g] }))} value={draft.gender as never} onSelect={(v) => { setDraft({ gender: v }); setSheet(null); }} />
      </Sheet>
      <Sheet open={sheet === "city"} onOpenChange={(o) => !o && setSheet(null)} title={t.ob.p.city}>
        <SearchBox value={q} onChange={setQ} placeholder={t.ob.p.searchCity} />
        {cities.isLoading ? <div role="status" className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-muted-foreground" /><span className="sr-only">{t.common.loading}</span></div>
          : cities.isError ? <div className="px-6"><Notice tone="error">{t.common.networkError}</Notice></div>
          : <OptionList options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name, sub: [c.region, countryName(c.country_code, lang)].filter(Boolean).join(" · ") }))}
              value={draft.cityId} onSelect={(v) => { const c = cities.data!.find((x) => x.id === v)!; setDraft({ cityId: v, cityLabel: `${c.name}${c.region ? `, ${c.region}` : ""}` }); setSheet(null); }} />}
        <p className="px-6 pb-6 pt-3 text-[0.8125rem] text-muted-foreground">{t.ob.p.cityHint}</p>
      </Sheet>
    </>
  );
}
