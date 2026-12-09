import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { Checkbox, Field, Notice, PrimaryButton, TextInput } from "./ui";
import { fmt, useAppLang } from "@/lib/app/i18n";
import type { DocState } from "@/lib/app/documents";
import { RACE_TZ } from "@/lib/app/events";
import { membershipError, membershipProblem, membershipService, normalizeTaxCode, TAX_CODE_RE, type MembershipForm } from "@/lib/app/membership";
import { cn } from "@/lib/utils";

/** The small label above a card's title (Figma C3, Membership, Tessera PEAQ: 12 px Light, upper case). */
const cap = "text-xs uppercase tracking-[0.08em] text-muted-foreground";
const box = "rounded-[1.75rem] border-[1.5px] p-5";

/** "14 mar 2027" (or "2 set" without the year), from a day ("2027-03-14") or an instant. */
export function useDay() {
  const { lang } = useAppLang();
  return (s: string, year = true) => new Date(s.length === 10 ? `${s}T12:00:00Z` : s)
    .toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: RACE_TZ });
}

// Label colours with dark text on a light tint of the state colour (contrast 4.5:1). The green of Figma (#15803D) on
// its tint stops at 4.4:1: the text takes the darker green of the success messages (6.2:1).
const TONE: Record<DocState | "waiting", string> = {
  none: "", approved: "bg-[#15803d]/10 text-[#166534]", pending: "bg-[#f58214]/15 text-[#8a4100]", waiting: "bg-[#f5c800]/25 text-[#6b5500]",
  expired: "bg-destructive/10 text-destructive", rejected: "bg-destructive/10 text-destructive", no_expiry: "bg-destructive/10 text-destructive",
};

/** One document as Figma shows it (C3, Membership): what it is, its state in words, a coloured label, then a line of detail. */
export function StatusCard({ label, title, badge, tone, foot, alert, children }: {
  label: string; title: string; badge?: string | undefined; tone: DocState | "waiting"; foot?: ReactNode; alert?: boolean | undefined; children?: ReactNode;
}) {
  return (
    <section className={cn(box, alert && "border-destructive")}>
      <p className={cap}>{label}</p>
      <h2 className="mt-1 text-[1.375rem] font-medium">{title}</h2>
      {badge && <span className={cn("mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[0.8125rem] font-medium", TONE[tone])}>{tone === "approved" && <Check className="size-3.5" aria-hidden />}{badge}</span>}
      {foot && <p className="mt-2 text-[0.8125rem] text-muted-foreground">{foot}</p>}
      {children}
    </section>
  );
}

/**
 * Tessera PEAQ (Figma «N · B4 – Tessera PEAQ»): 1 the details for the card (name, date of birth from the profile,
 * place of birth, tax code, address: only these), 2 what the card is and two consents (never ticked beforehand),
 * 3 request received. `page` is Settings › Tessera PEAQ (an open request shows step 3 straight away); without it the
 * flow sits inside the sign-up card (Figma A9c) and `onCancel` closes it.
 * Until docs/sql/28 is in the database the request can't be sent: the flow says so instead.
 */
export function MembershipFlow({ userId, onDone, onCancel, page }: { userId: string; onDone: () => void; onCancel?: (() => void) | undefined; page?: boolean | undefined }) {
  const { t } = useAppLang();
  const tp = t.profilo.peaq, td = t.profilo.doc;
  const day = useDay();
  const qc = useQueryClient();
  const state = useQuery({ queryKey: ["membership", userId], queryFn: () => membershipService.load(userId) });
  const pre = useQuery({ queryKey: ["membership-prefill", userId], queryFn: () => membershipService.prefill(userId) });
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [v, setV] = useState<MembershipForm>({ fullName: "", birthPlace: "", taxCode: "", address: "" });
  const [terms, setTerms] = useState(false), [privacy, setPrivacy] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // The name from the personal details fills the field once, if the athlete hasn't typed anything yet.
  useEffect(() => { if (pre.data?.fullName) setV((x) => (x.fullName ? x : { ...x, fullName: pre.data.fullName })); }, [pre.data]);

  if (state.isLoading || pre.isLoading) return <div role="status" className="flex flex-1 items-center justify-center py-10"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>;
  if (state.isError) return <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => state.refetch()}>{t.common.retry}</PrimaryButton></div>;
  if (!state.data?.available) return (
    <div className="space-y-3">
      <Notice>{tp.soonSub}</Notice>
      {onCancel && <PrimaryButton variant="outline" onClick={onCancel}>{td.cancel}</PrimaryButton>}
    </div>
  );

  const open = state.data.request?.status === "received" ? state.data.request : null;
  // Step 3, also when the page opens on a request already sent.
  if (step === 3 || (page && open)) {
    const when = sentAt ?? open?.created_at ?? new Date().toISOString();
    return (
      <div className="flex flex-1 flex-col gap-4">
        <StatusCard label={td.reqLabel} title={td.reqReceived} badge={td.reqWaiting} tone="waiting" foot={fmt(td.reqOn, { d: day(when) })} />
        <p className="px-1 text-[0.9375rem]">{tp.doneBody}</p>
        <div className="mt-auto pt-4"><PrimaryButton variant="outline" onClick={onDone}>{tp.done}</PrimaryButton></div>
      </div>
    );
  }

  const dob = pre.data?.dob ?? null;
  const problem = membershipProblem(v, dob);
  const cf = normalizeTaxCode(v.taxCode);
  const cfErr = cf.length >= 16 && !TAX_CODE_RE.test(cf) ? tp.errTax : null;
  const set = (k: keyof MembershipForm) => (e: React.ChangeEvent<HTMLInputElement>) => { setErr(null); setV({ ...v, [k]: e.target.value }); };

  async function send() {
    if (!terms || !privacy || problem) return;
    setBusy(true); setErr(null);
    try {
      await membershipService.request(v, { terms, privacy });
      setSentAt(new Date().toISOString()); setStep(3);
      void qc.invalidateQueries({ queryKey: ["membership", userId] });
    } catch (e) {
      const code = membershipError(e);
      setErr(code ? tp.errors[code] : t.common.networkError);
      // Already sent from another device: the open request is read again and shown.
      if (code === "already_requested") void qc.invalidateQueries({ queryKey: ["membership", userId] });
    } finally { setBusy(false); }
  }

  if (step === 1) return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="px-1 text-[0.9375rem]">{tp.step1}</p>
      <Field id="m-name" label={tp.fullName}><TextInput id="m-name" autoComplete="name" maxLength={120} value={v.fullName} onChange={set("fullName")} /></Field>
      <Field id="m-dob" label={tp.dob} status={<span className="text-[0.8125rem] normal-case tracking-normal text-muted-foreground">{tp.fromProfile}</span>} error={dob ? null : tp.dobMissing}>
        <TextInput id="m-dob" readOnly value={dob ? day(dob) : "—"} className="text-muted-foreground" />
      </Field>
      <Field id="m-place" label={tp.birthPlace}><TextInput id="m-place" maxLength={80} value={v.birthPlace} onChange={set("birthPlace")} /></Field>
      <Field id="m-cf" label={tp.taxCode} error={cfErr}><TextInput id="m-cf" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={20} invalid={!!cfErr} value={v.taxCode} onChange={set("taxCode")} /></Field>
      <Field id="m-addr" label={tp.address} hint={tp.addressHint}><TextInput id="m-addr" autoComplete="street-address" maxLength={200} value={v.address} onChange={set("address")} /></Field>
      <div className="mt-auto space-y-2 pt-4">
        <PrimaryButton onClick={() => setStep(2)} disabled={!!problem}>{problem ? tp.need[problem] : tp.next}</PrimaryButton>
        {onCancel && <PrimaryButton variant="ghost" onClick={onCancel}>{td.cancel}</PrimaryButton>}
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="px-1 text-[0.9375rem]">{tp.step2}</p>
      <section className={box}>
        <p className={cap}>{tp.cardCap}</p>
        <h2 className="mt-1 text-[1.375rem] font-medium">{tp.cardTitle}</h2>
        <ul className="mt-3 space-y-1.5 text-[0.8125rem]">{tp.perks.map((p) => <li key={p} className="flex items-center gap-2"><Check className="size-4 shrink-0" aria-hidden />{p}</li>)}</ul>
        <p className="mt-2 text-[0.8125rem] text-muted-foreground">{tp.cardNote}</p>
      </section>
      <div className="space-y-3 px-1">
        <Checkbox id="m-terms" checked={terms} onChange={setTerms}>{tp.terms}</Checkbox>
        <Checkbox id="m-privacy" checked={privacy} onChange={setPrivacy}>{tp.privacy}</Checkbox>
        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="ml-9 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">{t.legal.privacy}</a>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      <div className="mt-auto space-y-2 pt-4">
        <PrimaryButton onClick={send} loading={busy} disabled={!terms || !privacy}>{!terms || !privacy ? tp.needConsents : tp.send}</PrimaryButton>
        <PrimaryButton variant="ghost" onClick={() => { setErr(null); setStep(1); }} disabled={busy}>{tp.back}</PrimaryButton>
      </div>
    </div>
  );
}
