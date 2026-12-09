import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { EventDetail, type Rsvp } from "@/components/app/Events";
import { lobbyInBar, OfferCard, RegisterBar, registerPill, SignupScreen, type Left, type SignupInput } from "@/components/app/EventSignup";
import { linkButton } from "@/components/app/EventsBrowse";
import { Notice } from "@/components/app/ui";
import { accountService } from "@/lib/app/account";
import { athleteService } from "@/lib/app/athlete";
import { eventsService, hasStarted, signupIsFull, type AppEvent } from "@/lib/app/events";
import { useAppLang, appDict } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import { activePause, canSignUp, hasName, pauseUntilOf, registerError, registrationService, signupState, type CancelInfo, type RegisterOutcome } from "@/lib/app/registration";

// "events_" keeps this page a sibling of the Events list (same tab bar) instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/app/events_/$eventId")({
  head: () => ({ meta: [
    { title: appDict.it.titles.event }, { name: "description", content: "Dettaglio della gara PEAQ." },
    { property: "og:title", content: "Gara — PEAQ" }, { property: "og:description", content: "Dettaglio della gara PEAQ." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  // "?step=signup" is the signup form of a race with full signup: in the address, so the back button closes it.
  validateSearch: (s: Record<string, unknown>): { step?: "signup" } => (s["step"] === "signup" ? { step: "signup" } : {}),
  component: Page,
});

/**
 * What docs/sql/30 adds to both kinds of race page: my pause after two races missed (an extra: without the script the
 * query fails and nothing changes), and the people I know with a spot, for the «Iscritti» row.
 */
function useRaceExtras(eventId: string, userId: string) {
  const absences = useQuery({ queryKey: ["absences", userId], queryFn: () => registrationService.absences(), retry: false });
  const friends = useQuery({ queryKey: ["event-friends", eventId, userId], queryFn: () => eventsService.friends(eventId), retry: false });
  return { pausedUntil: activePause(absences.data), friends: friends.data };
}

/**
 * «Dati personali» read again (same key as the page and the «Dati personali» screen), for saving the name when the page
 * could not read them: never write the first and last name over an emergency contact that is not known here.
 */
const readDetails = (qc: QueryClient, userId: string) => qc.fetchQuery({ queryKey: ["details", userId], queryFn: () => accountService.details() });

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

  if (fromDb.isLoading) return <div role="status" aria-label={t.common.loading} className="flex flex-1 items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /></div>;
  if (!event) return (
    <div className="space-y-4 p-6 pt-10">
      <Notice tone={fromDb.isError ? "error" : "muted"}>{fromDb.isError ? t.common.networkError : t.ev.notFound}</Notice>
      <Link to="/app/events" className={linkButton()}>{t.ev.backToEvents}</Link>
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
  // First and last name, asked at the first confirmation when «Dati personali» have none (docs/sql/30).
  const details = useQuery({ queryKey: ["details", user.id], queryFn: () => accountService.details() });
  const extras = useRaceExtras(eventId, user.id);
  const save = useMutation({
    mutationFn: async (v: { league: League; photos: boolean; name?: { first: string; last: string } | undefined } | null) => {
      if (!v) return eventsService.cancel(eventId);
      if (v.name) {
        // The rest of «Dati personali» (the emergency contact) is written back as it is: read again when the page has not got it.
        try {
          const d = details.data ?? await readDetails(qc, user.id);
          await accountService.saveDetails({ ...d, first_name: v.name.first, last_name: v.name.last });
        } catch { throw new Error("name_save"); }
      }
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
      qc.invalidateQueries({ queryKey: ["privacy"] }), qc.invalidateQueries({ queryKey: ["details"] }), qc.invalidateQueries({ queryKey: ["absences"] }),
      qc.invalidateQueries({ queryKey: ["event-friends", eventId] }),
    ]),
  });
  const message = (save.error as { message?: string } | null)?.message ?? "";
  const rsvp: Rsvp | undefined = signup.data
    ? { name: athlete.data?.profile?.username ?? "", status: signup.data.status, league: signup.data.league, taken: signup.data.taken, open: event.signupOpen, saving: save.isPending,
        photos: privacy.data?.photo_consent,
        own: ownLeagues(athlete.data?.ratings ?? [], event),
        // "closed" is also the database's answer once the race has started: then say that, not "confirmations closed".
        error: save.isError && (signupIsFull(save.error) ? "full" : /\bclosed\b/.test(message) ? (hasStarted(event) ? "started" : "closed") : message === "photos" ? "photos" : /not_your_league/.test(message) ? "notMine"
          : message === "name_required" ? "name" : message === "name_save" ? "nameSave" : message === "absences_pause" ? "pause" : "generic"),
        // While «Dati personali» are read the confirm waits (null); if they can't be read, the name is asked.
        needName: details.isLoading ? null : hasName(details.data) !== true,
        pausedUntil: extras.pausedUntil ?? (message === "absences_pause" ? pauseUntilOf(save.error) : null),
        onConfirm: (league, photos, name) => save.mutate({ league, photos, name }), onCancel: () => save.mutate(null) }
    : undefined;
  // The orange card only where I could still take a spot.
  const canStillConfirm = !!signup.data && (signup.data.status === null || signup.data.status === "cancelled_by_user") && !hasStarted(event) && event.signup === "choose_league";

  return (
    <EventDetail event={event} bib={athlete.data?.profile?.bib_number} rsvp={rsvp} rsvpLoading={signup.isLoading}
      onRsvpRetry={signup.isError ? () => signup.refetch() : undefined} onBibRetry={athlete.isError && !athlete.data ? () => athlete.refetch() : undefined} result={result.data}
      friends={extras.friends} pausedUntil={canStillConfirm ? rsvp?.pausedUntil : null} />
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
  // Read also outside the form: the first signup asks for first and last name when they are missing (docs/sql/30).
  const details = useQuery({ queryKey: ["details", user.id], queryFn: () => accountService.details() });
  const extras = useRaceExtras(eventId, user.id);
  const status = reg.data?.status ?? "";
  const over = ["finished", "dnf", "dns"].includes(status) || (hasStarted(event) && (status === "confirmed" || status === "checked_in"));
  const result = useQuery({ queryKey: ["event-result", eventId, user.id], queryFn: () => eventsService.myResult(eventId, user.id), enabled: over });
  const refresh = () => Promise.all([["event-registration", eventId], ["events"], ["my-events"], ["privacy"], ["details"], ["credits"], ["absences"], ["event-friends", eventId]].map((queryKey) => qc.invalidateQueries({ queryKey })));

  // How the signup went, until the athlete leaves the page that says it; what the last cancel answered, for the bar.
  const [done, setDone] = useState<{ outcome: RegisterOutcome; photosFailed: boolean } | null>(null);
  const [left, setLeft] = useState<Left | null>(null);
  const signup = useMutation({
    mutationFn: async (v: SignupInput) => {
      // The names first, in «Dati personali»: the database asks for them before a first spot (docs/sql/30). The rest of
      // them (the emergency contact) is written back as it is: read again when the page has not got it.
      let known = details.data;
      if (v.name) {
        try {
          known = known ?? await readDetails(qc, user.id);
          await accountService.saveDetails({ ...known, first_name: v.name.first, last_name: v.name.last });
        } catch { throw new Error("name_save"); }
      }
      const outcome = await registrationService.register(eventId, v);
      // From here on the spot is taken: nothing below may undo it or hide it.
      let photosFailed = false;
      const before = privacy.data?.photo_consent;
      if (before === undefined ? v.photos : v.photos !== before) {
        try { await eventsService.setPhotoConsent(v.photos); } catch { photosFailed = true; }
      }
      // The contact also goes to «Dati personali», where the race staff reads it; only when those have been read
      // (never over a first and last name that are not known here).
      const d = known && v.name ? { ...known, first_name: v.name.first, last_name: v.name.last } : known;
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
  const signupMessage = (signup.error as { message?: string } | null)?.message ?? "";
  const pausedUntil = extras.pausedUntil ?? (signupMessage === "absences_pause" ? pauseUntilOf(signup.error) : null);

  if (step === "signup" && r && state && (done || canSignUp(state))) return (
    <SignupScreen event={event} reg={r} mode={canSignUp(state) ? state : "open"} bib={bib} name={username} ratings={athlete.data?.ratings ?? []} own={own}
      contact={details.data ? { name: details.data.emergency_contact_name, phone: details.data.emergency_contact_phone } : undefined}
      // While «Dati personali» are read the button waits; if they can't be read, the form asks for the name.
      needName={!details.isLoading && hasName(details.data) !== true} pausedUntil={pausedUntil}
      photos={privacy.data?.photo_consent} saving={signup.isPending || details.isLoading} error={signup.isError ? (signupMessage === "name_save" ? "name_save" : registerError(signup.error)) : null} done={done}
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
      friends={extras.friends} pausedUntil={!result.data && state && canSignUp(state) ? pausedUntil : null}
      menuCancel={!result.data && (state === "confirmed" || state === "pending_payment") ? { label: t.reg.cancel, onClick: () => setLeaving(true), free: r != null && r.priceCents > 0 && (r.refundUntil == null || Date.parse(r.refundUntil) > Date.now()) } : undefined}
      // With my result out (a disqualification too) there is nothing left to decide.
      bar={result.data ? null : (
        <RegisterBar event={event} reg={r} loading={reg.isLoading} onRetry={reg.isError && !reg.data ? () => reg.refetch() : undefined} saving={cancel.isPending}
          leaving={leaving} onLeaving={setLeaving} opensAtAll={summary?.opensAtAll} pausedUntil={pausedUntil}
          left={left} cancelError={cancel.isError ? (cancelCode === "closed" ? "started" : "generic") : null}
          onStart={() => { cancel.reset(); signup.reset(); void navigate({ search: { step: "signup" } }); }} onCancel={(info) => cancel.mutate(info)} />
      )} />
  );
}
