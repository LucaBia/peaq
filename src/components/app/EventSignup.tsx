import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, ExternalLink } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { dateParts, hasRules, singleStart, startLeagues, type AppEvent, type EventSummary } from "@/lib/app/events";
import { signupDrafts } from "@/lib/app/signupDraft";
import { offerLeft } from "@/lib/app/eventViews";
import { fmt, ordinal, useAppLang, type AppDict, type AppLang } from "@/lib/app/i18n";
import { lobbyPhaseAt } from "@/lib/app/lobby";
import type { League } from "@/lib/app/rating";
import {
  cancelInfo, CODE_MAX, emergencyProblem, euros, isCodeShape, nameProblem, priceFor, registrationService, signupBar, signupState,
  type CancelInfo, type CancelOutcome, type CodeCheck, type RegisterError, type RegisterOutcome, type Registration, type SignupState,
} from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { PhotoConsent, type Pill } from "./Events";
import { LobbyEntry } from "./Lobby";
import { CalendarSheet } from "./AddToCalendar";
import { NameFields, PausedBar, PauseBanner, useSignupErrorText } from "./EventExtras";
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
/** A switched-off button that says why: the colours of «Pulsante spento» (docs/04-design.md), as PrimaryButton when off. */
const offCls = "flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#eef0f4] px-4 text-center text-base font-semibold text-[#4a4f5c]";
/** A link that looks like the main button: the payment page is another site and opens in a new tab. */
const payCls = "flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Day and time of a deadline, in Italian time: "sab 13 nov" and "09:00", the short date of Figma (C3, C7). */
function useWhen() {
  const { lang } = useAppLang();
  return (iso: string) => { const d = dateParts(iso, lang); return { date: d.short, time: d.time }; };
}

function PayLink({ url, children }: { url: string | null; children: ReactNode }) {
  const { t } = useAppLang();
  return url
    ? <a href={url} target="_blank" rel="noopener noreferrer" className={payCls}>{children}<ExternalLink className="size-5" aria-hidden /></a>
    : <button type="button" disabled className={offCls}>{t.reg.noPayLink}</button>;
}

/**
 * The label under the title of a race with full signup (Figma C2 and C6): signed up, to pay, my place on the waiting
 * list, sold out (with the waiting list when the numbers of docs/sql/24 are there), signup not open yet or closed.
 */
export function registerPill(t: AppDict, lang: AppLang, state: SignupState | null, r: Registration | null, summary?: EventSummary | undefined): Pill | null {
  if (!state || !r) return null;
  const short = (iso: string) => { const d = dateParts(iso, lang); return `${d.day} ${d.month}`; };
  switch (state) {
    case "confirmed": case "checked_in": return { tone: "success", text: t.reg.registeredTag };
    case "pending_payment": return { tone: "info", text: t.races.mine.toPay };
    case "waiting": case "waiting_closed": return { tone: "info", text: r.waitingPosition ? fmt(t.ev.pillWaitingN, { n: ordinal(r.waitingPosition, lang) }) : t.races.mine.waiting };
    case "offered": return { tone: "info", text: t.ev.tagOffered };
    case "full": return { tone: "danger", text: [t.ev.tagFull, `${r.taken} / ${r.capacity ?? r.taken}`, summary && summary.waiting > 0 ? fmt(t.ev.waitingN, { n: summary.waiting }) : null].filter(Boolean).join(" · ") };
    // "For you from…" only when my Tappa really opens signup before the others.
    case "not_open": return { tone: "muted", text: fmt(summary?.opensAtAll && Date.parse(summary.opensAtAll) > Date.parse(r.opensAt) ? t.ev.pillEarly : t.ev.opensOn, { date: short(r.opensAt) }) };
    case "closed": return { tone: "muted", text: t.reg.offClosed };
    case "paused": return { tone: "muted", text: t.reg.offPaused };
    default: return null;
  }
}

/** Signed up and the lobby is open (Figma C6): the bar under the page is the lobby, and cancelling is in the "…" menu. */
export const lobbyInBar = (state: SignupState | null, e: AppEvent) => state === "confirmed" && lobbyPhaseAt(e.startsAt, Date.now()) === "open";

/**
 * A spot freed up for me from the waiting list (Figma «Posto liberato»): how long I have left to take it, counted down
 * to the deadline the database gave. The buttons («Prendi il posto», «Rinuncia al posto») are in the bar.
 */
export function OfferCard({ reg: r, onExpire }: { reg: Registration; /** Called once when the time runs out: the page reads the registration again. */ onExpire?: (() => void) | undefined }) {
  const { t } = useAppLang();
  const when = useWhen();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  const over = !!r.offeredUntil && Date.parse(r.offeredUntil) <= now;
  useEffect(() => { if (over) onExpire?.(); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r.offeredUntil) return null;
  const left = offerLeft(r.offeredUntil, now);
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-xl font-bold tracking-tight">{t.ev.offerTitle}</h2>
      <div className={card}>
        <p className={cn(label, "text-muted-foreground")}>{t.ev.offerTime}</p>
        <p className="mt-1 text-[2.5rem] font-semibold leading-none tabular-nums">{fmt(t.ev.offerLeft, { h: left.hours, m: left.minutes })}</p>
        <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-foreground" style={{ width: `${left.fraction * 100}%` }} /></div>
      </div>
      <p className="px-1 text-[0.9375rem] text-muted-foreground">{fmt(t.ev.offerBody, when(r.offeredUntil))}</p>
    </section>
  );
}

/** What the last cancel answered, kept by the page to say it once the sheet is closed. */
export type Left = { outcome: CancelOutcome; kind: CancelInfo["kind"]; cents: number };

/**
 * Bottom bar of a race with full signup: sign up (with the price), join the waiting list, take an offered spot, pay,
 * cancel; switched off, saying why, before the opening, after the closing and once the race has started. Once signed
 * up the bar is the lobby, when it is open (Figma C6), and cancelling is in the "…" menu of the page: the page then
 * opens the cancel sheet kept here (`leaving`).
 */
export function RegisterBar({ event: e, reg: r, loading, onRetry, saving, left, cancelError, onStart, onCancel, leaving: leavingProp, onLeaving, opensAtAll, pausedUntil }: {
  event: AppEvent; reg: Registration | null | undefined; loading?: boolean | undefined;
  /** The cancel sheet, when the page opens it too. */
  leaving?: boolean | undefined; onLeaving?: ((o: boolean) => void) | undefined;
  /** When signup opens for everyone (docs/sql/24), to say whether my date is an early one. */
  opensAtAll?: string | null | undefined;
  /** Signups paused after two races missed without cancelling (docs/sql/30): the main button is off until then. */
  pausedUntil?: string | null | undefined;
  /** Set when my registration could not be read. */
  onRetry?: (() => void) | undefined;
  saving: boolean; left?: Left | null | undefined; cancelError?: "started" | "generic" | null | undefined;
  /** Opens the signup form (also to join the waiting list or to take an offered spot). */
  onStart: () => void; onCancel: (info: CancelInfo) => void;
}) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const when = useWhen();
  const [ownLeaving, setOwnLeaving] = useState(false);
  const leaving = leavingProp ?? ownLeaving, setLeaving = onLeaving ?? setOwnLeaving;
  if (loading) return <div className={barCls} style={barStyle}><PrimaryButton loading disabled>{t.common.loading}</PrimaryButton></div>;
  if (!r) return (
    <div className={barCls} style={barStyle}>
      {onRetry ? <><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></> : <button type="button" disabled className={offCls}>{tr.offClosed}</button>}
    </div>
  );
  const state = signupState(r, e), bar = signupBar(state);
  if (!bar) return null;
  const sheet = bar.secondary && <CancelSheet event={e} reg={r} open={leaving} onOpenChange={setLeaving} saving={saving} onYes={(info) => { onCancel(info); setLeaving(false); }} />;
  const failed = cancelError ? <Notice tone="error">{cancelError === "started" ? tr.cancelStarted : tr.cancelError}</Notice> : null;
  if (state === "confirmed") {
    const lobby = lobbyInBar(state, e);
    if (!lobby && !failed) return <>{sheet}</>;
    return <div className={barCls} style={barStyle}>{failed}{lobby && <LobbyEntry eventId={e.id} startsAt={e.startsAt} status={r.status} />}{sheet}</div>;
  }
  const price = priceFor(r.priceCents, { half: r.halfCredits, free: r.freeCredits }, false);
  const mine = euros(r.myPriceCents ?? price.cents, lang);
  // Two races missed without cancelling: signing up, the waiting list and an offered spot wait for the end of the pause.
  const paused = !!pausedUntil && (bar.primary === "signup" || bar.primary === "waitlist" || bar.primary === "accept");
  // Before the opening: "for you… · for everyone…" only when my Tappa opens signup earlier; without the date for everyone, as before.
  const early = !!opensAtAll && Date.parse(opensAtAll) > Date.parse(r.opensAt);
  const notOpen = !opensAtAll ? fmt(tr.offNotOpen, when(r.opensAt)) : early ? fmt(t.ev.offEarly, { ...when(r.opensAt), all: when(opensAtAll).date }) : fmt(t.ev.offOpens, when(r.opensAt));
  const off = bar.off === "not_open" ? notOpen : bar.off === "closed" ? fmt(t.ev.offClosedSince, when(r.closesAt)) : bar.off === "paused" ? tr.offPaused : bar.off === "started" ? t.ev.started : bar.off === "removed" ? t.ev.removed : null;
  const note =
    state === "open" ? (price.credit === "half_price" ? fmt(tr.halfNote, { p: euros(price.cents, lang), full: euros(r.priceCents, lang) }) : null)
    : state === "full" ? fmt(tr.fullNote, { a: r.taken, b: r.capacity ?? r.taken })
    : state === "waiting" ? (r.waitingPosition ? fmt(tr.waitingNote, { n: ordinal(r.waitingPosition, lang) }) : tr.waitingNoteAny)
    : state === "waiting_closed" ? tr.waitingClosedNote
    : state === "pending_payment" ? fmt(tr.pendingNote, { p: mine })
    : null;
  const outcome = !left ? null
    : left.kind === "leave" ? tr.outLeft : left.kind === "decline" ? tr.outDeclined
    : left.outcome === "refund" ? fmt(tr.outRefund, { p: euros(left.cents, lang) }) : left.outcome === "no_refund" ? tr.outNoRefund : tr.outCancelled;
  return (
    <div className={barCls} style={barStyle}>
      {failed ? failed
        // What the cancel did is said only while nothing new has happened: once signed up again, the bar speaks of that.
        : outcome && (state === "open" || state === "full" || bar.off) ? <Notice tone="success">{outcome}</Notice> : null}
      {/* On the waiting list the note is white on black, as in Figma. */}
      {note && (state === "waiting" || state === "waiting_closed" ? <p role="status" className="rounded-2xl bg-foreground p-4 text-sm text-background">{note}</p> : <Notice>{note}</Notice>)}
      {off && <button type="button" disabled className={offCls}>{off}</button>}
      {paused ? <PausedBar until={pausedUntil!} label={bar.primary === "waitlist" ? tr.waitlist : bar.primary === "accept" ? tr.accept : tr.signup} /> : <>
        {bar.primary === "signup" && <PrimaryButton disabled={saving} onClick={onStart}>{r.priceCents > 0 ? fmt(tr.signupPrice, { p: euros(price.cents, lang) }) : tr.signup}</PrimaryButton>}
        {/* Figma C2 «Sold out»: the waiting list is a black button, the free spot a blue one. */}
        {bar.primary === "waitlist" && <PrimaryButton className="bg-foreground text-background" disabled={saving} onClick={onStart}>{tr.waitlist}</PrimaryButton>}
        {bar.primary === "accept" && <PrimaryButton disabled={saving} onClick={onStart}>{tr.accept}</PrimaryButton>}
      </>}
      {bar.primary === "pay" && <PayLink url={r.paymentUrl}>{tr.payNow}</PayLink>}
      {bar.secondary && (
        <PrimaryButton variant={bar.secondary === "decline" ? "ghost" : "outline"} loading={saving} onClick={() => setLeaving(true)}>
          {bar.secondary === "leave" ? tr.leave : bar.secondary === "decline" ? tr.decline : tr.cancel}
        </PrimaryButton>
      )}
      {state === "open" && !paused && <p className="text-center text-xs text-muted-foreground">{fmt(tr.closesNote, when(r.closesAt))}</p>}
      {sheet}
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
  const deadline = r.refundUntil ? when(r.refundUntil) : null, p = euros(r.myPriceCents ?? r.priceCents, lang);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const body =
    info.kind === "leave" ? tr.leaveBody : info.kind === "decline" ? tr.declineBody : info.kind === "unpaid" ? tr.cancelUnpaid
    : info.kind === "refund" ? (deadline ? fmt(tr.cancelRefund, { ...deadline, p }) : fmt(tr.cancelRefundTbd, { p })) : info.kind === "no_refund" && deadline ? fmt(tr.cancelNoRefund, deadline) : tr.cancelNothing;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={info.kind === "leave" ? tr.leaveTitle : info.kind === "decline" ? tr.declineTitle : tr.cancelTitle}>
      <div className="space-y-3 px-6 pb-2">
        <div className="text-muted-foreground">
          <p>{[e.title, d?.short, d?.time].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 text-foreground">{body}</p>
          {info.credit && <p className="mt-1">{info.credit === "back" || !deadline ? tr.creditBack : fmt(tr.creditLost, deadline)}</p>}
          {info.code && <p className="mt-1">{info.code === "back" || !deadline ? t.gara.code.back : fmt(t.gara.code.lost, deadline)}</p>}
        </div>
        <PrimaryButton className="bg-destructive text-white" disabled={saving} onClick={() => onYes(info)}>{info.kind === "leave" ? tr.leaveYes : info.kind === "decline" ? tr.declineYes : tr.cancelYes}</PrimaryButton>
        <PrimaryButton variant="outline" onClick={() => onOpenChange(false)}>{info.kind === "leave" ? tr.leaveNo : tr.cancelNo}</PrimaryButton>
      </div>
    </Sheet>
  );
}

export type SignupInput = { league: League | null; emergencyName: string; emergencyPhone: string; useFree: boolean; photos: boolean;
  /** The discount code, only when the database said it is the one that sets the price (docs/sql/27). */
  code?: string | null;
  /** First and last name, typed here when «Dati personali» had none: the page saves them before the signup (docs/sql/30). */
  name?: { first: string; last: string } | undefined };
type SignupDone = { outcome: RegisterOutcome; photosFailed: boolean };

/**
 * What was typed in the signup form when «Leggi ›» opened the rules: that page replaces the form, and coming back
 * would start it empty. Kept only in the memory of this page (never saved in the browser), by race, and given back
 * once when the form of the same race opens again. Not the rules box: accepting them is done again each time.
 */
type Draft = { pick: League | null; typedName: string | null; typedPhone: string | null; photosPick: boolean | null; wantFree: boolean; check: CodeCheck | null; first: string; last: string };
const drafts = signupDrafts as Map<string, Draft>;

/**
 * The signup form (Figma C3): the race and its price, the league I start with, my bib, the emergency contact (always
 * required), the photo consent, the rules to accept when the race has them, a free race to use if I have one, the
 * total. The button says what is missing. Once sent it becomes the page that says how it went (`done`).
 */
export function SignupScreen({ event: e, reg: r, mode, bib, name, ratings, own, contact, photos: savedPhotos, saving, error, done, onSubmit, onBack, needName, pausedUntil }: {
  event: AppEvent; reg: Registration;
  /** A free spot, the waiting list (the race is full) or an offered spot to take. */
  mode: "open" | "full" | "offered";
  bib: number | null | undefined; name: string; ratings: { discipline: string; rating: number; league: string }[];
  /** My leagues for the sport of the race: I start only with my own, except where the race has a single start. */
  own: League[];
  /** The emergency contact of «Dati personali», once it has been read: it fills the two fields until I type. */
  contact?: { name: string | null; phone: string | null } | undefined;
  /** My current choice on race photos (undefined while it is not known): never ticked for me. */
  photos: boolean | undefined; saving: boolean; error: RegisterError | "name_save" | null; done: SignupDone | null;
  onSubmit: (v: SignupInput) => void; onBack: () => void;
  /** «Dati personali» have no first and last name: the form asks for them (docs/sql/30). */
  needName?: boolean | undefined;
  /** Signups paused until then (docs/sql/30): the form says it and its button stays off. */
  pausedUntil?: string | null | undefined;
}) {
  const { t, lang } = useAppLang();
  const tr = t.reg;
  const when = useWhen();
  // What was typed before «Leggi ›» opened the rules comes back once (the rules box excepted: it is ticked again).
  const [draft] = useState(() => drafts.get(e.id));
  useEffect(() => { drafts.delete(e.id); }, [e.id]);
  const [pick, setPick] = useState<League | null>(draft?.pick ?? null);
  const [typedName, setName] = useState<string | null>(draft?.typedName ?? null);
  const [typedPhone, setPhone] = useState<string | null>(draft?.typedPhone ?? null);
  const [photosPick, setPhotos] = useState<boolean | null>(draft?.photosPick ?? null);
  const [accepted, setAccepted] = useState(false);
  const [wantFree, setWantFree] = useState(draft?.wantFree ?? false);
  const [check, setCheck] = useState<CodeCheck | null>(draft?.check ?? null);
  const [first, setFirst] = useState(draft?.first ?? "");
  const [last, setLast] = useState(draft?.last ?? "");
  const keepDraft = () => drafts.set(e.id, { pick, typedName, typedPhone, photosPick, wantFree, check, first, last });
  const errorText = useSignupErrorText();

  // A race without starts takes any league: mine. With starts, only my own among them (one start takes everyone).
  const options = e.waves.length > 0 ? startLeagues(e, own) : [...new Set(own)];
  const league = options.length === 1 ? options[0]! : pick && options.includes(pick) ? pick : r.league && options.includes(r.league) ? r.league : null;
  if (done) return <SignupResult event={e} reg={r} name={name} bib={bib} league={r.league ?? league} done={done} onBack={onBack} />;

  // What I typed, else the contact of an earlier signup to this race, else the one in my personal details.
  const emName = typedName ?? r.emergencyName ?? contact?.name ?? "", emPhone = typedPhone ?? r.emergencyPhone ?? contact?.phone ?? "";
  const photos = photosPick ?? savedPhotos ?? false;
  const waitlist = mode === "full", rules = hasRules(e);
  const canUseFree = !waitlist && r.priceCents > 0 && r.freeCredits > 0;
  const freeOn = canUseFree && wantFree;
  // The discount code (docs/sql/27): only for a paid race with a free spot. It never adds up with a credit: the
  // database said which one is better (`applied`), and the free race, when asked, always wins.
  const codesOn = !!r.codesOn && !waitlist && r.priceCents > 0;
  const okCheck = codesOn && check?.status === "ok" ? check : null;
  const codeApplied = !!okCheck && !freeOn && okCheck.applied === "code" && okCheck.codeCents != null;
  const price = codeApplied ? { cents: okCheck.codeCents!, credit: null } : priceFor(r.priceCents, { half: r.halfCredits, free: r.freeCredits }, freeOn);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const rating = league ? ratings.find((x) => x.league === league && (e.discipline === "both" || x.discipline === e.discipline))?.rating : undefined;
  const contactProblem = emergencyProblem(emName, emPhone);
  const namesMissing = needName ? nameProblem(first, last) : null;
  const missing =
    options.length === 0 ? t.ev.noOwnStart : !league ? tr.needLeague
    : namesMissing === "first" ? t.gare30.name.needFirst : namesMissing === "last" ? t.gare30.name.needLast
    : contactProblem === "name" ? tr.needName : contactProblem === "phone" ? tr.needPhone : contactProblem === "phoneFormat" ? tr.needPhoneFormat
    : rules && !accepted ? tr.needRules : null;
  const refundPast = r.refundUntil != null && Date.parse(r.refundUntil) <= Date.now();

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tr.title} onBack={onBack} />
      <form className="flex flex-1 flex-col" noValidate onSubmit={(ev) => { ev.preventDefault(); if (!missing && !saving && !pausedUntil) onSubmit({ league, emergencyName: emName, emergencyPhone: emPhone, useFree: freeOn, photos, ...(codeApplied ? { code: okCheck.code } : {}), ...(needName ? { name: { first: first.trim(), last: last.trim() } } : {}) }); }}>
        <div className="flex-1 space-y-3 px-4 pb-6 pt-2">
          {pausedUntil && <PauseBanner until={pausedUntil} />}
          <section className={cn(card, "flex items-start justify-between gap-4")}>
            <div className="min-w-0">
              <h2 className="text-xl font-medium leading-tight">{e.title}</h2>
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">{[d ? d.short : t.ev.dateTbd, d?.time, e.location].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="shrink-0 text-xl font-medium tabular-nums">{r.priceCents > 0 ? euros(r.priceCents, lang) : tr.freeRace}</p>
          </section>

          <section className={card}>
            <h2 className={cn(label, "text-muted-foreground")}>{tr.yourLeague}</h2>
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
                {/* Figma C3: «Passo · Rating bici 438» for a bike race. */}
                {league ? (singleStart(e) ? t.ev.singleStart : rating != null ? fmt(e.discipline === "bike" ? tr.leagueRatingBike : tr.leagueRating, { league: t.leagues[league], n: rating }) : t.leagues[league]) : t.ev.noOwnStart}
              </p>
            )}
            <p className="mt-3 border-t pt-3 text-sm"><span className="text-muted-foreground">{tr.bib}: </span><span className="font-semibold tabular-nums">{bib ? `#${bib}` : tr.noBib}</span></p>
            {/* Figma C3: small starts are merged once signups close, so the times of a race with several starts come later. */}
            {e.waves.length > 1 && <p className="mt-2 text-sm text-muted-foreground">{tr.timesLater}</p>}
          </section>

          {needName && (
            <section className="space-y-2 pt-2">
              <h2 className={cn(label, "px-1 text-muted-foreground")}>{t.gare30.name.title}</h2>
              <p className="px-1 text-sm text-muted-foreground">{t.gare30.name.body}</p>
              <NameFields first={first} last={last} onFirst={setFirst} onLast={setLast} idPrefix="reg-name" />
            </section>
          )}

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
                <Link to="/app/rules" search={{ gara: e.id }} onClick={keepDraft} className="inline-flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline">{tr.rulesRead}<ChevronRight className="size-4" aria-hidden /></Link>
              </div>
            )}
          </section>

          {/* Figma C3: the cancel deadline right after the boxes, before the total. */}
          {!waitlist && price.cents > 0 && <p className="px-1 text-xs text-muted-foreground">{r.refundUntil ? fmt(refundPast ? tr.refundPassed : tr.refundUntil, when(r.refundUntil)) : tr.refundTbd}</p>}

          {canUseFree && (
            <label htmlFor="reg-free" className={cn(card, "flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3")}>
              <span><span className="block font-medium">{tr.useFree}</span><span className="block text-xs text-muted-foreground">{r.freeCredits === 1 ? tr.useFreeSub1 : fmt(tr.useFreeSubN, { n: r.freeCredits })}</span></span>
              <Switch id="reg-free" checked={wantFree} disabled={saving} onCheckedChange={setWantFree} />
            </label>
          )}

          <section className={card}>
            <div className="flex items-baseline justify-between gap-4 text-[1.0625rem] font-medium">
              <span>{codeApplied ? t.gara.code.total : price.credit === "free" ? tr.totalFree : price.credit === "half_price" ? tr.totalHalf : tr.total}</span>
              <span className="tabular-nums">{euros(price.cents, lang)}</span>
            </div>
            {waitlist ? <p className="mt-1 text-sm text-muted-foreground">{tr.totalWait}</p>
              : price.credit === "half_price" && <p className="mt-1 text-sm text-muted-foreground">{fmt(tr.halfAuto, { p: euros(price.cents, lang), full: euros(r.priceCents, lang) })}</p>}
          </section>
          {codesOn && <CodeBox eventId={e.id} priceCents={r.priceCents} freeOn={freeOn} check={check} onCheck={setCheck} disabled={saving} />}
        </div>

        <div className={barCls} style={barStyle}>
          {error && <Notice tone="error">{error === "name_required" ? errorText("name") : error === "name_save" ? errorText("nameSave") : error === "absences_pause" ? errorText("pause", pausedUntil) : tr.errors[error]}</Notice>}
          {pausedUntil ? <PausedBar until={pausedUntil} label={waitlist ? tr.ctaWait : price.cents > 0 ? tr.ctaPay : tr.cta} />
            : <PrimaryButton type="submit" loading={saving} disabled={!!missing}>{missing ?? (waitlist ? tr.ctaWait : price.cents > 0 ? tr.ctaPay : tr.cta)}</PrimaryButton>}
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
  const [calendar, setCalendar] = useState(false);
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
          <p className="mt-1 text-sm text-muted-foreground">{[d ? d.short : t.ev.dateTbd, d?.time, e.location].filter(Boolean).join(" · ")}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 border-t pt-4">
            <div><dt className={cn(label, "text-muted-foreground")}>{tr.startWith}</dt><dd className="mt-0.5 flex items-center gap-2 font-semibold">{league && !singleStart(e) && <span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--league-${league})` }} aria-hidden />}{league ? (singleStart(e) ? t.ev.singleStart : t.leagues[league]) : "—"}</dd></div>
            <div><dt className={cn(label, "text-muted-foreground")}>{tr.bibShort}</dt><dd className="mt-0.5 font-semibold tabular-nums">{bib ? `#${bib}` : "—"}</dd></div>
          </dl>
        </section>
        <p className="px-1 text-[0.9375rem] text-muted-foreground">
          {pay ? fmt(tr.payBody, { p }) : wait ? tr.waitBody : `${tr.doneBody} ${t.gara.after.lobby}`}
          {/* PEAQ sends no receipt: the payment goes through the external link, whose service sends it. */}
          {pay && ` ${t.gara.after.receipt}`}
        </p>
        {r.code && r.codeCents != null && !wait && <p className="px-1 text-sm text-muted-foreground">{fmt(t.gara.code.used, { code: r.code, p: euros(r.codeCents, lang) })}</p>}
        {done.photosFailed && <Notice tone="error">{tr.photosError}</Notice>}
        {!wait && <InviteCard />}
      </div>
      <div className={barCls} style={barStyle}>
        {pay && <PayLink url={r.paymentUrl}>{fmt(tr.payPrice, { p })}</PayLink>}
        <PrimaryButton variant={pay ? "ghost" : "primary"} onClick={onBack}>{tr.toEvent}</PrimaryButton>
        {/* Figma C5: «Aggiungi al calendario» under the button, once there is a spot (not on the waiting list). */}
        {!wait && e.startsAt && <button type="button" onClick={() => setCalendar(true)} className="mx-auto flex min-h-11 items-center px-3 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{t.gare30.calendar.add}</button>}
      </div>
      <CalendarSheet event={e} open={calendar} onOpenChange={setCalendar} />
    </main>
  );
}

/**
 * «Hai un codice sconto?» (Figma C3): a line under the total that opens a field. The code is checked by the database
 * (check_discount_code) before the signup, which says the price and whether a credit is the better deal.
 */
function CodeBox({ eventId, priceCents, freeOn, check, onCheck, disabled }: {
  eventId: string; priceCents: number; freeOn: boolean; check: CodeCheck | null; onCheck: (c: CodeCheck | null) => void; disabled?: boolean | undefined;
}) {
  const { t, lang } = useAppLang();
  const tc = t.gara.code;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const link = "mx-auto flex min-h-11 items-center gap-0.5 px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring";
  function apply() {
    if (busy || !isCodeShape(text)) return;
    setBusy(true); setFailed(false);
    registrationService.checkCode(eventId, text, false)
      .then(onCheck, () => { onCheck(null); setFailed(true); })
      .finally(() => setBusy(false));
  }
  function remove() { onCheck(null); setText(""); setFailed(false); setOpen(true); }

  if (check?.status === "ok") {
    const note = freeOn ? tc.freeWins
      : check.applied === "half_price" ? fmt(tc.creditBetter, { p: euros(check.finalCents ?? 0, lang) })
      : fmt(tc.ok, { code: check.code ?? "", p: euros(check.codeCents ?? 0, lang), full: euros(check.priceCents ?? priceCents, lang) });
    return (
      <div className="space-y-1">
        <Notice tone={freeOn || check.applied !== "code" ? "muted" : "success"}>{note}</Notice>
        <button type="button" disabled={disabled} onClick={remove} className={link}>{tc.remove}</button>
      </div>
    );
  }
  if (!open) return <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={link}>{tc.ask} {tc.add}<ChevronRight className="size-4" aria-hidden /></button>;
  const missing = !text.trim() ? tc.need : !isCodeShape(text) ? tc.shape : null;
  const problem = failed ? tc.errors.generic : check ? tc.errors[check.status] : null;
  return (
    <section className={cn(card, "space-y-2 py-3")}>
      <Field id="reg-code" label={tc.label}>
        <TextInput id="reg-code" value={text} maxLength={CODE_MAX} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="done"
          onChange={(ev) => { setText(ev.target.value); if (check || failed) { onCheck(null); setFailed(false); } }}
          onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); apply(); } }} invalid={!!problem} />
      </Field>
      {problem && <Notice tone="error">{problem}</Notice>}
      <PrimaryButton type="button" variant="outline" loading={busy} disabled={!!missing || disabled} onClick={apply}>{busy ? tc.checking : missing ?? tc.apply}</PrimaryButton>
    </section>
  );
}

/**
 * «Invita un amico» after the signup (Figma C5): opens the page with my personal invite link. Its name is the text on
 * it (who uses voice control says what they see). On the light blue the grey of the app is 4.3:1: a darker grey.
 */
function InviteCard() {
  const { t } = useAppLang();
  const ta = t.gara.after;
  return (
    <Link to="/app/invite" className="flex min-h-16 items-center justify-between gap-4 rounded-3xl bg-[#ebf0ff] p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <span className="min-w-0"><span className="block text-xl font-medium">{ta.inviteTitle}</span><span className="mt-1 block text-[0.8125rem] text-[#4a4f5c]">{ta.inviteBody}</span></span>
      <span className="inline-flex shrink-0 items-center text-sm font-semibold text-primary">{ta.invite}<ChevronRight className="size-4" aria-hidden /></span>
    </Link>
  );
}
