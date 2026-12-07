import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, ExternalLink } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { dateParts, hasRules, startLeagues, type AppEvent } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import {
  cancelInfo, emergencyProblem, euros, priceFor, signupBar, signupState,
  type CancelInfo, type CancelOutcome, type RegisterError, type RegisterOutcome, type Registration,
} from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { PhotoConsent } from "./Events";
import { BackHeader, Checkbox, Field, Notice, PrimaryButton, Sheet, TextInput } from "./ui";

/**
 * Full signup to a race (Figma C3–C5 and C7; database docs/sql/19): the bar under the race page, the signup form with
 * the emergency contact, what comes after (signed up, payment awaited, waiting list) and the cancel sheet.
 * Everything here is drawn from `event_registration`: the rules are the database's.
 */
const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const card = "rounded-3xl border p-5";
/** Sits just above the tab bar of the app layout (3.5rem + its bottom safe area + 1px border), like the bar of the free confirmation. */
const barCls = "sticky z-20 space-y-2 border-t bg-background/95 px-4 py-3 backdrop-blur";
const barStyle = { bottom: "calc(3.5rem + max(env(safe-area-inset-bottom), 1rem) + 1px)" };
const offCls = "flex min-h-14 w-full items-center justify-center rounded-2xl bg-muted px-4 text-center text-base font-semibold text-muted-foreground";
/** A link that looks like the main button: the payment page is another site and opens in a new tab. */
const payCls = "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Day and time of a deadline, in Italian time: "sabato 13 nov" and "09:00". */
function useWhen() {
  const { lang } = useAppLang();
  return (iso: string) => { const d = dateParts(iso, lang); return { date: `${d.weekday} ${d.day} ${d.month}`, time: d.time }; };
}

function PayLink({ url, children }: { url: string | null; children: ReactNode }) {
  const { t } = useAppLang();
  return url
    ? <a href={url} target="_blank" rel="noopener noreferrer" className={payCls}>{children}<ExternalLink className="size-5" aria-hidden /></a>
    : <button type="button" disabled className={offCls}>{t.reg.noPayLink}</button>;
}

/** What the last cancel answered, kept by the page to say it once the sheet is closed. */
export type Left = { outcome: CancelOutcome; kind: CancelInfo["kind"]; cents: number };

/**
 * Bottom bar of a race with full signup: sign up (with the price), join the waiting list, take an offered spot, pay,
 * cancel; switched off, saying why, before the opening, after the closing and once the race has started.
 */
export function RegisterBar({ event: e, reg: r, loading, onRetry, saving, left, cancelError, onStart, onCancel }: {
  event: AppEvent; reg: Registration | null | undefined; loading?: boolean | undefined;
  /** Set when my registration could not be read. */
  onRetry?: (() => void) | undefined;
  saving: boolean; left?: Left | null | undefined; cancelError?: "started" | "generic" | null | undefined;
  /** Opens the signup form (also to join the waiting list or to take an offered spot). */
  onStart: () => void; onCancel: (info: CancelInfo) => void;
}) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const when = useWhen();
  const [leaving, setLeaving] = useState(false);
  if (loading) return <div className={barCls} style={barStyle}><PrimaryButton loading disabled>{t.common.loading}</PrimaryButton></div>;
  if (!r) return (
    <div className={barCls} style={barStyle}>
      {onRetry ? <><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></> : <button type="button" disabled className={offCls}>{tr.offClosed}</button>}
    </div>
  );
  const state = signupState(r, e), bar = signupBar(state);
  if (!bar) return null;
  const price = priceFor(r.priceCents, { half: r.halfCredits, free: r.freeCredits }, false);
  const mine = euros(r.myPriceCents ?? price.cents, lang);
  const off = bar.off === "not_open" ? fmt(tr.offNotOpen, when(r.opensAt)) : bar.off === "closed" ? tr.offClosed : bar.off === "paused" ? tr.offPaused : bar.off === "started" ? t.ev.started : bar.off === "removed" ? t.ev.removed : null;
  const note =
    state === "open" ? (price.credit === "half_price" ? fmt(tr.halfNote, { p: euros(price.cents, lang), full: euros(r.priceCents, lang) }) : null)
    : state === "full" ? fmt(tr.fullNote, { a: r.taken, b: r.capacity ?? r.taken })
    : state === "waiting" ? (r.waitingPosition ? fmt(tr.waitingNote, { n: r.waitingPosition }) : tr.waitingNoteAny)
    : state === "waiting_closed" ? tr.waitingClosedNote
    : state === "offered" && r.offeredUntil ? fmt(tr.offeredNote, when(r.offeredUntil))
    : state === "pending_payment" ? fmt(tr.pendingNote, { p: mine })
    : null;
  const outcome = !left ? null
    : left.kind === "leave" ? tr.outLeft : left.kind === "decline" ? tr.outDeclined
    : left.outcome === "refund" ? fmt(tr.outRefund, { p: euros(left.cents, lang) }) : left.outcome === "no_refund" ? tr.outNoRefund : tr.outCancelled;
  return (
    <div className={barCls} style={barStyle}>
      {cancelError ? <Notice tone="error">{cancelError === "started" ? tr.cancelStarted : tr.cancelError}</Notice>
        // What the cancel did is said only while nothing new has happened: once signed up again, the bar speaks of that.
        : outcome && (state === "open" || state === "full" || bar.off) ? <Notice tone="success">{outcome}</Notice> : null}
      {note && <Notice>{note}</Notice>}
      {off && <button type="button" disabled className={offCls}>{off}</button>}
      {bar.primary === "signup" && <PrimaryButton disabled={saving} onClick={onStart}>{r.priceCents > 0 ? fmt(tr.signupPrice, { p: euros(price.cents, lang) }) : tr.signup}</PrimaryButton>}
      {bar.primary === "waitlist" && <PrimaryButton disabled={saving} onClick={onStart}>{tr.waitlist}</PrimaryButton>}
      {bar.primary === "accept" && <PrimaryButton disabled={saving} onClick={onStart}>{tr.accept}</PrimaryButton>}
      {bar.primary === "pay" && <PayLink url={r.paymentUrl}>{tr.payNow}</PayLink>}
      {bar.secondary && (
        <PrimaryButton variant={bar.secondary === "decline" ? "ghost" : "outline"} loading={saving} onClick={() => setLeaving(true)}>
          {bar.secondary === "leave" ? tr.leave : bar.secondary === "decline" ? tr.decline : tr.cancel}
        </PrimaryButton>
      )}
      {state === "open" && <p className="text-center text-xs text-muted-foreground">{fmt(tr.closesNote, when(r.closesAt))}</p>}
      {bar.secondary && <CancelSheet event={e} reg={r} open={leaving} onOpenChange={setLeaving} saving={saving} onYes={(info) => { onCancel(info); setLeaving(false); }} />}
    </div>
  );
}

/**
 * "Annullare l'iscrizione?" (Figma C7): says before the tap whether the money comes back (within the deadline) or not,
 * and what happens to the credit used. The same sheet leaves the waiting list or gives up an offered spot.
 */
function CancelSheet({ event: e, reg: r, open, onOpenChange, saving, onYes }: { event: AppEvent; reg: Registration; open: boolean; onOpenChange: (o: boolean) => void; saving: boolean; onYes: (info: CancelInfo) => void }) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const when = useWhen();
  const info = cancelInfo(r);
  const deadline = when(r.refundUntil), p = euros(r.myPriceCents ?? r.priceCents, lang);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const body =
    info.kind === "leave" ? tr.leaveBody : info.kind === "decline" ? tr.declineBody : info.kind === "unpaid" ? tr.cancelUnpaid
    : info.kind === "refund" ? fmt(tr.cancelRefund, { ...deadline, p }) : info.kind === "no_refund" ? fmt(tr.cancelNoRefund, deadline) : tr.cancelNothing;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={info.kind === "leave" ? tr.leaveTitle : info.kind === "decline" ? tr.declineTitle : tr.cancelTitle}>
      <div className="space-y-3 px-6 pb-2">
        <div className="text-muted-foreground">
          <p>{[e.title, d ? `${d.day} ${d.month}` : null, d?.time].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 text-foreground">{body}</p>
          {info.credit && <p className="mt-1">{info.credit === "back" ? tr.creditBack : fmt(tr.creditLost, deadline)}</p>}
        </div>
        <PrimaryButton className="bg-destructive text-white" disabled={saving} onClick={() => onYes(info)}>{info.kind === "leave" ? tr.leaveYes : info.kind === "decline" ? tr.declineYes : tr.cancelYes}</PrimaryButton>
        <PrimaryButton variant="outline" onClick={() => onOpenChange(false)}>{info.kind === "leave" ? tr.leaveNo : tr.cancelNo}</PrimaryButton>
      </div>
    </Sheet>
  );
}

export type SignupInput = { league: League | null; emergencyName: string; emergencyPhone: string; useFree: boolean; photos: boolean };
type SignupDone = { outcome: RegisterOutcome; photosFailed: boolean };

/**
 * The signup form (Figma C3): the race and its price, the league I start with, my bib, the emergency contact (always
 * required), the photo consent, the rules to accept when the race has them, a free race to use if I have one, the
 * total. The button says what is missing. Once sent it becomes the page that says how it went (`done`).
 */
export function SignupScreen({ event: e, reg: r, mode, bib, name, ratings, own, contact, photos: savedPhotos, saving, error, done, onSubmit, onBack }: {
  event: AppEvent; reg: Registration;
  /** A free spot, the waiting list (the race is full) or an offered spot to take. */
  mode: "open" | "full" | "offered";
  bib: number | null | undefined; name: string; ratings: { discipline: string; rating: number; league: string }[];
  /** My leagues for the sport of the race: I start only with my own, except where the race has a single start. */
  own: League[];
  /** The emergency contact of «Dati personali», once it has been read: it fills the two fields until I type. */
  contact?: { name: string | null; phone: string | null } | undefined;
  /** My current choice on race photos (undefined while it is not known): never ticked for me. */
  photos: boolean | undefined; saving: boolean; error: RegisterError | null; done: SignupDone | null;
  onSubmit: (v: SignupInput) => void; onBack: () => void;
}) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const when = useWhen();
  const [pick, setPick] = useState<League | null>(null);
  const [typedName, setName] = useState<string | null>(null);
  const [typedPhone, setPhone] = useState<string | null>(null);
  const [photosPick, setPhotos] = useState<boolean | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [wantFree, setWantFree] = useState(false);

  // A race without starts takes any league: mine. With starts, only my own among them (one start takes everyone).
  const options = e.waves.length > 0 ? startLeagues(e, own) : [...new Set(own)];
  const league = options.length === 1 ? options[0]! : pick && options.includes(pick) ? pick : r.league && options.includes(r.league) ? r.league : null;
  if (done) return <SignupResult event={e} reg={r} name={name} bib={bib} league={r.league ?? league} done={done} onBack={onBack} />;

  // What I typed, else the contact of an earlier signup to this race, else the one in my personal details.
  const emName = typedName ?? r.emergencyName ?? contact?.name ?? "", emPhone = typedPhone ?? r.emergencyPhone ?? contact?.phone ?? "";
  const photos = photosPick ?? savedPhotos ?? false;
  const waitlist = mode === "full", rules = hasRules(e);
  const canUseFree = !waitlist && r.priceCents > 0 && r.freeCredits > 0;
  const price = priceFor(r.priceCents, { half: r.halfCredits, free: r.freeCredits }, canUseFree && wantFree);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const rating = league ? ratings.find((x) => x.league === league && (e.discipline === "both" || x.discipline === e.discipline))?.rating : undefined;
  const contactProblem = emergencyProblem(emName, emPhone);
  const missing =
    options.length === 0 ? t.ev.noOwnStart : !league ? tr.needLeague
    : contactProblem === "name" ? tr.needName : contactProblem === "phone" ? tr.needPhone : contactProblem === "phoneFormat" ? tr.needPhoneFormat
    : rules && !accepted ? tr.needRules : null;
  const refundPast = Date.parse(r.refundUntil) <= Date.now();

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tr.title} onBack={onBack} />
      <form className="flex flex-1 flex-col" noValidate onSubmit={(ev) => { ev.preventDefault(); if (!missing && !saving) onSubmit({ league, emergencyName: emName, emergencyPhone: emPhone, useFree: canUseFree && wantFree, photos }); }}>
        <div className="flex-1 space-y-3 px-4 pb-6 pt-2">
          <section className={cn(card, "flex items-start justify-between gap-4")}>
            <div className="min-w-0">
              <h2 className="text-xl font-medium leading-tight">{e.title}</h2>
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">{[d ? `${d.day} ${d.month}` : t.ev.dateTbd, d?.time, e.location].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="shrink-0 text-xl font-medium tabular-nums">{r.priceCents > 0 ? euros(r.priceCents, lang) : tr.freeRace}</p>
          </section>

          <section className={card}>
            <h2 className={cn(label, "text-muted-foreground")}>{tr.startWith}</h2>
            {options.length > 1 ? (
              <div role="group" aria-label={tr.leagueChoose} className="mt-2 flex flex-wrap gap-2">
                {options.map((l) => (
                  <button key={l} type="button" aria-pressed={league === l} onClick={() => setPick(l)}
                    className={cn("min-h-11 rounded-full border-[1.5px] px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", league === l ? "border-foreground bg-foreground text-background" : "border-border")}>{t.leagues[l]}</button>
                ))}
              </div>
            ) : (
              <p className="mt-1 flex items-center gap-2 font-semibold">
                {league && <span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--league-${league})` }} aria-hidden />}
                {league ? (rating != null ? fmt(tr.leagueRating, { league: t.leagues[league], n: rating }) : t.leagues[league]) : t.ev.noOwnStart}
              </p>
            )}
            <p className="mt-3 border-t pt-3 text-sm"><span className="text-muted-foreground">{tr.bib}: </span><span className="font-semibold tabular-nums">{bib ? `#${bib}` : tr.noBib}</span></p>
          </section>

          <section className="space-y-2 pt-2">
            <h2 className={cn(label, "px-1 text-muted-foreground")}>{tr.emergencyTitle} · {tr.emergencyRequired}</h2>
            <Field id="reg-em-name" label={tr.emergencyName}>
              <TextInput id="reg-em-name" value={emName} onChange={(ev) => setName(ev.target.value)} maxLength={120} autoComplete="off" required />
            </Field>
            <Field id="reg-em-phone" label={tr.emergencyPhone} hint={tr.emergencySub}>
              <TextInput id="reg-em-phone" type="tel" inputMode="tel" value={emPhone} onChange={(ev) => setPhone(ev.target.value)} maxLength={30} autoComplete="off" required invalid={contactProblem === "phoneFormat"} />
            </Field>
          </section>

          <section className={cn(card, "space-y-2 py-3")}>
            <PhotoConsent id="reg-photos" checked={photos} onChange={setPhotos} />
            {rules && (
              <div className="flex min-h-11 items-center justify-between gap-3 border-t pt-2">
                <Checkbox id="reg-rules" checked={accepted} onChange={setAccepted}><span className="text-foreground">{tr.rules}</span></Checkbox>
                <Link to="/app/rules" className="inline-flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline">{tr.rulesRead}<ChevronRight className="size-4" aria-hidden /></Link>
              </div>
            )}
          </section>

          {canUseFree && (
            <label htmlFor="reg-free" className={cn(card, "flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3")}>
              <span><span className="block font-medium">{tr.useFree}</span><span className="block text-xs text-muted-foreground">{r.freeCredits === 1 ? tr.useFreeSub1 : fmt(tr.useFreeSubN, { n: r.freeCredits })}</span></span>
              <Switch id="reg-free" checked={wantFree} disabled={saving} onCheckedChange={setWantFree} />
            </label>
          )}

          <section className={card}>
            <div className="flex items-baseline justify-between gap-4 text-[1.0625rem] font-medium">
              <span>{price.credit === "free" ? tr.totalFree : price.credit === "half_price" ? tr.totalHalf : tr.total}</span>
              <span className="tabular-nums">{euros(price.cents, lang)}</span>
            </div>
            {waitlist ? <p className="mt-1 text-sm text-muted-foreground">{tr.totalWait}</p>
              : price.credit === "half_price" && <p className="mt-1 text-sm text-muted-foreground">{fmt(tr.halfAuto, { p: euros(price.cents, lang), full: euros(r.priceCents, lang) })}</p>}
          </section>
          {!waitlist && price.cents > 0 && <p className="px-1 text-center text-xs text-muted-foreground">{fmt(refundPast ? tr.refundPassed : tr.refundUntil, when(r.refundUntil))}</p>}
        </div>

        <div className={barCls} style={barStyle}>
          {error && <Notice tone="error">{tr.errors[error]}</Notice>}
          <PrimaryButton type="submit" loading={saving} disabled={!!missing}>{missing ?? (waitlist ? tr.ctaWait : price.cents > 0 ? tr.ctaPay : tr.cta)}</PrimaryButton>
        </div>
      </form>
    </main>
  );
}

/**
 * After the signup (Figma C4 and C5): signed up, payment awaited (with the link of the external page: the spot is held
 * and PEAQ confirms the payment), or on the waiting list.
 */
function SignupResult({ event: e, reg: r, name, bib, league, done, onBack }: { event: AppEvent; reg: Registration; name: string; bib: number | null | undefined; league: League | null; done: SignupDone; onBack: () => void }) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const pay = done.outcome === "pending_payment", wait = done.outcome === "waiting";
  const p = euros(r.myPriceCents ?? r.priceCents, lang);
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={pay ? tr.payTag : wait ? tr.waitTag : tr.doneTag} onBack={onBack} />
      <div className="flex-1 space-y-4 px-4 pb-6 pt-2">
        <section className={cn("rounded-[1.75rem] p-6", pay ? "bg-primary text-primary-foreground" : wait ? "bg-muted" : "bg-success text-white")}>
          <p className={cn(label, "flex items-center gap-1.5")}>{!pay && !wait && <Check className="size-4" aria-hidden />}{pay ? tr.payTag : wait ? tr.waitTag : tr.doneTag}</p>
          <p className="mt-2 text-[2rem] font-medium leading-[1.08]">{pay ? tr.payTitle : wait ? tr.waitTitle : name ? fmt(tr.doneTitle, { name }) : tr.doneTitleNoName}</p>
        </section>
        <section className={card}>
          <h2 className="text-xl font-medium leading-tight">{e.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{[d ? `${d.day} ${d.month}` : t.ev.dateTbd, d?.time, e.location].filter(Boolean).join(" · ")}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 border-t pt-4">
            <div><dt className={cn(label, "text-muted-foreground")}>{tr.startWith}</dt><dd className="mt-0.5 flex items-center gap-2 font-semibold">{league && <span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--league-${league})` }} aria-hidden />}{league ? t.leagues[league] : "—"}</dd></div>
            <div><dt className={cn(label, "text-muted-foreground")}>{tr.bibShort}</dt><dd className="mt-0.5 font-semibold tabular-nums">{bib ? `#${bib}` : "—"}</dd></div>
          </dl>
        </section>
        <p className="px-1 text-[0.9375rem] text-muted-foreground">{pay ? fmt(tr.payBody, { p }) : wait ? tr.waitBody : tr.doneBody}</p>
        {done.photosFailed && <Notice tone="error">{tr.photosError}</Notice>}
      </div>
      <div className={barCls} style={barStyle}>
        {pay && <PayLink url={r.paymentUrl}>{fmt(tr.payPrice, { p })}</PayLink>}
        <PrimaryButton variant={pay ? "ghost" : "primary"} onClick={onBack}>{tr.toEvent}</PrimaryButton>
      </div>
    </main>
  );
}
