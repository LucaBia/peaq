import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Paperclip, ShieldCheck, Trash2 } from "lucide-react";
import { BackHeader, Checkbox, Field, Notice, OptionList, PrimaryButton, SelectButton, Sheet, TextInput } from "./ui";
import { MembershipFlow, StatusCard, useDay } from "./Membership";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { athleteService, type DocumentRow } from "@/lib/app/athlete";
import { CERT_SPORTS, docState, latestDoc, type CertSport } from "@/lib/app/documents";
import { membershipService, type MembershipRequest } from "@/lib/app/membership";
import { cn } from "@/lib/utils";

const ORGS = ["FIDAL", "UISP", "CSI", "FCI", "RUNCARD", "OTHER"] as const;
const orgLabel = (o: string | null | undefined) => (o === "RUNCARD" ? "Runcard" : !o || o === "OTHER" ? "—" : o);
const okFile = (f: File) => f.size <= 10 * 1024 * 1024 && ["application/pdf", "image/jpeg", "image/png"].includes(f.type);
const box = "rounded-[1.75rem] border-[1.5px] p-5";
const linkCls = "inline-flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function FilePick({ file, onFile, id }: { file: File | null; onFile: (f: File | null) => void; id: string }) {
  const { t } = useAppLang();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      {/* Out of the Tab order and hidden from screen readers: the button below is the one control, with its name. */}
      <input ref={ref} id={id} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      <button type="button" onClick={() => ref.current?.click()} className="flex min-h-14 w-full items-center gap-3 rounded-3xl border-[1.5px] border-dashed px-5 py-2 text-left text-sm hover:bg-muted">
        <Paperclip className="size-5 shrink-0 text-muted-foreground" /><span className={file ? "truncate" : "text-muted-foreground"}>{file?.name ?? t.ob.doc.file}</span>
      </button>
    </>
  );
}

/**
 * Medical certificates (one for athletics, one for cycling: docs/01) and the membership card, with the PEAQ card
 * request (docs/sql/28). Used by the onboarding step (A9c: `compact`, two cards that open) and by Settings › Documents
 * (`only` shows one of the two pages of Figma: Certificato medico, Tessera). `onDocs` hears every change.
 * `onPeaq` opens the PEAQ request as a page; without it (onboarding) the request opens in place.
 */
export function DocumentsForm({ userId, initial, onDocs, only, compact, onPeaq }: {
  userId: string; initial: DocumentRow[]; onDocs?: ((docs: DocumentRow[]) => void) | undefined;
  only?: "medical" | "card" | undefined; compact?: boolean | undefined; onPeaq?: (() => void) | undefined;
}) {
  const { t } = useAppLang();
  const td = t.profilo.doc;
  const day = useDay();
  const qc = useQueryClient();
  const [docs, setDocs] = useState<DocumentRow[]>(initial);
  // The open form: a certificate for one sport, or a card of another sports body.
  const [form, setForm] = useState<null | CertSport | "card">(null);
  const [file, setFile] = useState<File | null>(null); const [exp, setExp] = useState(""); const [ok, setOk] = useState(false);
  const [org, setOrg] = useState<string>(""); const [card, setCard] = useState("");
  const [orgSheet, setOrgSheet] = useState(false);
  const [open, setOpen] = useState<null | "medical" | "card">(null);
  const [peaqHere, setPeaqHere] = useState(false);
  const [withdraw, setWithdraw] = useState<null | "ask" | "busy">(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const membership = useQuery({ queryKey: ["membership", userId], queryFn: () => membershipService.load(userId) });
  // Changes made here are told to the parent once; a reload of the data (e.g. a review that arrived) replaces the list.
  const changed = useRef(false), cb = useRef(onDocs); cb.current = onDocs;
  const update = (fn: (d: DocumentRow[]) => DocumentRow[]) => { changed.current = true; setDocs(fn); };
  useEffect(() => { if (changed.current) { changed.current = false; cb.current?.(docs); } }, [docs]);
  useEffect(() => { setDocs(initial); }, [initial]);

  function openForm(f: null | CertSport | "card") { setForm(f); setFile(null); setExp(""); setOk(false); setOrg(""); setCard(""); setErr(null); }
  async function add() {
    if (!form || !ok) return;
    if (file && !okFile(file)) return setErr(t.ob.doc.errFile);
    setBusy(true); setErr(null);
    try {
      const row = await athleteService.uploadDocument(userId, form === "card"
        ? { type: "membership_card", file, organization: org, cardNumber: card, expiresOn: exp }
        : { type: "medical_certificate", sport: form, file, expiresOn: exp });
      update((d) => [...d, row]);
      openForm(null);
    } catch { setErr(t.common.networkError); } finally { setBusy(false); }
  }
  async function remove(d: DocumentRow) {
    setErr(null);
    try { await athleteService.removeDocument(d); update((x) => x.filter((y) => y.id !== d.id)); }
    catch (e) {
      // Refused: it was reviewed in the meantime. The parent hears it and reads the list again, with the new status.
      const reviewed = (e as { message?: string } | null)?.message === "document_not_removed";
      setErr(reviewed ? t.set.docReviewed : t.common.networkError);
      if (reviewed) cb.current?.(docs);
    }
  }
  async function withdrawRequest() {
    setWithdraw("busy"); setErr(null);
    try { await membershipService.withdraw(); await qc.invalidateQueries({ queryKey: ["membership", userId] }); setWithdraw(null); }
    catch { setWithdraw(null); setErr(t.common.networkError); }
  }
  const startPeaq = () => { if (onPeaq) onPeaq(); else { openForm(null); setPeaqHere(true); } };

  const removeBtn = (d: DocumentRow) => d.status === "pending" && (
    <button type="button" onClick={() => remove(d)} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline"><Trash2 className="size-4" aria-hidden />{t.ob.doc.remove}</button>
  );

  // ── Medical certificate, one card per sport (Figma C3).
  function certCard(sport: CertSport) {
    const d = latestDoc(docs, "medical_certificate", sport), s = docState(d);
    // Without an expiry date (old site) it doesn't count: «Da caricare di nuovo», with the reason (P80).
    const title = s === "none" ? td.toUpload : s === "rejected" || s === "no_expiry" ? td.uploadAgain : s === "expired" ? (d?.expires_on ? fmt(td.expiredOn, { d: day(d.expires_on) }) : td.badge.expired)
      : d?.expires_on ? fmt(td.validUntil, { d: day(d.expires_on) }) : td.inReview;
    const foot = s === "none" ? td.need[sport] : s === "rejected" && d?.review_note ? fmt(td.why, { r: d.review_note }) : s === "rejected" ? td.rejectedInfo
      : s === "no_expiry" ? td.noExpiryInfo
      : s === "expired" ? td.expiredInfo : s === "pending" ? `${fmt(td.uploadedOn, { d: day(d!.created_at, false) })} · ${td.pendingInfo}` : d ? fmt(td.uploadedOn, { d: day(d.created_at, false) }) : null;
    const action = s === "pending" ? null : s === "approved" ? td.replace : s === "none" ? td.uploadCta : td.uploadNew;
    return (
      <StatusCard key={sport} label={td.sport[sport]} title={title} badge={s === "none" ? undefined : td.badge[s]} tone={s} foot={foot} alert={s === "expired" || s === "rejected" || s === "no_expiry"}>
        {d && removeBtn(d)}
        {form === sport ? certForm(sport) : action && <button type="button" onClick={() => openForm(sport)} className={cn(linkCls, "mt-1")}>{action}<ChevronRight className="size-4" aria-hidden /></button>}
      </StatusCard>
    );
  }
  function certForm(sport: CertSport) {
    const need = !file ? t.ob.doc.needFile : !exp ? td.needExpiry : !ok ? t.ob.doc.needConsent : null;
    return (
      <div className="mt-4 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
        <p className="font-medium">{fmt(td.uploadTitle, { sport: td.sportName[sport] })}</p>
        <FilePick id={`file-${sport}`} file={file} onFile={setFile} />
        <Field id={`exp-${sport}`} label={td.expiry}><TextInput id={`exp-${sport}`} type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
        <ul className="space-y-1.5 px-1 text-[0.9375rem]">{[...td.rules, ...(sport === "run" ? [td.rulesBike] : [])].map((r) => <li key={r} className="flex gap-2.5"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />{r}</li>)}</ul>
        <Checkbox id={`ok-${sport}`} checked={ok} onChange={setOk}>{t.ob.doc.consentMed}</Checkbox>
        <PrimaryButton onClick={add} disabled={!!need} loading={busy}>{need ?? td.upload}</PrimaryButton>
        <PrimaryButton variant="ghost" onClick={() => openForm(null)} disabled={busy}>{td.cancel}</PrimaryButton>
      </div>
    );
  }
  const medical = (
    <div className="space-y-3">
      {CERT_SPORTS.map(certCard)}
      <p className="px-1 text-[0.9375rem] text-muted-foreground">{td.medInfo}</p>
    </div>
  );

  // ── Membership card (Figma «N · B4 – Membership»), with the PEAQ request.
  const req: MembershipRequest | null = membership.data?.request ?? null;
  const peaqAvailable = membership.data?.available === true;
  const cardDoc = latestDoc(docs, "membership_card"), cs = docState(cardDoc);
  const waiting = req?.status === "received";
  // A refusal is shown until something newer (a card added later) takes its place.
  const refused = req?.status === "rejected" && (!cardDoc || cardDoc.created_at < (req.handled_at ?? req.created_at)) ? req : null;
  const cardForm = () => {
    // The expiry is required for every document, cards of other sports bodies too (decided by Giovanni on 9 December, P80).
    const need = !org || !card.trim() ? t.ob.doc.needCard : !exp ? td.needExpiry : !ok ? t.ob.doc.needConsent : null;
    return (
      <div className="mt-4 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
        <Field id="org" label={t.ob.doc.org}><SelectButton id="org" placeholder={t.ob.p.choose} value={org ? orgLabel(org) : undefined} onClick={() => setOrgSheet(true)} /></Field>
        <Field id="card" label={t.ob.doc.cardNumber}><TextInput id="card" autoCapitalize="characters" maxLength={40} value={card} onChange={(e) => setCard(e.target.value)} /></Field>
        <Field id="card-exp" label={t.ob.doc.expiry}><TextInput id="card-exp" type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
        <FilePick id="card-file" file={file} onFile={setFile} />
        <Checkbox id="card-ok" checked={ok} onChange={setOk}>{t.ob.doc.consentCard}</Checkbox>
        <PrimaryButton onClick={add} disabled={!!need} loading={busy}>{need ?? t.ob.doc.add}</PrimaryButton>
        <PrimaryButton variant="ghost" onClick={() => openForm(null)} disabled={busy}>{td.cancel}</PrimaryButton>
      </div>
    );
  };
  const peaqOffer = peaqAvailable ? (
    <button type="button" onClick={startPeaq} className={cn(box, "flex w-full items-center justify-between gap-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
      <span><span className="block text-xl font-medium">{td.peaqTitle}</span><span className="mt-1 block text-[0.8125rem] text-muted-foreground">{td.peaqSub}</span></span>
      <span className="flex shrink-0 items-center text-[0.9375rem] font-medium text-primary">{refused ? td.reqAgain : td.peaqCta}<ChevronRight className="size-4" aria-hidden /></span>
    </button>
  ) : membership.data ? (
    // Not active yet: the dashed border and «In arrivo» say it, at full contrast (with opacity the grey text fell to 2.8:1).
    <section className={cn(box, "border-dashed")}>
      <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-medium">{t.profilo.peaq.soon}</h2><span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{t.common.comingSoon}</span></div>
      <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{t.profilo.peaq.soonSub}</p>
    </section>
  ) : null;
  const otherLink = form === "card" ? <div className={box}>{cardForm()}</div>
    : <button type="button" onClick={() => openForm("card")} className={linkCls}>{td.other}<ChevronRight className="size-4" aria-hidden /></button>;

  const cardPart = peaqHere ? (
    <MembershipFlow userId={userId} onDone={() => setPeaqHere(false)} onCancel={() => setPeaqHere(false)} />
  ) : (
    <div className="space-y-3">
      {waiting && (
        <StatusCard label={td.reqLabel} title={td.reqReceived} badge={td.reqWaiting} tone="waiting" foot={fmt(td.reqOn, { d: day(req.created_at) })}>
          <button type="button" onClick={() => setWithdraw("ask")} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium hover:underline">{td.reqWithdraw}</button>
        </StatusCard>
      )}
      {refused && <StatusCard label={td.reqLabel} title={td.reqRejected} badge={td.reqRejectedBadge} tone="rejected" alert foot={refused.reject_reason ? fmt(td.why, { r: refused.reject_reason }) : null} />}
      {cardDoc && (
        <StatusCard label={fmt(td.cardLabel, { org: orgLabel(cardDoc.organization) })} alert={cs === "expired" || cs === "rejected" || cs === "no_expiry"} tone={cs} badge={td.cardBadge[cs as "approved"]}
          title={cs === "rejected" || cs === "no_expiry" ? td.uploadAgain : cs === "expired" ? (cardDoc.expires_on ? fmt(td.cardExpiredOn, { d: day(cardDoc.expires_on) }) : td.cardBadge.expired)
            : cardDoc.expires_on ? fmt(td.cardValid, { d: day(cardDoc.expires_on) }) : td.inReview}
          foot={cs === "rejected" && cardDoc.review_note ? fmt(td.why, { r: cardDoc.review_note })
            : cardDoc.card_number ? (cs === "expired" || cs === "no_expiry" ? fmt(td.cardNumber, { n: cardDoc.card_number }) : fmt(td.cardNumberOn, { n: cardDoc.card_number, d: day(cardDoc.created_at, false) })) : null}>
          {removeBtn(cardDoc)}
        </StatusCard>
      )}
      {!waiting && (cs === "approved" ? (
        <>
          <p className="px-1 text-[0.9375rem]">{td.activeInfo}</p>
          {form === "card" ? <div className={box}>{cardForm()}</div> : <PrimaryButton variant="outline" onClick={() => openForm("card")}>{td.replaceCard}</PrimaryButton>}
        </>
      ) : cs === "expired" || cs === "no_expiry" ? (
        <>
          <p className="px-1 text-[0.9375rem]">{cs === "no_expiry" ? td.cardNoExpiryInfo : td.expiredCardInfo}</p>
          {form === "card" ? <div className={box}>{cardForm()}</div> : <PrimaryButton variant="outline" onClick={() => openForm("card")}>{td.uploadNewCard}</PrimaryButton>}
          {peaqOffer}
        </>
      ) : cs === "pending" ? null : (
        <>
          {!cardDoc && !refused && <p className="px-1 text-[0.9375rem]">{td.cardInfo}</p>}
          {peaqOffer}
          {!cardDoc && <p className="px-1 text-sm text-muted-foreground">{td.later}</p>}
          {otherLink}
        </>
      ))}
    </div>
  );

  // ── Onboarding (A9c): two cards whose title row opens the part underneath.
  const sumMed = () => {
    if (!docs.some((d) => d.doc_type === "medical_certificate")) return { sub: td.onb.medNone, done: false };
    const one = (s: CertSport) => { const d = latestDoc(docs, "medical_certificate", s), st = docState(d);
      return st === "none" ? td.toUpload.toLowerCase() : (st === "approved" || st === "pending") && d?.expires_on ? fmt(td.onb.until, { d: day(d.expires_on) }) : td.badge[st].toLowerCase(); };
    return { sub: fmt(td.onb.medSummary, { run: one("run"), bike: one("bike") }), done: true };
  };
  const sumCard = () => waiting ? { sub: td.onb.peaq, done: td.onb.requested } : cardDoc ? { sub: orgLabel(cardDoc.organization) === "—" ? t.ob.doc.membership : orgLabel(cardDoc.organization), done: td.onb.added }
    : { sub: t.ob.doc.membershipSub, done: null };
  const head = (k: "medical" | "card", title: string, sub: string, done: string | null, action: string) => (
    <button type="button" onClick={() => { setOpen(open === k ? null : k); openForm(null); setPeaqHere(false); }} aria-expanded={open === k}
      className="flex min-h-11 w-full items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
      <span><span className="block text-xl font-medium">{title}</span><span className="block text-[0.8125rem] text-muted-foreground">{sub}</span></span>
      {done ? <span className="flex shrink-0 items-center gap-1 text-[0.9375rem] font-medium text-[#15803d]"><Check className="size-4" aria-hidden />{done}</span>
        : <span className="flex shrink-0 items-center text-[0.9375rem] font-medium text-primary">{action}<ChevronRight className={cn("size-4 transition-transform", open === k && "rotate-90")} aria-hidden /></span>}
    </button>
  );

  const m = sumMed(), c = sumCard();
  return (
    <div className="space-y-4">
      {compact ? (
        <>
          <section className={box}>
            {head("medical", t.ob.doc.medical, m.sub, m.done ? td.onb.uploaded : null, t.ob.doc.upload)}
            {open === "medical" && <div className="mt-4">{medical}</div>}
          </section>
          <section className={box}>
            {head("card", t.ob.doc.membership, c.sub, c.done, td.onb.add)}
            {open === "card" && <div className="mt-4">{cardPart}</div>}
          </section>
        </>
      ) : (
        <>
          {only !== "card" && (only ? medical : <section className="space-y-3"><h2 className="px-1 text-[1.375rem] font-medium">{td.medTitle}</h2>{medical}</section>)}
          {only !== "medical" && (only ? cardPart : <section className="space-y-3"><h2 className="px-1 pt-2 text-[1.375rem] font-medium">{td.cardTitle}</h2>{cardPart}</section>)}
        </>
      )}
      <p className="flex gap-2 px-1 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />{t.ob.doc.privacy}</p>
      {err && <Notice tone="error">{err}</Notice>}

      <Sheet open={orgSheet} onOpenChange={setOrgSheet} title={t.ob.doc.org}>
        <OptionList options={ORGS.map((o) => ({ value: o, label: orgLabel(o) }))} value={org} onSelect={(v) => { setOrg(v); setOrgSheet(false); }} />
      </Sheet>
      <Sheet open={withdraw !== null} onOpenChange={(o) => { if (!o && withdraw !== "busy") setWithdraw(null); }} title={td.reqWithdraw}>
        <div className="space-y-3 px-6 pb-2">
          <p className="pb-2 text-muted-foreground">{td.reqWithdrawAsk}</p>
          <PrimaryButton onClick={withdrawRequest} loading={withdraw === "busy"}>{td.reqWithdrawYes}</PrimaryButton>
          <PrimaryButton variant="outline" disabled={withdraw === "busy"} onClick={() => setWithdraw(null)}>{td.reqKeep}</PrimaryButton>
        </div>
      </Sheet>
    </div>
  );
}

/** The friendly-races note of Figma A9c: none of this is needed for them. */
export function FriendlyNote() {
  const { t } = useAppLang();
  return <p className="rounded-3xl bg-primary/[0.07] p-4 text-[0.9375rem] text-primary"><strong>{t.ob.doc.friendly[0]}</strong>{t.ob.doc.friendly[1]}</p>;
}

/**
 * Settings › Documents. `doc` picks the page of Figma: «medical» (Certificato medico), «card» (Tessera), «peaq» (the
 * PEAQ card request, Tessera PEAQ 1–3); without it both documents on one page.
 */
export function DocumentsScreen({ userId, documents, onDocs, doc }: { userId: string; documents: DocumentRow[]; onDocs: (docs: DocumentRow[]) => void; doc?: "medical" | "card" | "peaq" | undefined }) {
  const { t } = useAppLang();
  const nav = useNavigate();
  const toCard = () => nav({ to: "/app/documents", search: { doc: "card" } });
  if (doc === "peaq") return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.profilo.peaq.title} onBack={toCard} />
      <div className="flex flex-1 flex-col px-4 pb-8 pt-2"><MembershipFlow userId={userId} page onDone={toCard} /></div>
    </main>
  );
  const title = doc === "medical" ? t.profilo.doc.medTitle : doc === "card" ? t.profilo.doc.cardTitle : t.set.documents;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={title} to="/app/settings" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {!doc && <p className="px-1 text-[0.9375rem] text-muted-foreground">{t.set.documentsSub}</p>}
        {/* Also on the two pages opened from Settings: the pilot and the friendly races need neither (docs/05). */}
        <FriendlyNote />
        <DocumentsForm userId={userId} initial={documents} onDocs={onDocs} only={doc} onPeaq={() => nav({ to: "/app/documents", search: { doc: "peaq" } })} />
      </div>
    </main>
  );
}
