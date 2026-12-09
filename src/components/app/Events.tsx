import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight, Ellipsis, ExternalLink, Map as MapIcon, MapPin } from "lucide-react";
import { useUnits } from "@/lib/app/units";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { dateParts, hasStarted, holdsSpot, isUpcoming, isPilotRelay, matchesSport, onlyLeague, singleStart, startLeagues, type AppEvent, type EventFriend, type MyResult } from "@/lib/app/events";
import { lastEventsSearch, type EventsLayout, type EventsSearch } from "@/lib/app/eventViews";
import { komootEmbedUrl, komootTour, komootTourUrl } from "@/lib/app/komoot";
import type { League } from "@/lib/app/rating";
import { euros } from "@/lib/app/registration";
import { EventMenu } from "./EventMenu";
import { DaySchedule, FriendsRow, NameSheet, PausedBar, PauseBanner, RaceRules, useSignupErrorText } from "./EventExtras";
import { EventPoster, EventRow, EventsCalendar, EventsSearchView, label, linkButton, photoLabel, photoShade, useEventTag, ViewSwitch, type Around } from "./EventsBrowse";
import { LobbyEntry } from "./Lobby";
import { cn } from "@/lib/utils";
import { Notice, OptionList, PrimaryButton, Segmented, Sheet } from "./ui";

type Sport = "all" | "run" | "bike";

/**
 * Events tab (Figma C1): the title with the three round buttons (posters or list, calendar, search), then what the
 * chosen view shows. Posters and list share the sport filter and put the past races last. `mine` and `summaries` add
 * the tags (signed up, sold out…): without them the races are shown as they are. The page that owns the address
 * passes `layout` and `search` with their setters; alone (the example on the landing page) the view lives here.
 */
export function EventsList({ events, loading, onRetry, mine, summaries, layout: layoutProp, onLayout, search: searchProp, onSearch }: {
  events: AppEvent[]; loading?: boolean; /** Set when the list could not be loaded. */ onRetry?: (() => void) | undefined;
  /** Posters or list, and its setter (the page remembers the choice). */
  layout?: EventsLayout | undefined; onLayout?: ((v: EventsLayout) => void) | undefined;
  /** Calendar or search, with the month and the text, and its setter (the page keeps them in the address). */
  search?: EventsSearch | undefined; onSearch?: ((s: EventsSearch) => void) | undefined;
} & Around) {
  const { t } = useAppLang();
  const [sport, setSport] = useState<Sport>("all");
  const [ownLayout, setOwnLayout] = useState<EventsLayout>("cards");
  const [ownSearch, setOwnSearch] = useState<EventsSearch>({});
  const layout = layoutProp ?? ownLayout, search = searchProp ?? ownSearch;
  const setLayout = onLayout ?? setOwnLayout, setSearch = onSearch ?? setOwnSearch;
  const tagOf = useEventTag({ mine, summaries });
  const list = events.filter((e) => matchesSport(e, sport));
  const upcoming = list.filter(isUpcoming), [first, ...rest] = upcoming;
  const past = list.filter((e) => !isUpcoming(e));
  const empty = sport === "all" ? t.ev.emptyAll : sport === "bike" ? t.ev.emptyBike : t.ev.emptyRun;
  const poster = (e: AppEvent, size: "lg" | "sm") => <EventPoster key={e.id} event={e} size={size} tag={tagOf(e)} />;
  const row = (e: AppEvent) => <EventRow key={e.id} event={e} tag={tagOf(e)} summary={summaries?.[e.id]} />;
  // Figma C1: whoever has just signed up to the pilot, when it is the only race to come, is told what happens next.
  const onlyPilot = first && rest.length === 0 && isPilotRelay(first) && tagOf(first).kind === "in" ? <p className="px-2 pt-2 text-center text-[0.9375rem] text-muted-foreground">{t.ev.onlyPilot}</p> : null;
  const pastTitle = <h2 className={cn(label, "px-2 pt-4 text-muted-foreground")}>{t.ev.past}</h2>;

  return (
    <main className="pt-safe flex flex-1 flex-col px-4 animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-3 pl-2 pt-4">
        {/* Page title of the tabs (docs/04-design.md): 28 Regular, as in Figma C1. */}
        <h1 className="text-[1.75rem] font-normal tracking-tight">{t.app.eventsTitle}</h1>
        <ViewSwitch layout={layout} view={search.view} onLayout={setLayout} onView={(view) => setSearch(view ? { view } : {})} />
      </div>
      {onRetry ? (
        <div className="mt-6 space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></div>
      ) : search.view === "calendar" ? (
        <EventsCalendar events={events} month={search.m} onMonth={(m) => setSearch({ view: "calendar", m })} mine={mine} summaries={summaries} />
      ) : search.view === "search" ? (
        <EventsSearchView events={events} q={search.q} onQ={(q) => setSearch(q ? { view: "search", q } : { view: "search" })} mine={mine} summaries={summaries} />
      ) : (
        <>
          <div className="mt-4"><Segmented label={t.ev.filter} value={sport} onChange={setSport} options={(["all", "run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} /></div>
          {first || past.length > 0 ? (
            layout === "list" ? (
              <div className="mt-4 space-y-3 pb-8">
                {first ? upcoming.map(row) : <p className="px-2 py-6 text-center text-muted-foreground">{empty}</p>}
                {onlyPilot}
                {past.length > 0 && <>{pastTitle}{past.map(row)}</>}
              </div>
            ) : (
              <div className="mt-4 space-y-3 pb-8">
                {first ? poster(first, "lg") : <p className="px-2 py-6 text-center text-muted-foreground">{empty}</p>}
                {rest.length > 0 && <div className="grid grid-cols-2 gap-3">{rest.map((e) => poster(e, "sm"))}</div>}
                {onlyPilot}
                {past.length > 0 && <>{pastTitle}<div className="grid grid-cols-2 gap-3">{past.map((e) => poster(e, "sm"))}</div></>}
              </div>
            )
          ) : !loading && (
            <p className="flex flex-1 items-center justify-center px-6 pb-16 text-center text-muted-foreground">{empty}</p>
          )}
        </>
      )}
    </main>
  );
}

function Field({ name, children, className }: { name: string; children: ReactNode; className?: string | undefined }) {
  return <div className={className}><dt className={cn(label, "text-muted-foreground")}>{name}</dt><dd className="mt-0.5 font-semibold leading-snug">{children}</dd></div>;
}

/**
 * My place in a race (docs/sql/10 and 12). `open` is the admin switch; someone already confirmed can still cancel while it is closed.
 * `photos` is my current choice on race photos (undefined while it is not known); confirming passes the box as ticked or not.
 */
export type Rsvp = {
  name: string; status: string | null; league: League | null; taken: number; open: boolean; saving: boolean; photos: boolean | undefined;
  /** My leagues for this race's sport: I start only with my own (docs/sql/18), except in a race with a single start. */
  own: League[];
  error: false | "full" | "closed" | "started" | "photos" | "notMine" | "generic" | "name" | "nameSave" | "pause";
  /** `name`: first and last name typed in the sheet when «Dati personali» had none (docs/sql/30); the page saves them first. */
  onConfirm: (league: League, photos: boolean, name?: { first: string; last: string }) => void; onCancel: () => void;
  /**
   * True when «Dati personali» have no first and last name (or can't be read): the first confirmation asks for them
   * (docs/sql/30). Null while they are being read: the confirm button waits.
   */
  needName?: boolean | null | undefined;
  /** Signups paused after two races missed without cancelling (docs/sql/30): until when. */
  pausedUntil?: string | null | undefined;
};
/** The small label under the title of a race: green = I am in, red = sold out, blue = something of mine still open, grey = signup shut. */
export type Pill = { tone: "success" | "danger" | "info" | "muted"; text: string };
const pillTone: Record<Pill["tone"], string> = { success: "bg-success text-white", danger: "bg-[#e1232d] text-white", info: "bg-primary text-primary-foreground", muted: "bg-[#6b7080] text-white" };
/** What the page knows about my place: still asking, failed (with a way to retry), or the answer. Never guessed as "closed". */
export type RsvpProps = { rsvp?: Rsvp | undefined; rsvpLoading?: boolean | undefined; onRsvpRetry?: (() => void) | undefined };

const DONE = ["finished", "dnf", "dns", "dsq"];

/**
 * Event page: the ticket, then what the race has (format, starts by league, notes), my result once it is out, and the confirmation bar.
 * `onBibRetry` is set when my profile (bib and name) could not be loaded. `bar` replaces the confirmation bar: a race with
 * full signup brings its own (EventSignup.tsx), and null leaves the page without one.
 */
export function EventDetail({ event: e, bib, rsvp, rsvpLoading, onRsvpRetry, onBibRetry, result, bar, pill, top, menuCancel, lobbyInBar, friends, pausedUntil }: {
  event: AppEvent; bib: number | null | undefined; result?: MyResult | null | undefined; onBibRetry?: (() => void) | undefined; bar?: ReactNode;
  /** The label under the title (signed up, sold out, signup not open yet…). Undefined: worked out here for the free confirmation; null: none. */
  pill?: Pill | null | undefined;
  /** Shown above the ticket: the spot offered from the waiting list. */
  top?: ReactNode;
  /** «Annulla l'iscrizione» in the "…" menu, for a race whose own `bar` holds the cancel sheet. */
  menuCancel?: { label: string; onClick: () => void; free?: boolean | undefined } | undefined;
  /** The lobby button is in the bar (Figma C6), so the page does not repeat it. */
  lobbyInBar?: boolean | undefined;
  /** People I know with a spot (docs/sql/30), for the «Iscritti» row; undefined hides it. */
  friends?: EventFriend[] | undefined;
  /** Signups paused until this moment (docs/sql/30): the orange card on top. Only where I could still sign up. */
  pausedUntil?: string | null | undefined;
} & RsvpProps) {
  const { t, lang } = useAppLang();
  const { meters } = useUnits(lang);
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // The arrow goes back to where I was in the Events tab: the same month of the calendar, the same search.
  const [back] = useState(lastEventsSearch);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const sport = e.discipline === "both" ? `${t.ev.run} · ${t.ev.bike}` : t.ev[e.discipline];
  const choose = e.signup === "choose_league", register = e.signup === "register";
  // A race with a single league (the pilot: everyone starts from the same rating) has nothing to choose.
  const only = onlyLeague(e);
  const mine = rsvp && (holdsSpot(rsvp.status) || DONE.includes(rsvp.status ?? "")) ? rsvp.league : null;
  // «Parti con» (Figma C2): my league, also before signing up when it is the only one I can start with, and the time
  // of its start when the race has several (with a single start it is the time already written next to it).
  const ownStart = rsvp ? (e.waves.length > 0 ? startLeagues(e, rsvp.own) : [...new Set(rsvp.own)]) : [];
  const startLeague = mine ?? only ?? (ownStart.length === 1 ? ownStart[0]! : null);
  const startWave = startLeague && !only ? e.waves.find((w) => w.leagues.includes(startLeague)) : undefined;
  const startTime = d && startWave?.startsAt ? dateParts(startWave.startsAt, lang).time : null;
  const lapsText = (n: number) => n === 1 ? t.ev.lapsOne : fmt(t.ev.lapsMany, { n });
  const allLeagues = [...new Set(e.waves.flatMap((w) => w.leagues))];
  const extras: [string, string][] = [
    ...(e.lapM ? [[t.ev.lap, fmt(t.ev.lapValue, { n: e.lapM })] as [string, string]] : []),
    // «10 km · 2 giri» in one field (Figma C2); laps alone keep their own.
    ...(e.distanceM ? [[t.ev.distance, [meters(e.distanceM), e.laps ? lapsText(e.laps) : null].filter(Boolean).join(" · ")] as [string, string]] : e.laps ? [[t.ev.laps, String(e.laps)] as [string, string]] : []),
    ...(e.format === "elimination" ? [[t.ev.format, t.ev.formatElimination] as [string, string]] : []),
    ...(e.waves.length > 0 ? [[t.ev.leagues, allLeagues.length > 1 ? fmt(t.ev.allLeaguesN, { n: allLeagues.length }) : t.ev.oneStart] as [string, string]] : []),
  ];
  // The free confirmation has its bar here: the pill and the cancel of the "…" menu follow the same rules as that bar.
  const ownBar = bar === undefined && choose && !result;
  const full = !!rsvp && e.capacity != null && rsvp.taken >= e.capacity;
  const shownPill: Pill | null = pill !== undefined ? pill : result || !rsvp ? null
    : rsvp.status === "confirmed" || rsvp.status === "checked_in" ? { tone: "success", text: t.ev.confirmed }
    : ownBar && full && !hasStarted(e) ? { tone: "danger", text: `${t.ev.fullNow} · ${rsvp.taken} / ${e.capacity}` } : null;
  const cancel = menuCancel ?? (ownBar && rsvp?.status === "confirmed" && !hasStarted(e) ? { label: t.ev.cancel, onClick: () => setLeaving(true) } : undefined);

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <header className="pt-safe flex items-start gap-1 px-2 pb-2">
        <Link to="/app/events" search={back} aria-label={t.ev.backToEvents} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><ChevronLeft className="size-6" /></Link>
        <div className="min-w-0 flex-1">
          {/* Regular, as in Figma C2, and the size of the other pages with the back arrow (BackHeader). */}
          <h1 className="truncate text-[1.75rem] font-normal leading-[2.75rem] tracking-tight">{e.title}</h1>
          {/* Rounded like a pill on one line, and still tidy if a long label wraps. */}
          {shownPill && <p className={cn(label, "-mt-0.5 mb-1 w-fit rounded-[0.6875rem] px-2.5 py-1", pillTone[shownPill.tone])}>{shownPill.text}</p>}
        </div>
        <button type="button" onClick={() => setMenu(true)} aria-label={t.ev.menu} aria-haspopup="dialog" aria-expanded={menu}
          className="mr-2 flex size-11 shrink-0 items-center justify-center rounded-full border bg-background shadow-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><Ellipsis className="size-5" aria-hidden /></button>
      </header>

      <div className="flex-1 space-y-6 px-4 pb-6 pt-2">
        {pausedUntil && <PauseBanner until={pausedUntil} />}
        {top}
        <section className="overflow-hidden rounded-3xl border">
          <div className="relative flex h-36 flex-col justify-between bg-black p-5 text-white">
            <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            <div className={photoShade} />
            <p className={cn(photoLabel, "relative")}>{[d ? d.short : t.ev.dateTbd, d?.time, sport].filter(Boolean).join(" · ")}</p>
            <p className="font-display relative text-[2rem] uppercase leading-none">{e.title}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-5">
            <Field name={t.ev.date}>{d ? d.short : t.ev.dateTbd}</Field>
            <Field name={t.ev.start}>{d ? d.time : t.ev.timeTbd}</Field>
            <Field name={t.ev.place} className={extras.length % 2 === 0 ? "col-span-2" : undefined}>{e.location ?? "—"}</Field>
            {extras.map(([name, value]) => <Field key={name} name={name}>{value}</Field>)}
          </dl>
          <div className="relative" aria-hidden>
            <div className="mx-6 border-t-2 border-dashed" />
            <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full border bg-background" />
            <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full border bg-background" />
          </div>
          <dl className="grid grid-cols-[auto_1fr_auto] gap-x-5 p-5">
            {/* Figma C2: the number in the ink blue of the app (Brand/Inchiostro). */}
            <Field name={t.ev.yourBib}><span className="font-display text-[2.25rem] leading-none text-[#0a1f7a]">{bib ? `#${bib}` : "—"}</span></Field>
            {choose || register || mine ? <Field name={t.ev.startWith}>{startLeague ? [singleStart(e) ? t.ev.singleStart : t.leagues[startLeague], startTime].filter(Boolean).join(" · ") : register ? t.reg.yourLeague : t.ev.startWithValue}</Field> : <Field name={t.ev.sport}>{sport}</Field>}
            {/* «Iscritti» once the spots taken are known (Figma C2), else only the spots of the race. */}
            <Field name={rsvp ? t.ev.entrants : t.ev.spots}>
              {e.capacity == null ? (rsvp ? rsvp.taken : "—") : rsvp ? `${rsvp.taken} / ${e.capacity}` : e.capacity}
              {e.capacity != null && e.capacity > 0 && rsvp && <span aria-hidden className="mt-1.5 block h-1 w-14 overflow-hidden rounded-full bg-border"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (rsvp.taken / e.capacity) * 100)}%` }} /></span>}
            </Field>
          </dl>
        </section>
        {onBibRetry && <div className="space-y-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onBibRetry}>{t.common.retry}</PrimaryButton></div>}

        <EventSections event={e} rsvp={rsvp} rsvpLoading={rsvpLoading} result={result} lobbyInBar={lobbyInBar} friends={friends} />
      </div>

      {/* With my result out (a disqualification too, whose registration stays "checked in") there is nothing left to decide. */}
      {bar !== undefined ? bar : ownBar && <SignupBar event={e} rsvp={rsvp} rsvpLoading={rsvpLoading} onRsvpRetry={onRsvpRetry} leaving={leaving} onLeaving={setLeaving} />}
      <EventMenu event={e} open={menu} onOpenChange={setMenu} cancel={cancel} />
    </main>
  );
}

/**
 * The photo consent asked when confirming (GDPR: never ticked for the athlete, and the race is confirmed either way).
 * Its own label instead of ui.tsx Checkbox: the whole line must be at least 44px tall to tap.
 */
export function PhotoConsent({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useAppLang();
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(ev) => onChange(ev.target.checked)} className="peer sr-only" />
      <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-ring", checked && "border-primary bg-primary text-primary-foreground")}>
        {checked && <Check className="size-4" />}
      </span>
      <span><span className="font-medium">{t.ev.photos}</span><span className="block text-xs text-muted-foreground">{t.ev.photosHint}</span></span>
    </label>
  );
}

/**
 * The race rules to accept (9 December: in every signup, never ticked for the athlete). Nothing is saved: the box only
 * turns the confirm button on. «Leggi» opens the general PEAQ rules and, when the race has them, «Regole di questa gara».
 */
export function RulesConsent({ id, eventId, checked, onChange }: { id: string; eventId: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useAppLang();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <label htmlFor={id} className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 py-1 text-sm">
        <input id={id} type="checkbox" checked={checked} onChange={(ev) => onChange(ev.target.checked)} className="peer sr-only" />
        <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-ring", checked && "border-primary bg-primary text-primary-foreground")}>
          {checked && <Check className="size-4" />}
        </span>
        <span className="font-medium">{t.reg.rules}</span>
      </label>
      <Link to="/app/rules" search={{ gara: eventId }} className="inline-flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline">{t.reg.rulesRead}<ChevronRight className="size-4" aria-hidden /></Link>
    </div>
  );
}

/** Bottom bar of a race with confirmations: "confirm", or "change / cancel"; off (saying why) while closed, full, started or locked. */
function SignupBar({ event: e, rsvp, rsvpLoading, onRsvpRetry, leaving, onLeaving: setLeaving }: { event: AppEvent; /** The cancel sheet, also opened from the "…" menu of the page. */ leaving: boolean; onLeaving: (o: boolean) => void } & RsvpProps) {
  const { t } = useAppLang();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<League | null>(null);
  // Untouched, the box shows my current choice (off when unknown); once touched, it is what I ticked.
  const [photosPick, setPhotos] = useState<boolean | null>(null);
  const photos = photosPick ?? rsvp?.photos ?? false;
  // The rules are accepted every time: never ticked beforehand. The box goes back to empty when my place changes
  // (confirmed, cancelled, another league) and when the sheet to choose the league opens.
  const [rulesOk, setRulesOk] = useState(false);
  const placeKey = `${rsvp?.status ?? ""}|${rsvp?.league ?? ""}`;
  const [shownFor, setShownFor] = useState(placeKey);
  if (shownFor !== placeKey) { setShownFor(placeKey); setRulesOk(false); }
  // First and last name at the first confirmation (docs/sql/30): the league waits here while the name sheet is open.
  const [naming, setNaming] = useState<League | null>(null);
  const errorText = useSignupErrorText();
  // Null: «Dati personali» are still being read, so nobody confirms without the name it may need.
  const nameWait = rsvp?.needName === null;
  const go = (league: League) => { if (nameWait) return; if (rsvp?.needName) setNaming(league); else rsvp?.onConfirm(league, photos); };
  const openSheet = (league: League | null) => { setPick(league); setRulesOk(false); setOpen(true); };
  // Only my own league can be chosen; a race with a single start takes everyone (the pilot).
  const single = onlyLeague(e);
  const leagues = startLeagues(e, rsvp?.own ?? []);
  const only = single ?? (leagues.length === 1 ? leagues[0]! : null);
  const hints: Partial<Record<League, string>> = e.discipline === "run" ? t.ev.startHint : {};
  // A switched-off button that says why, in the colours of «Pulsante spento» (docs/04-design.md).
  const off = (text: string) => <button type="button" disabled className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#eef0f4] px-4 text-center text-base font-semibold text-[#4a4f5c]">{text}</button>;
  const status = rsvp?.status ?? null;
  // Checked in or with a result: nothing left to decide from here.
  if (rsvp && (status === "checked_in" || DONE.includes(status ?? ""))) return null;
  const full = !!rsvp && e.capacity != null && rsvp.taken >= e.capacity;
  const canConfirm = status === null || status === "cancelled_by_user";
  return (
    // Sits just above the tab bar of the app layout (3.5rem + its bottom safe area + 1px border).
    <div className="sticky z-20 space-y-2 border-t bg-background/95 px-4 py-3 backdrop-blur" style={{ bottom: "calc(3.5rem + max(env(safe-area-inset-bottom), 1rem) + 1px)" }}>
      {rsvpLoading ? <PrimaryButton loading disabled>{t.common.loading}</PrimaryButton>
      : !rsvp ? (onRsvpRetry
          ? <><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRsvpRetry}>{t.common.retry}</PrimaryButton></>
          : off(t.ev.closed))
      : status === "cancelled_by_admin" ? off(t.ev.removed)
      // From the start time on the database refuses both confirming and cancelling (docs/sql/12).
      : hasStarted(e) ? off(t.ev.started)
      : (
        <>
          {rsvp.error && <Notice tone="error">{rsvp.error === "full" ? t.ev.full : rsvp.error === "closed" ? t.ev.closedNow : rsvp.error === "started" ? t.ev.startedNow : rsvp.error === "photos" ? t.ev.photosError : rsvp.error === "notMine" ? t.ev.notMine
            : rsvp.error === "name" || rsvp.error === "nameSave" || rsvp.error === "pause" ? errorText(rsvp.error, rsvp.pausedUntil) : t.ev.saveError}</Notice>}
          {status === "confirmed" ? (
            <div className={cn("grid gap-2", rsvp.open && !only && "grid-cols-2")}>
              {rsvp.open && !only && <PrimaryButton variant="outline" loading={rsvp.saving} onClick={() => openSheet(rsvp.league)}>{t.ev.change}</PrimaryButton>}
              <PrimaryButton variant="outline" disabled={rsvp.saving} onClick={() => setLeaving(true)}>{t.ev.cancel}</PrimaryButton>
            </div>
          ) : !canConfirm || !rsvp.open ? off(t.ev.closed)
            : full ? off(t.ev.fullNow)
            : leagues.length === 0 ? off(t.ev.noOwnStart)
            // Two races missed without cancelling: no new confirmation until the pause ends (docs/sql/30).
            : rsvp.pausedUntil ? <PausedBar until={rsvp.pausedUntil} label={t.ev.confirm} />
            // With a single league the bar confirms at once, so the box is here; otherwise it is in the sheet, next to the league.
            : <>
                {only && <PhotoConsent id="photos-bar" checked={photos} onChange={setPhotos} />}
                {only && <RulesConsent id="rules-bar" eventId={e.id} checked={rulesOk} onChange={setRulesOk} />}
                <PrimaryButton loading={rsvp.saving || (!!only && rulesOk && nameWait)} disabled={!!only && !rulesOk} onClick={() => { if (only) go(only); else openSheet(null); }}>{only && !rulesOk ? t.reg.needRules : t.ev.confirm}</PrimaryButton>
              </>}
          <Sheet open={open} onOpenChange={setOpen} title={t.ev.chooseTitle}>
            <OptionList options={leagues.map((l) => ({ value: l, label: t.leagues[l], sub: hints[l] }))} value={pick} onSelect={setPick} />
            <div className="space-y-3 px-6 pt-4">
              <PhotoConsent id="photos-sheet" checked={photos} onChange={setPhotos} />
              <RulesConsent id="rules-sheet" eventId={e.id} checked={rulesOk} onChange={setRulesOk} />
              <PrimaryButton loading={!!pick && rulesOk && nameWait} disabled={!pick || !rulesOk || rsvp.saving} onClick={() => { if (pick && rulesOk) { setOpen(false); go(pick); } }}>{!pick ? t.ev.chooseFirst : !rulesOk ? t.reg.needRules : t.ev.confirmCta}</PrimaryButton>
            </div>
          </Sheet>
          <NameSheet open={naming !== null} onOpenChange={(o) => { if (!o) setNaming(null); }} saving={rsvp.saving}
            onDone={(name) => { if (naming) rsvp.onConfirm(naming, photos, name); setNaming(null); }} />
          {/* Cancelling frees the spot at once: ask first, and say so when there is no way back in. */}
          <Sheet open={leaving} onOpenChange={setLeaving} title={t.ev.cancelTitle}>
            <div className="space-y-3 px-6 pb-2">
              <p className="text-muted-foreground">{!rsvp.open ? t.ev.cancelBodyClosed : full ? t.ev.cancelBodyFull : t.ev.cancelBody}</p>
              <PrimaryButton variant="outline" disabled={rsvp.saving} onClick={() => { rsvp.onCancel(); setLeaving(false); }}>{t.ev.cancelYes}</PrimaryButton>
              <PrimaryButton onClick={() => setLeaving(false)}>{t.ev.cancelNo}</PrimaryButton>
            </div>
          </Sheet>
        </>
      )}
    </div>
  );
}

/** My published result: place among those I started with, rating before and after, XP. */
function ResultCard({ r, eventId }: { r: MyResult; eventId: string }) {
  const { t, lang } = useAppLang();
  const delta = r.ratingBefore != null && r.ratingAfter != null ? r.ratingAfter - r.ratingBefore : null;
  const headline = r.status === "finished" ? (r.place ? fmt(t.ev.resultPlace, { n: ordinal(r.place, lang) }) : t.ev.resultTitle) : r.status === "dnf" ? t.ev.resultDnf : r.status === "dns" ? t.ev.resultDns : t.ev.resultDsq;
  const raced = r.status === "finished" || r.status === "dnf";
  return (
    <section className="rounded-3xl border p-5">
      <p className={cn(label, "text-muted-foreground")}>{t.ev.resultTitle}</p>
      <p className="mt-1 text-2xl font-bold leading-tight">{headline}</p>
      {raced && (
        <dl className="mt-4 grid grid-cols-3 gap-x-4">
          <Field name={t.ev.resultRating}><span className="tabular-nums">{r.ratingAfter ?? "—"}</span>{delta != null && delta !== 0 && <span className={cn("ml-1.5 text-sm tabular-nums", delta > 0 ? "text-success" : "text-destructive")}>{delta > 0 ? `+${delta}` : delta}</span>}</Field>
          <Field name={t.ev.resultLeague}>{r.leagueAfter ? t.leagues[r.leagueAfter] : "—"}</Field>
          <Field name={t.ev.resultXp}><span className="tabular-nums">+{r.xp}</span></Field>
        </dl>
      )}
      {r.promoted && r.leagueAfter && <p className="mt-3 font-semibold">{fmt(t.ev.resultPromoted, { league: t.leagues[r.leagueAfter] })}</p>}
      {raced && !r.rated && <p className="mt-3 text-sm text-muted-foreground">{t.ev.resultNoRating}</p>}
      <div className="mt-4 space-y-2">
        <Link to="/app/events/$eventId/result" params={{ eventId }} className={linkButton()}>{t.res.open}</Link>
        {raced && <Link to="/app/events/$eventId/ranking" params={{ eventId }} className={linkButton("outline")}>{t.res.ranking}</Link>}
      </div>
    </section>
  );
}

function EventSections({ event: e, rsvp, rsvpLoading, result, lobbyInBar, friends }: {
  event: AppEvent; result?: MyResult | null | undefined; lobbyInBar?: boolean | undefined; friends?: EventFriend[] | undefined;
} & RsvpProps) {
  const { t, lang } = useAppLang();
  // Figma C2: the sections have small grey labels («PROGRAMMA», «INFORMAZIONI»), not big titles.
  const h2 = cn(label, "text-muted-foreground");
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const mine = rsvp && holdsSpot(rsvp.status) ? rsvp : null;
  const hints: Partial<Record<League, string>> = e.discipline === "run" ? t.ev.startHint : {};
  const access = [e.inviteOnly ? t.ev.inviteOnly : null, e.capacity ? (e.capacity === 1 ? t.ev.spots1 : fmt(t.ev.spotsN, { n: e.capacity })) : null].filter(Boolean).join(" · ");
  const cost = [e.free ? t.ev.freeLong : fmt(t.ev.price, { p: euros(e.priceCents, lang) }), e.inviteOnly && !d && !e.signupOpen ? t.ev.inviteWhenDate : null].filter(Boolean).join(" ");
  return (
    <>
      {result ? <ResultCard r={result} eventId={e.id} /> : mine && (
        <div className="rounded-3xl bg-success/10 p-5">
          <p className={cn(label, "flex items-center gap-1.5")}><Check className="size-4 text-success" aria-hidden />{e.signup === "register" ? t.reg.registeredTag : t.ev.confirmed}</p>
          <p className="mt-1 text-2xl font-bold leading-tight">{mine.name ? fmt(t.ev.confirmedHi, { name: mine.name }) : t.ev.confirmedHiNoName}</p>
          {mine.league && <p className="mt-1 font-semibold">{singleStart(e) ? t.ev.singleStart : fmt(t.ev.confirmedWith, { league: t.leagues[mine.league] })}</p>}
          <p className="mt-2 text-sm text-foreground/80">{hasStarted(e) ? t.ev.resultSoon : mine.status === "checked_in" ? t.ev.checkedIn : d ? fmt(t.ev.confirmedDated, { date: d.full, time: d.time }) : t.ev.confirmedTbd}</p>
        </div>
      )}
      {/* Figma C2: the route right under the ticket, then who is in, the schedule and the information. */}
      {e.route ? <RouteMap link={e.route} race={e.title} chips={<CourseChips event={e} />} /> : (e.elevationM != null || e.terrain) ? <section><h2 className={cn(label, "px-1 text-muted-foreground")}>{t.ev.route}</h2><div className="mt-3"><CourseChips event={e} /></div></section> : null}
      <FriendsRow event={e} friends={friends} taken={rsvp?.taken} />
      {!result && !mine && !rsvpLoading && (
        // Always shown: it is the only place where the price is written. Light blue as the «Iscritti» row (Figma C2, pilot);
        // on that blue the grey of the app is 4.4:1, so the second line is a darker grey.
        <div className="rounded-3xl bg-[#eef2ff] p-5">
          {access && <p>{access}</p>}
          <p className={cn("text-sm text-[#4a4f5c]", access && "mt-1")}>{cost}</p>
        </div>
      )}
      {rsvp && !lobbyInBar && <LobbyEntry eventId={e.id} startsAt={e.startsAt} status={rsvp.status} />}

      <DaySchedule event={e} />

      {(e.description || e.meetingPoint || e.location) && (
        <section className="px-1">
          <h2 className={h2}>{t.ev.info}</h2>
          {e.description && <p className="mt-2 whitespace-pre-line">{e.description}</p>}
          {(e.meetingPoint ?? e.location) && <p className="mt-3 flex items-start gap-1.5 text-sm font-medium"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{e.meetingPoint ? `${t.ev.meeting}: ${e.meetingPoint}` : e.location}</span></p>}
        </section>
      )}

      {e.format === "elimination" && (
        <section className="px-1">
          <h2 className={h2}>{t.ev.howTitle}</h2>
          <ol className="mt-3 space-y-3">
            {t.ev.elimination.map((step, i) => (
              <li key={step} className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>{i + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {e.waves.length > 0 && !onlyLeague(e) && (
        <section>
          <h2 className={cn(h2, "px-1")}>{t.ev.startsTitle}</h2>
          {e.signup !== "none" && <p className="mt-1 px-1 text-sm text-muted-foreground">{t.ev.startsSub}</p>}
          <ul className="mt-3 divide-y rounded-3xl border">
            {e.waves.flatMap((w) => w.leagues.map((l) => (
              <li key={l} className="flex items-start gap-3 p-4">
                <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: `var(--league-${l})` }} aria-hidden />
                <div className="min-w-0 flex-1">
                  {/* Start times only once the day is public: with the date to be announced the ticket says "time to be announced" too. */}
                  <p className="flex items-baseline justify-between gap-2 font-semibold">{t.leagues[l]}{d && w.startsAt && <span className="shrink-0 text-sm font-normal text-muted-foreground">{fmt(t.ev.startAt, { time: dateParts(w.startsAt, lang).time })}</span>}</p>
                  {e.signup === "choose_league" && hints[l] && <p className="text-sm text-muted-foreground">{hints[l]}</p>}
                </div>
              </li>
            )))}
          </ul>
        </section>
      )}

      {/* The rules of this race (docs/sql/30), and always the link to the general PEAQ rules. */}
      <RaceRules event={e} />

      {e.briefing && (
        <section className="px-1">
          <h2 className={h2}>{t.ev.briefing}</h2>
          <p className="mt-2 whitespace-pre-line">{e.briefing}</p>
        </section>
      )}
    </>
  );
}

/** Under the map (Figma C2): «20 m disl.» and «piatto» / «ondulato» / «salita». Nothing when the race has neither. */
function CourseChips({ event: e }: { event: AppEvent }) {
  const { t } = useAppLang();
  const chips = [e.elevationM != null ? fmt(t.ev.elevChip, { n: e.elevationM }) : null, e.terrain ? t.ev.terrain[e.terrain] : null].filter((x): x is string => !!x);
  if (chips.length === 0) return null;
  return <ul className="flex flex-wrap gap-1.5 px-1">{chips.map((c) => <li key={c} className="rounded-full bg-muted px-3 py-1 text-sm font-medium">{c}</li>)}</ul>;
}

/**
 * The route of the race, drawn on Komoot. Komoot's map is another site with its own cookies, so it loads only after a
 * tap; until then a drawn placeholder says what it is. "Open in Komoot" always works, also to save it on a watch.
 */
function RouteMap({ link, race, chips }: { link: string; race: string; chips?: ReactNode }) {
  const { t } = useAppLang();
  const [show, setShow] = useState(false);
  const tour = komootTour(link);
  if (!tour) return null;
  return (
    <section>
      <h2 className={cn(label, "px-1 text-muted-foreground")}>{t.ev.route}</h2>
      <div className="mt-3 overflow-hidden rounded-3xl border">
        {show ? (
          <iframe src={komootEmbedUrl(tour)} title={fmt(t.ev.routeMap, { race })} className="block h-[34rem] w-full" referrerPolicy="no-referrer" />
        ) : (
          <div className="relative flex h-52 flex-col items-center justify-center gap-3 overflow-hidden bg-muted px-6 text-center">
            <svg viewBox="0 0 400 200" preserveAspectRatio="none" className="absolute inset-0 size-full opacity-60" aria-hidden>
              <path d="M-10 150 C 60 120, 90 170, 150 130 S 250 60, 300 95 S 380 140, 410 70" fill="none" stroke="var(--border)" strokeWidth="18" strokeLinecap="round" />
              <path d="M30 160 C 80 60, 150 190, 200 110 S 300 30, 360 70" fill="none" stroke="var(--primary)" strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" />
            </svg>
            <PrimaryButton className="relative h-12 w-auto px-6 text-base" onClick={() => setShow(true)}><MapIcon className="size-5" aria-hidden />{t.ev.routeShow}</PrimaryButton>
            {/* Darker than the usual grey: the drawn route passes behind it. */}
            <p className="relative max-w-xs text-xs text-[#4a4f5c]">{t.ev.routeNote}</p>
          </div>
        )}
        <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center gap-1.5 border-t text-[0.9375rem] font-semibold hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          {t.ev.routeOpen}<ExternalLink className="size-4" aria-hidden />
        </a>
      </div>
      {chips && <div className="mt-3">{chips}</div>}
    </section>
  );
}
