import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ExternalLink, Megaphone } from "lucide-react";
import { adminExtra, errorCode, signupIsOpen, when, type AdminEvent, type EventStatus } from "@/lib/admin/extra";
import { cancelEffects } from "@/lib/admin/overview";
import { adminPayments } from "@/lib/admin/payments";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { backCls, EmptyState, Panel, Spinner, titleCls } from "@/components/admin/ui";
import { btnOutline, btnPrimary, EventStatusBadge, TabBar } from "@/components/admin/extra";
import { askConfirm } from "@/components/admin/confirm";
import { EventForm } from "@/components/admin/EventForm";
import { EventOverview } from "@/components/admin/EventOverview";
import { EventStarts } from "@/components/admin/EventStarts";
import { EventResults } from "@/components/admin/EventResults";
import { EventLobby } from "@/components/admin/EventLobby";
import { EventPhotos } from "@/components/admin/EventPhotos";
import { EventRoster } from "@/components/admin/EventRoster";
import { RaceDay } from "@/components/admin/RaceDay";
import { PaymentsPanel } from "@/components/admin/Payments";
import { Notice } from "@/components/app/ui";

// "events_" keeps this page a sibling of the list (as in the athlete app) instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/admin/events_/$eventId")({ head: () => ({ meta: [{ title: appDict.it.titles.adminEvent }, { name: "robots", content: "noindex" }] }), component: EventPage });

/** The sections of a race page. To add one: a value here, an option in the chips, a line where the sections are drawn. */
type Tab = "overview" | "details" | "athletes" | "starts" | "lobby" | "raceday" | "results" | "photos" | "payments";

const ghostDanger = "inline-flex min-h-11 items-center rounded-full px-4 text-base text-destructive hover:bg-muted disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent";

// The router keeps the component mounted when only the id in the address changes (a new race opening its own page):
// the key gives every race its own state.
function EventPage() {
  const { eventId } = Route.useParams();
  return <EventScreen key={eventId} eventId={eventId} />;
}

/** One race: the form with every field, its athletes and its results. `/admin/events/new` is the empty form alone. */
function EventScreen({ eventId }: { eventId: string }) {
  const isNew = eventId === "new";
  const { t, lang } = useAppLang();
  const te = t.admin.events, tr = t.admin.roster;
  const qc = useQueryClient();
  const navigate = useNavigate();
  // A race opens on its overview (Figma «Admin» F1b); the form of a new race is drawn apart, below.
  const [tab, setTab] = useState<Tab>("overview");
  // Once opened, the results stay mounted (only hidden) like the form: switching tab must not lose what was typed.
  const [resultsOpened, setResultsOpened] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const event = useQuery({ queryKey: ["admin", "event", eventId], queryFn: () => adminExtra.event(eventId), enabled: !isNew });
  const refresh = () => Promise.all([["admin", "event", eventId], ["admin", "events"], ["admin", "overview"], ["admin", "registrations", eventId], ["admin", "payments"], ["admin", "counts"], ["admin", "attention"], ["events"]].map((queryKey) => qc.invalidateQueries({ queryKey })));

  // Unsaved edits of the form. The ref is for the leave guard, which must read the value of this very moment.
  const [dirty, setDirtyState] = useState(false);
  const dirtyRef = useRef(false);
  const setDirty = useCallback((v: boolean) => { dirtyRef.current = v; setDirtyState(v); }, []);
  const leaveText = te.leaveConfirm;
  const shouldBlockFn = useCallback(async () => dirtyRef.current && !(await askConfirm(leaveText)), [leaveText]);
  const enableBeforeUnload = useCallback(() => dirtyRef.current, []);
  useBlocker({ shouldBlockFn, enableBeforeUnload });

  const e = event.data;
  // The form starts over from the database only when it has nothing unsaved: after its own save, or when the race
  // changed elsewhere (published, edited by another admin). Publishing, the athletes tab or a refresh in the
  // background never take away what the admin is typing.
  const stamp = e ? `${e.updated_at}|${JSON.stringify(e.event_waves)}` : null;
  const [formKey, setFormKey] = useState(stamp);
  useEffect(() => { if (stamp && !dirtyRef.current) setFormKey(stamp); }, [stamp]);

  // Results published: the race can't be withdrawn or cancelled (docs/sql/17). Read only for a published race; while
  // unknown the buttons stay on and the database still refuses, with the same message.
  const locked = useQuery({ queryKey: ["admin", "results", eventId, "published"], queryFn: () => adminExtra.hasPublishedResults(eventId), enabled: !isNew && event.data?.status === "published" });
  const fail = (x: unknown, text = t.admin.saveError) => {
    const c = errorCode(x);
    setErr(/not_found/.test(c) ? te.notFound : /has_published_results/.test(c) ? te.errPublishedResults : /publish_incomplete/.test(c) ? t.regole4.publish.error : text);
    void refresh(); void locked.refetch();
  };
  const setStatus = useMutation({ mutationFn: (status: EventStatus) => adminExtra.patchEvent(eventId, { status }), onSuccess: refresh, onError: (x) => fail(x) });
  const del = useMutation({
    mutationFn: () => adminExtra.deleteEvent(eventId),
    onSuccess: () => { setDirty(false); qc.invalidateQueries({ queryKey: ["admin", "events"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); return navigate({ to: "/admin/events", ignoreBlocker: true }); },
    onError: (x) => fail(x, /foreign key/.test(errorCode(x)) ? te.delHasAthletes : undefined),
  });
  const ask = (text: string, run: () => void, danger = false) => { setErr(null); void askConfirm(text, { danger }).then((ok) => { if (ok) run(); }); };
  // «Annulla la gara» closes every registration, messages whoever had a spot and moves the payments to «da rimborsare»
  // (docs/sql/30, `events_cancelled`): none of it comes back. The question counts the athletes as they are right now;
  // when anybody is involved (or they couldn't be counted) the admin also writes the name of the race.
  const [counting, setCounting] = useState(false);
  const askCancel = async (race: AdminEvent) => {
    setErr(null); setCounting(true);
    const fx = await Promise.all([
      qc.fetchQuery({ queryKey: ["admin", "registrations", race.id], queryFn: () => adminExtra.registrations(race.id), staleTime: 0 }),
      qc.fetchQuery({ queryKey: ["admin", "payments", race.id], queryFn: () => adminPayments.list(race.id), staleTime: 0 }),
    ]).then(([regs, pays]) => cancelEffects(regs, pays), () => null).finally(() => setCounting(false));
    const text = [
      fmt(te.cancelConfirm, { t: race.title }),
      ...(fx ? [fx.notified > 0 ? fmt(te.cancelSpots, { n: fx.notified }) : te.cancelNoSpots, ...(fx.waiting > 0 ? [fmt(te.cancelWaiting, { n: fx.waiting })] : []), ...(fx.toRefund > 0 ? [fmt(te.cancelRefund, { n: fx.toRefund })] : [])] : [te.cancelUnknown]),
      te.cancelAfter,
    ].join("\n\n");
    const typed = !fx || fx.notified + fx.waiting > 0 ? { label: fmt(te.cancelType, { t: race.title }), value: race.title, missing: te.cancelTypeMissing } : undefined;
    if (await askConfirm(text, { danger: true, yes: te.cancel, no: te.cancelNo, typed })) setStatus.mutate("cancelled");
  };

  // «‹ Events» in blue, as in Figma F1b–F7.
  const back = <Link to="/admin/events" className={backCls}><ChevronLeft className="size-4" aria-hidden />{te.back}</Link>;

  if (isNew) return (
    <>
      {back}
      <h1 className={cn(titleCls, "mb-6")}>{te.new}</h1>
      <EventForm
        event={null}
        onDirtyChange={setDirty}
        onSaved={(id) => {
          setDirty(false);
          qc.invalidateQueries({ queryKey: ["admin", "events"] });
          qc.invalidateQueries({ queryKey: ["admin", "overview"] });
          return navigate({ to: "/admin/events/$eventId", params: { eventId: id }, ignoreBlocker: true }).catch(() => undefined);
        }}
      />
    </>
  );
  // The race first, when there is one: a failed refresh in the background must not take the page (and the form) away.
  if (!e) return event.isLoading ? <Spinner /> : <>{back}{event.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : <Panel><EmptyState>{te.notFound}</EmptyState></Panel>}</>;

  const busy = setStatus.isPending || del.isPending;
  // A change of status with edits still in the form would publish (or withdraw) the race as it was saved last.
  const held = busy || dirty;
  const hasResults = e.status === "published" && locked.data === true;
  const choose = e.signup_mode === "choose_league", register = e.signup_mode === "register";
  // The results stay mounted once opened: coming back to them, who checked in or withdrew meanwhile (here in «Giorno di
  // gara» or from another phone) is read again. What the admin typed stays: it is kept apart from what is read.
  const openTab = (v: Tab) => {
    setTab(v); setSaved(false);
    if (v !== "results") return;
    if (resultsOpened) for (const queryKey of [["admin", "results", eventId], ["admin", "withdrawals", eventId]]) void qc.invalidateQueries({ queryKey });
    setResultsOpened(true);
  };
  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className={titleCls}>{e.title}</h1>
            <EventStatusBadge status={e.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{[e.date_tbd ? te.dateTbd : when(e.starts_at, lang), e.location, choose ? (signupIsOpen(e) ? tr.open : tr.closed) : register ? (signupIsOpen(e) ? tr.regOpen : tr.regClosed) : null].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {e.status === "published" && <Link to="/app/events/$eventId" params={{ eventId: e.id }} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base text-primary hover:bg-primary-soft"><ExternalLink className="size-4" aria-hidden />{te.viewInApp}</Link>}
          {e.status !== "published" && <button type="button" disabled={busy} onClick={() => ask(te.delConfirm, () => del.mutate(), true)} className={ghostDanger}>{te.del}</button>}
          {e.status === "published" && <button type="button" disabled={held || hasResults || counting} onClick={() => void askCancel(e)} className={ghostDanger}>{te.cancel}</button>}
          {e.status === "published" && <button type="button" disabled={held || hasResults} onClick={() => ask(te.unpublishConfirm, () => setStatus.mutate("draft"))} className={btnOutline}>{te.unpublish}</button>}
          {e.status === "cancelled" && <button type="button" disabled={held} onClick={() => ask(te.restoreConfirm, () => setStatus.mutate("draft"))} className={btnOutline}>{te.restore}</button>}
          {e.status === "draft" && (
            <button type="button" disabled={held} onClick={() => ask(choose ? `${te.publishConfirm} ${te.publishConfirmSignup}` : register ? `${te.publishConfirm} ${te.publishConfirmRegister}` : te.publishConfirm, () => setStatus.mutate("published"))} className={btnPrimary}>
              {dirty ? te.saveFirst : te.publish}
            </button>
          )}
          {/* On a draft the button itself says what is missing; the other buttons keep their name, so this line says it. */}
          {dirty && (e.status !== "draft" || tab !== "details") && <p role="status" className="w-full text-right text-xs text-muted-foreground">{te.unsavedNote}</p>}
          {/* The two buttons are off and keep their name: this line says why. */}
          {hasResults && <p role="status" className="w-full text-right text-xs text-muted-foreground">{te.errPublishedResults}</p>}
        </div>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      <div className="mb-6">
        <TabBar label={te.tabs} value={tab} onChange={openTab} options={[{ value: "overview" as Tab, label: t.admin.evo.tab }, { value: "details" as Tab, label: te.tabDetails }, { value: "athletes" as Tab, label: te.tabAthletes }, { value: "starts" as Tab, label: t.admin.evo.tabStarts }, { value: "lobby" as Tab, label: t.lobby.admin.tabLobby }, { value: "raceday" as Tab, label: t.lobby.admin.tabRaceDay }, { value: "results" as Tab, label: te.tabResults }, { value: "photos" as Tab, label: t.res.photos.admin.tab }, ...(register ? [{ value: "payments" as Tab, label: te.tabPayments }] : [])]} />
      </div>
      {/* The form stays mounted, only hidden, while another section is open: unmounting it would lose what the admin typed. */}
      <div hidden={tab !== "details"}>
        {/* "Saving" lasts until the race has been read again; the form then restarts from it (see `formKey`). */}
        <EventForm key={formKey ?? stamp} event={e} saved={saved} onDirtyChange={setDirty} onSaved={async () => { setSaved(true); await refresh(); }} />
      </div>
      {tab === "overview" && (
        <EventOverview event={e} hasResults={hasResults} onTab={openTab}
          extra={e.status === "published" && <Link to="/admin/notifications" search={{ event: e.id }} className={btnOutline}><Megaphone className="size-4" aria-hidden />{t.admin.evo.message}</Link>}
          onDuplicated={(id) => { void qc.invalidateQueries({ queryKey: ["admin", "events"] }); void navigate({ to: "/admin/events/$eventId", params: { eventId: id } }); }} />
      )}
      {tab === "athletes" && <EventRoster event={e} />}
      {tab === "starts" && <EventStarts event={e} onRoster={() => openTab("athletes")} />}
      {tab === "lobby" && <EventLobby event={e} />}
      {tab === "raceday" && <RaceDay event={e} />}
      {tab === "photos" && <EventPhotos event={e} />}
      {/* Only a race with full signup has payments: the same list as «Pagamenti», of this race alone. */}
      {tab === "payments" && register && <PaymentsPanel eventId={e.id} />}
      {resultsOpened && <div hidden={tab !== "results"}><EventResults event={e} /></div>}
    </>
  );
}
