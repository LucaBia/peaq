import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EventDetail, type Rsvp } from "@/components/app/Events";
import { lobbyInBar, OfferCard, RegisterBar, registerPill, SignupScreen, type Left, type SignupInput } from "@/components/app/EventSignup";
import { Notice, PrimaryButton } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, hasStarted, signupIsFull, type AppEvent } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import { canSignUp, registerError, registrationService, signupState, type CancelInfo, type RegisterOutcome } from "@/lib/app/registration";

// "events_" keeps this page a sibling of the Events list (same tab bar) instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId")({
  head: () => ({ meta: [
    { title: "Gara — PEAQ" }, { name: "description", content: "Dettaglio della gara PEAQ." },
    { property: "og:title", content: "Gara — PEAQ" }, { property: "og:description", content: "Dettaglio della gara PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  // "?step=signup" is the signup form of a race with full signup: in the address, so the back button closes it.
  validateSearch: (s: Record<string, unknown>): { step?: "signup" } => (s["step"] === "signup" ? { step: "signup" } : {}),
  component: Page,
});

/** My leagues for the sport of the race (Collina while I have no rating): I start only with my own (docs/sql/18). */
const ownLeagues = (ratings: { discipline: string; league: string }[], event: AppEvent): League[] =>
  ((ls: League[]) => (ls.length ? ls : ["collina" as League]))(ratings.filter((r) => event.discipline === "both" || r.discipline === event.discipline).map((r) => r.league as League));

function Page() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { t } = useAppLang();
  // Asked here too, together with the race: the pages below read it from the same cache without waiting for the race first.
  useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const fromDb = useQuery({ queryKey: ["events", "published", eventId], queryFn: () => eventsService.getPublished(eventId) });
  const event = fromDb.data;

  if (fromDb.isLoading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  if (!event) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={fromDb.isError ? "error" : "muted"}>{fromDb.isError ? t.common.networkError : t.ev.notFound}</Notice>
      <Link to="/app/events"><PrimaryButton tabIndex={-1}>{t.ev.backToEvents}</PrimaryButton></Link>
    </div>
  );
  // A race with full signup (price, credits, waiting list) has its own page logic; every other race keeps the free confirmation.
  return event.signup === "register" ? <RegisterPage key={event.id} event={event} /> : <ConfirmPage event={event} />;
}

/** A race without signup from the app, or with the free confirmation (the pilot): docs/sql/10 and 12. */
function ConfirmPage({ event }: { event: AppEvent }) {
  const eventId = event.id;
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });

  // My place in the race is asked for every race (an admin can add athletes by hand to any of them); the bar that confirms
  // shows only where athletes pick their start league, and open or closed is the admin's switch on the race.
  const signup = useQuery({ queryKey: ["event-signup", eventId, user.id], queryFn: () => eventsService.signup(eventId) });
  // My result is asked for once the race is over for me, and also for anyone still "confirmed" or "checked in" after the start:
  // publishing results leaves the registration of a disqualified athlete as it was (docs/sql/11), so only the result says it.
  const status = signup.data?.status ?? "";
  const done = ["finished", "dnf", "dns"].includes(status) || (hasStarted(event) && (status === "confirmed" || status === "checked_in"));
  const result = useQuery({ queryKey: ["event-result", eventId, user.id], queryFn: () => eventsService.myResult(eventId, user.id), enabled: done });
  // My current choice on race photos: the same query (and key) as the Privacy page, so the two always agree.
  const privacy = useQuery({ queryKey: ["privacy", user.id], queryFn: () => accountService.privacy() });
  const save = useMutation({
    mutationFn: async (v: { league: League; photos: boolean } | null) => {
      if (!v) return eventsService.cancel(eventId);
      await eventsService.confirm(eventId, v.league);
      // The photo choice is saved only when it changed (unknown: only a tick), after the race: a failure here never undoes the confirmation.
      const before = privacy.data?.photo_consent;
      if (before === undefined ? v.photos : v.photos !== before) {
        try { await eventsService.setPhotoConsent(v.photos); } catch { throw new Error("photos"); }
      }
    },
    // Returned, so the buttons stay busy until the fresh state has arrived (no second tap on stale buttons).
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ["event-signup", eventId] }), qc.invalidateQueries({ queryKey: ["events"] }), qc.invalidateQueries({ queryKey: ["my-events"] }),
      qc.invalidateQueries({ queryKey: ["privacy"] }),
    ]),
  });
  const message = (save.error as { message?: string } | null)?.message ?? "";
  const rsvp: Rsvp | undefined = signup.data
    ? { name: athlete.data?.profile?.username ?? "", status: signup.data.status, league: signup.data.league, taken: signup.data.taken, open: event.signupOpen, saving: save.isPending,
        photos: privacy.data?.photo_consent,
        own: ownLeagues(athlete.data?.ratings ?? [], event),
        // "closed" is also the database's answer once the race has started: then say that, not "confirmations closed".
        error: save.isError && (signupIsFull(save.error) ? "full" : /\bclosed\b/.test(message) ? (hasStarted(event) ? "started" : "closed") : message === "photos" ? "photos" : /not_your_league/.test(message) ? "notMine" : "generic"),
        onConfirm: (league, photos) => save.mutate({ league, photos }), onCancel: () => save.mutate(null) }
    : undefined;

  return (
    <EventDetail event={event} bib={athlete.data?.profile?.bib_number} rsvp={rsvp} rsvpLoading={signup.isLoading}
      onRsvpRetry={signup.isError ? () => signup.refetch() : undefined} onBibRetry={athlete.isError && !athlete.data ? () => athlete.refetch() : undefined} result={result.data} />
  );
}

/**
 * A race with full signup (docs/sql/19). The page reads `event_registration` (my status, the price after my credits, the
 * dates that count for me) and sends three things: the signup, the cancel, and the choice on photos.
 */
function RegisterPage({ event }: { event: AppEvent }) {
  const eventId = event.id;
  const { user } = Route.useRouteContext();
  const { step } = Route.useSearch();
  const { t, lang } = useAppLang();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["athlete", user.id], queryFn: () => athleteService.loadAll(user.id) });
  const reg = useQuery({ queryKey: ["event-registration", eventId, user.id], queryFn: () => registrationService.get(eventId) });
  // The numbers of docs/sql/24 (same key as the Events tab): the waiting list in the "sold out" label and the opening date
  // for everyone. An extra: without them (also before the script has been run) the page says a little less.
  const summaries = useQuery({ queryKey: ["events", "summaries"], queryFn: eventsService.summaries, retry: false });
  const summary = summaries.data?.[eventId];
  // The cancel sheet lives in the bar and is opened from there or from the "…" menu of the page.
  const [leaving, setLeaving] = useState(false);
  // Same keys as the Privacy and Dati personali pages, so they always agree. The contact is read only for the form.
  const privacy = useQuery({ queryKey: ["privacy", user.id], queryFn: () => accountService.privacy() });
  const details = useQuery({ queryKey: ["details", user.id], queryFn: () => accountService.details(), enabled: step === "signup" });
  const status = reg.data?.status ?? "";
  const over = ["finished", "dnf", "dns"].includes(status) || (hasStarted(event) && (status === "confirmed" || status === "checked_in"));
  const result = useQuery({ queryKey: ["event-result", eventId, user.id], queryFn: () => eventsService.myResult(eventId, user.id), enabled: over });
  const refresh = () => Promise.all([["event-registration", eventId], ["events"], ["my-events"], ["privacy"], ["details"], ["credits"]].map((queryKey) => qc.invalidateQueries({ queryKey })));

  // How the signup went, until the athlete leaves the page that says it; what the last cancel answered, for the bar.
  const [done, setDone] = useState<{ outcome: RegisterOutcome; photosFailed: boolean } | null>(null);
  const [left, setLeft] = useState<Left | null>(null);
  const signup = useMutation({
    mutationFn: async (v: SignupInput) => {
      const outcome = await registrationService.register(eventId, v);
      // From here on the spot is taken: nothing below may undo it or hide it.
      let photosFailed = false;
      const before = privacy.data?.photo_consent;
      if (before === undefined ? v.photos : v.photos !== before) {
        try { await eventsService.setPhotoConsent(v.photos); } catch { photosFailed = true; }
      }
      // The contact also goes to «Dati personali», where the race staff reads it; only when those have been read
      // (never over a first and last name that are not known here).
      const d = details.data;
      if (d && (d.emergency_contact_name !== v.emergencyName.trim() || d.emergency_contact_phone !== v.emergencyPhone.trim())) {
        try { await accountService.saveDetails({ ...d, emergency_contact_name: v.emergencyName.trim(), emergency_contact_phone: v.emergencyPhone.trim() }); } catch { /* the registration has it anyway */ }
      }
      return { outcome, photosFailed };
    },
    // The fresh registration first (it carries the payment link), then the page that says how it went.
    onSuccess: async (x) => { setLeft(null); await refresh(); setDone(x); },
    // "already", "closed"…: what is on screen may be old.
    onError: () => refresh(),
  });
  const cancel = useMutation({
    mutationFn: async (info: CancelInfo) => ({ outcome: await registrationService.cancel(eventId), kind: info.kind, cents: reg.data?.myPriceCents ?? 0 }),
    onSuccess: setLeft,
    onSettled: refresh,
  });

  const r = reg.data ?? null;
  const state = r ? signupState(r, event) : null;
  const username = athlete.data?.profile?.username ?? "", bib = athlete.data?.profile?.bib_number;
  const own = ownLeagues(athlete.data?.ratings ?? [], event);
  const toDetail = () => { setDone(null); signup.reset(); void navigate({ search: {}, replace: true }); };

  if (step === "signup" && r && state && (done || canSignUp(state))) return (
    <SignupScreen event={event} reg={r} mode={canSignUp(state) ? state : "open"} bib={bib} name={username} ratings={athlete.data?.ratings ?? []} own={own}
      contact={details.data ? { name: details.data.emergency_contact_name, phone: details.data.emergency_contact_phone } : undefined}
      photos={privacy.data?.photo_consent} saving={signup.isPending} error={signup.isError ? registerError(signup.error) : null} done={done}
      onSubmit={(v) => signup.mutate(v)} onBack={toDetail} />
  );
  // The ticket and the "you are in" card read the same shape as the free confirmation; the bar is the one of the full signup.
  const rsvp: Rsvp | undefined = r
    ? { name: username, status: r.status, league: r.league, taken: r.taken, open: event.signupOpen, saving: cancel.isPending, photos: privacy.data?.photo_consent, own, error: false, onConfirm: () => {}, onCancel: () => {} }
    : undefined;
  const cancelCode = registerError(cancel.error);
  return (
    <EventDetail event={event} bib={bib} rsvp={rsvp} rsvpLoading={reg.isLoading} onBibRetry={athlete.isError && !athlete.data ? () => athlete.refetch() : undefined} result={result.data}
      pill={result.data ? null : registerPill(t, lang, state, r, summary)}
      top={state === "offered" && r ? <OfferCard reg={r} onExpire={() => void reg.refetch()} /> : undefined}
      lobbyInBar={!result.data && lobbyInBar(state, event)}
      menuCancel={!result.data && (state === "confirmed" || state === "pending_payment") ? { label: t.reg.cancel, onClick: () => setLeaving(true) } : undefined}
      // With my result out (a disqualification too) there is nothing left to decide.
      bar={result.data ? null : (
        <RegisterBar event={event} reg={r} loading={reg.isLoading} onRetry={reg.isError && !reg.data ? () => reg.refetch() : undefined} saving={cancel.isPending}
          leaving={leaving} onLeaving={setLeaving} opensAtAll={summary?.opensAtAll}
          left={left} cancelError={cancel.isError ? (cancelCode === "closed" ? "started" : "generic") : null}
          onStart={() => { cancel.reset(); signup.reset(); void navigate({ search: { step: "signup" } }); }} onCancel={(info) => cancel.mutate(info)} />
      )} />
  );
}
