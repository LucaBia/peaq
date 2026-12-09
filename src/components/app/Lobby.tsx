import { ReportReasonForm } from "./ReportReason";
import type { ReportReason } from "@/lib/app/clubs";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, ExternalLink, Flag, Info, MapPin, MoreHorizontal, Pin, QrCode, Users } from "lucide-react";
import { toast } from "sonner";
import { dateParts, eventsService, isPilotRelay, singleStart, type AppEvent, type EventDiscipline } from "@/lib/app/events";
import { useUnits } from "@/lib/app/units";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { socialLinks } from "@/lib/app/contacts";
import { komootTour, komootTourUrl } from "@/lib/app/komoot";
import {
  chatItems, checkinPayload, countdown, elapsed, gridRow, initials, isAppleDevice, lobbyPhaseAt, lobbyService, lobbyWindow, mapsUrl, MESSAGE_MAX, minReached,
  raceDayStep, relativeDay, sendError, type Grid, type GridAthlete, type LobbyMessage, type LobbyState,
} from "@/lib/app/lobby";
import { qrPath } from "@/lib/app/qr";
import { leagueColorVar, leagueFor, leagueInk, type League } from "@/lib/app/rating";
import { SOCIAL_OPEN, socialService } from "@/lib/app/social";
import { cn } from "@/lib/utils";
import { Bib } from "./Bib";
import { EventMenu } from "./EventMenu";
import { SUPPORT_EMAIL } from "./Settings";
import { ButtonLink, Notice, PrimaryButton, Segmented, Sheet } from "./ui";

/** The sections of the lobby, as in Figma D1: «Gara» is race day, with the code for the check-in. */
export type LobbyTab = "chat" | "briefing" | "grids" | "race";
const LOBBY_TABS: readonly LobbyTab[] = ["chat", "briefing", "grids", "race"];
/** What the lobby needs to know about me to draw my bib. */
/** `ownLeague`: my league in the sport of the race, from my rating; a race with one start shows it on the bib instead of the league the start is filed under. */
export type LobbyMe = { userId: string; username: string; bib: number | null; discipline: EventDiscipline; ownLeague?: League | null };

const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const card = "rounded-3xl border p-4";
/** Just above the tab bar of the app layout (3.5rem + its bottom safe area + 1px border), like the bar of the race page. */
const ABOVE_NAV = "calc(3.5rem + max(env(safe-area-inset-bottom), 1rem) + 1px)";
const stateKey = (eventId: string) => ["lobby", "state", eventId] as const;

/** The time of this moment, refreshed every second while the component is on screen. */
function useNow(everyMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), everyMs); return () => window.clearInterval(id); }, [everyMs]);
  return now;
}
/** "5 dic" and "16:05" of a moment, in Italian time. */
function useWhen() {
  const { lang } = useAppLang();
  return (iso: string | number) => { const p = dateParts(new Date(iso).toISOString(), lang); return { date: `${p.day} ${p.month}`, time: p.time }; };
}

function Header({ eventId, title, event }: { eventId: string; title: string; /** With the race: the "…" menu of its page, top right (Figma D1). */ event?: AppEvent | null | undefined }) {
  const { t } = useAppLang();
  const [menu, setMenu] = useState(false);
  return (
    <header className="pt-safe flex items-center gap-1 px-2 pb-2">
      <Link to="/app/events/$eventId" params={{ eventId }} aria-label={t.lobby.backToEvent} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><ChevronLeft className="size-6" /></Link>
      <h1 className="min-w-0 flex-1 truncate text-[1.75rem] font-normal tracking-tight">{title}</h1>
      {event && (
        <>
          <button type="button" onClick={() => setMenu(true)} aria-label={t.ev.menu} aria-haspopup="dialog" aria-expanded={menu}
            className="mr-2 flex size-11 shrink-0 items-center justify-center rounded-full border bg-background shadow-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><Ellipsis className="size-5" aria-hidden /></button>
          <EventMenu event={event} open={menu} onOpenChange={setMenu} />
        </>
      )}
    </header>
  );
}

/** The race in one line (start time, name, city): a tap goes back to its page. */
function EventPill({ eventId, state }: { eventId: string; state: LobbyState }) {
  const { t } = useAppLang();
  const when = useWhen();
  const place = state.city ?? state.location;
  const cancelled = state.phase === "cancelled";
  const body = (
    <>
      <span className="shrink-0 font-medium tabular-nums">{state.startsAt ? when(state.startsAt).time : t.ev.timeTbd}</span>
      {/* Figma D1: the «i» next to the name says that a tap opens the race page. */}
      <span className="flex min-w-0 items-center justify-center gap-1.5">
        <span className="truncate text-xl font-semibold uppercase">{state.title}</span>
        {!cancelled && <Info className="size-4 shrink-0" aria-hidden />}
      </span>
      <span className="max-w-[30%] shrink-0 truncate text-right font-medium uppercase">{place ?? ""}</span>
    </>
  );
  const cls = "flex min-h-13 items-center justify-between gap-3 rounded-full border-2 px-5";
  // A cancelled race has no page any more.
  return cancelled ? <div className={cls}>{body}</div>
    : <Link to="/app/events/$eventId" params={{ eventId }} className={cn(cls, "hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>{body}</Link>;
}

function Tile({ n, unit, accent }: { n: number; unit: string; accent?: boolean }) {
  return (
    <span className={cn("flex h-[3.125rem] w-[3.375rem] flex-col items-center justify-center rounded-xl", accent ? "bg-primary text-primary-foreground" : "bg-foreground text-background")}>
      <span className="text-2xl font-bold leading-7 tabular-nums">{String(n).padStart(2, "0")}</span>
      <span className={cn("-mt-1 text-[0.6875rem] font-medium uppercase leading-3 tracking-[0.1em]", !accent && "opacity-80")}>{unit}</span>
    </span>
  );
}

/**
 * Time left to the start and how many are in (Figma D1–D3). The clock counts to my own start when my league has a start
 * time; once I am off (checked in), it counts the time in race («In gara da»). The minimum of the race, when it has
 * one, is said under the bar once reached.
 */
function CountdownCard({ state, min, entriesClosed }: { state: LobbyState; min?: number | null | undefined; /** Lobby open: entries closed 24 hours before the start, always (Figma D1). */ entriesClosed?: boolean }) {
  const { t } = useAppLang();
  const when = useWhen();
  const now = useNow();
  if (!state.startsAt) return null;
  const target = state.my?.startAt ?? state.startsAt;
  const c = countdown(target, now);
  const running = c.started && state.my != null && raceDayStep(state.my.status, target, now) === "running";
  const e = running ? elapsed(target, now) : null;
  const share = state.capacity ? Math.min(100, Math.round((state.taken / state.capacity) * 100)) : null;
  const reached = minReached(min, state.taken);
  return (
    <section className="rounded-[2rem] border px-6 py-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className={cn(label, "text-muted-foreground")}>{e ? t.gara.day.inRaceFor : c.started ? t.lobby.started : t.lobby.startsIn}</p>
          {e ? (
            <div className="mt-2 flex gap-1.5" role="timer" aria-label={`${t.gara.day.inRaceFor} ${e.hours}:${String(e.minutes).padStart(2, "0")}`}>
              <Tile n={e.hours} unit={t.lobby.hours} /><Tile n={e.minutes} unit={t.lobby.minutes} /><Tile n={e.seconds} unit={t.lobby.seconds} accent />
            </div>
          ) : c.started ? <p className="mt-1 text-2xl font-bold leading-tight">{fmt(t.lobby.startedAt, { time: when(target).time })}</p> : (
            <div className="mt-2 flex gap-1.5" role="timer" aria-label={fmt(t.lobby.timer, { h: c.hours, m: c.minutes })}>
              <Tile n={c.hours} unit={t.lobby.hours} /><Tile n={c.minutes} unit={t.lobby.minutes} /><Tile n={c.seconds} unit={t.lobby.seconds} accent />
            </div>
          )}
        </div>
        <div className="text-right">
          <p className="text-[1.625rem] font-medium leading-none tabular-nums">{state.taken}{state.capacity != null && ` / ${state.capacity}`}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t.lobby.registered}</p>
        </div>
      </div>
      {share != null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} /></div>}
      {(reached || entriesClosed) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[0.6875rem] font-medium">
          {reached && <p className="flex items-center gap-1.5 text-[#166534]"><span aria-hidden className="size-2 rounded-full bg-success" />{fmt(t.gara.brief.minReached, { n: min! })}</p>}
          {entriesClosed && <p className="text-muted-foreground">{t.lobby.entriesClosed}</p>}
        </div>
      )}
    </section>
  );
}

/**
 * The lobby of a race (Figma D1–D3): before it opens, open (chat, briefing, start grids, race day), closed, or the
 * race cancelled. `event` is the published race, for the briefing; null when it could not be read (a cancelled race).
 */
export function LobbyScreen({ eventId, state, event, me, tab, onTab }: {
  eventId: string; state: LobbyState; event: AppEvent | null; me: LobbyMe | null; tab: LobbyTab; onTab: (t: LobbyTab) => void;
}) {
  const { t } = useAppLang();
  const when = useWhen();
  const open = state.phase === "open";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <Header eventId={eventId} title={t.lobby.title} event={open ? event : null} />
      <div className={cn("flex flex-1 flex-col gap-2 px-2.5 pt-1", !(open && tab === "chat") && "pb-6")}>
        <EventPill eventId={eventId} state={state} />
        {state.phase === "cancelled" ? <Cancelled state={state} />
        : state.phase === "not_registered" ? <Closed title={t.lobby.notRegisteredTitle} body={t.lobby.notRegistered} eventId={eventId} />
        : state.phase === "closed" ? <Closed title={t.lobby.closedTitle} body={t.lobby.closedSub} eventId={eventId} />
        : state.phase === "before" ? (
          <>
            <CountdownCard state={state} />
            <div className={cn(card, "space-y-3")}>
              <p className="text-muted-foreground">{t.lobby.beforeSub}</p>
              {/* A button that is off says what is missing: here, the day the lobby opens. */}
              <PrimaryButton disabled>{state.opensAt ? fmt(t.lobby.opensOn, when(state.opensAt)) : t.lobby.opensTbd}</PrimaryButton>
            </div>
          </>
        ) : (
          <>
            <CountdownCard state={state} min={event?.minParticipants} entriesClosed />
            <Segmented label={t.lobby.tabsLabel} value={tab} onChange={onTab} options={LOBBY_TABS.map((v) => ({ value: v, label: t.lobby.tabs[v] }))} />
            {tab === "chat" ? <ChatTab eventId={eventId} />
              : tab === "briefing" ? <BriefingTab eventId={eventId} state={state} event={event} />
              : tab === "grids" ? <GridsTab eventId={eventId} />
              : <RaceDayPanel eventId={eventId} state={state} me={me} single={!!event && singleStart(event)} />}
          </>
        )}
      </div>
    </main>
  );
}

/** The check-in page on its own (Figma D3): my bib, my start and the code for the staff, from the day before the race. */
export function CheckinScreen({ eventId, state, me, single = false }: { eventId: string; state: LobbyState; me: LobbyMe | null; /** One start only: «Partenza unica» in place of the league. */ single?: boolean }) {
  const { t } = useAppLang();
  const when = useWhen();
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <Header eventId={eventId} title={t.lobby.checkinTitle} />
      <div className="flex flex-1 flex-col gap-2 px-2.5 pb-6 pt-1">
        <EventPill eventId={eventId} state={state} />
        {state.phase === "cancelled" ? <Cancelled state={state} />
        : state.phase === "not_registered" ? <Closed title={t.lobby.notRegisteredTitle} body={t.lobby.notRegistered} eventId={eventId} />
        : state.phase === "closed" ? <Closed title={t.lobby.closedTitle} body={t.lobby.closedSub} eventId={eventId} />
        : state.phase === "before" ? <div className={card}><PrimaryButton disabled>{state.opensAt ? fmt(t.lobby.checkinOpensOn, when(state.opensAt)) : t.lobby.checkinTbd}</PrimaryButton></div>
        : <RaceDayPanel eventId={eventId} state={state} me={me} single={single} />}
      </div>
    </main>
  );
}

function Closed({ title, body, eventId }: { title: string; body: string; eventId: string }) {
  const { t } = useAppLang();
  return (
    <div className={cn(card, "space-y-3")}>
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <p className="text-muted-foreground">{body}</p>
      <ButtonLink to="/app/events/$eventId" params={{ eventId }} variant="outline">{t.lobby.backToEvent}</ButtonLink>
    </div>
  );
}

/** Figma D2. Why the race was cancelled is not saved anywhere yet, so the card says only what is certain. */
function Cancelled({ state }: { state: LobbyState }) {
  const { t } = useAppLang();
  return (
    <>
      <div role="alert" className="rounded-3xl border border-destructive p-5">
        <h2 className="text-2xl font-bold uppercase tracking-tight text-destructive">{t.lobby.cancelledTitle}</h2>
        <p className="mt-1 text-sm">{t.lobby.cancelledBody}</p>
        {state.refund && <p className="mt-2 text-sm font-medium">{t.lobby.cancelledRefund}</p>}
      </div>
      <div className="mt-auto pt-4"><ButtonLink to="/app/events">{t.lobby.findAnother}</ButtonLink></div>
    </>
  );
}

// ── Chat

/** A box for a message of the organiser: red and marked «Fissato» when pinned, grey otherwise. */
function Announcement({ m, time }: { m: LobbyMessage; time: string }) {
  const { t } = useAppLang();
  return (
    <div className={cn("rounded-2xl border-l-[5px] px-4 py-2.5", m.pinned ? "border-destructive bg-destructive/10" : "border-foreground bg-muted")}>
      <p className={cn("flex items-center gap-1 text-[0.6875rem] font-medium uppercase tracking-[0.04em]", m.pinned ? "text-destructive" : "text-muted-foreground")}>
        {m.pinned && <Pin className="size-3" aria-hidden />}{[m.pinned ? t.lobby.pinned : null, t.lobby.organiser, m.pinned ? null : time].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{m.body}</p>
    </div>
  );
}

function ChatTab({ eventId }: { eventId: string }) {
  const { t, lang } = useAppLang();
  const when = useWhen();
  const qc = useQueryClient();
  const key = ["lobby", "messages", eventId] as const;
  // No live connection: the chat asks again every 10 seconds while it is on screen.
  const list = useQuery({ queryKey: key, queryFn: () => lobbyService.messages(eventId), refetchInterval: 10_000 });
  const [text, setText] = useState("");
  const [target, setTarget] = useState<LobbyMessage | null>(null);
  const [busy, setBusy] = useState<"report" | "block" | null>(null);
  const [sheetError, setSheetError] = useState(false);
  // «Segnala» opens the reasons (docs/sql/31) inside the same sheet.
  const [reasons, setReasons] = useState(false);
  const send = useMutation({
    mutationFn: (body: string) => lobbyService.send(eventId, body),
    onSuccess: () => { setText(""); return qc.invalidateQueries({ queryKey: key }); },
  });
  const { pinned, items } = useMemo(() => chatItems(list.data ?? []), [list.data]);
  const now = Date.now();

  // A new last message brings the end of the chat into view (my own, or one that arrived while reading).
  const end = useRef<HTMLDivElement>(null);
  const lastId = list.data?.[list.data.length - 1]?.id;
  useEffect(() => { if (lastId) end.current?.scrollIntoView({ block: "end" }); }, [lastId]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (body && !send.isPending) send.mutate(body);
  }
  function act(what: "report" | "block", reason?: ReportReason, details?: string) {
    if (!target?.authorId || busy) return;
    const m = target, name = m.username ?? "";
    setBusy(what); setSheetError(false);
    (what === "report" ? lobbyService.report(m.id, reason, details) : socialService.block(m.authorId!))
      .then(() => {
        setTarget(null); setReasons(false);
        toast.success(what === "report" ? t.lobby.reportedToast : fmt(t.lobby.blockedToast, { name }));
        return Promise.all([qc.invalidateQueries({ queryKey: ["lobby"] }), what === "block" ? qc.invalidateQueries({ queryKey: ["social"] }) : null]);
      }, () => setSheetError(true))
      .finally(() => setBusy(null));
  }
  const err = send.isError ? sendError(send.error) : null;

  return (
    <>
      <div className="flex-1 space-y-3 px-1.5 pb-4">
        <p className="text-center text-[0.6875rem] text-muted-foreground">{t.lobby.chatNote}</p>
        {pinned && <Announcement m={pinned} time={when(pinned.at).time} />}
        {list.isError && !list.data ? <div className="space-y-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={() => list.refetch()}>{t.common.retry}</PrimaryButton></div>
        : list.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">{t.common.loading}</p>
        : items.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{t.lobby.empty}</p>
        : (
          <ol className="space-y-3">
            {items.map((it) => {
              if (it.kind === "day") {
                const rel = relativeDay(it.day, now);
                return <li key={`day-${it.day}`} className="flex justify-center"><span className="rounded-full bg-muted px-3 py-0.5 text-[0.6875rem] text-muted-foreground">{rel ? t.lobby[rel] : when(it.at).date}</span></li>;
              }
              const m = it.message, time = dateParts(m.at, lang).time;
              if (m.announcement) return <li key={m.id}><Announcement m={m} time={time} /></li>;
              if (m.mine) return (
                <li key={m.id} className="flex flex-col items-end">
                  <p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">{m.body}</p>
                  <span className="mt-0.5 text-[0.6875rem] text-muted-foreground">{time}</span>
                </li>
              );
              const name = m.username ?? "—";
              return (
                <li key={m.id} className="flex items-start gap-2.5">
                  <span aria-hidden className={cn("mt-5 flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-medium", !m.league && "bg-muted")} style={m.league ? { background: leagueColorVar(m.league), color: leagueInk(m.league) } : undefined}>{initials(m.username)}</span>
                  <div className="min-w-0 max-w-[80%]">
                    <div className="flex h-6 items-center gap-1 text-[0.6875rem] text-muted-foreground">
                      {SOCIAL_OPEN && m.authorId
                        ? <Link to="/app/athletes/$userId" params={{ userId: m.authorId }} className="relative font-medium text-foreground before:absolute before:-inset-x-1 before:-inset-y-3 before:content-['']">{name}</Link>
                        : <span className="font-medium text-foreground">{name}</span>}
                      <span>{[m.league ? t.leagues[m.league] : null, time].filter(Boolean).join(" · ")}</span>
                      <button type="button" onClick={() => { setSheetError(false); setTarget(m); }} aria-label={fmt(t.lobby.menuOf, { name })}
                        className="-my-3 flex size-11 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><MoreHorizontal className="size-5" aria-hidden /></button>
                    </div>
                    <p className="w-fit max-w-full whitespace-pre-wrap break-words rounded-2xl bg-muted px-3 py-2 text-sm">{m.body}</p>
                    {m.reported && <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">{t.lobby.reportedMark}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="sticky z-20 -mx-2.5 space-y-2 border-t bg-background/95 px-4 py-3 backdrop-blur" style={{ bottom: ABOVE_NAV }}>
        {err && <Notice tone="error">{t.lobby.errors[err]}{err === "privateProfile" && <> <Link to="/app/privacy" className="font-semibold underline underline-offset-2">{t.lobby.openPrivacy}</Link></>}</Notice>}
        <div className="flex items-center gap-3">
          <input value={text} onChange={(e) => { setText(e.target.value); if (send.isError) send.reset(); }} maxLength={MESSAGE_MAX} placeholder={t.lobby.write} aria-label={t.lobby.write} enterKeyHint="send" autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-full bg-muted px-5 text-base outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" />
          <button type="submit" disabled={!text.trim() || send.isPending} aria-label={text.trim() ? t.lobby.send : t.lobby.writeFirst} title={text.trim() ? t.lobby.send : t.lobby.writeFirst}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-95 disabled:bg-[#eef0f4] disabled:text-[#4a4f5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><ArrowUp className="size-5" aria-hidden /></button>
        </div>
      </form>

      {/* Figma «D1 · segnala o blocca». The title keeps the last name while the sheet slides away. */}
      <Sheet open={target !== null} onOpenChange={(o) => { if (!o) { setTarget(null); setSheetError(false); setReasons(false); } }} title={fmt(t.lobby.sheetTitle, { name: target?.username ?? "" })}>
        {reasons ? (
          <ReportReasonForm name={target?.username ?? ""} busy={busy === "report"} error={sheetError ? t.soc.actionError : null}
            onSend={(reason, details) => act("report", reason, details)} onCancel={() => { setReasons(false); setSheetError(false); }} />
        ) : <div className="space-y-3 px-6 pb-2">
          <p className="text-muted-foreground">{t.lobby.sheetBody}</p>
          {sheetError && <Notice tone="error">{t.soc.actionError}</Notice>}
          <PrimaryButton className="bg-destructive text-white" loading={busy === "report"} disabled={!!busy || !!target?.reported} onClick={() => setReasons(true)}>{target?.reported ? t.lobby.alreadyReported : t.lobby.report}</PrimaryButton>
          <PrimaryButton variant="outline" loading={busy === "block"} disabled={!!busy} onClick={() => act("block")}>{fmt(t.soc.block, { name: target?.username ?? "" })}</PrimaryButton>
        </div>}
      </Sheet>
    </>
  );
}

// ── Briefing

function BriefingTab({ eventId, state, event }: { eventId: string; state: LobbyState; event: AppEvent | null }) {
  const { t, lang } = useAppLang();
  const when = useWhen();
  const meeting = state.meetingPoint ?? state.location;
  const starts = (event?.waves ?? []).filter((w) => w.startsAt && w.leagues.length > 0);
  const tour = event?.route ? komootTour(event.route) : null;
  const { meters: km } = useUnits(lang);
  const chips = [event?.distanceM ? km(event.distanceM) : null, event?.laps ? (event.laps === 1 ? t.lobby.lap1 : fmt(t.lobby.lapsN, { n: event.laps })) : null, event?.lapM ? fmt(t.ev.lapValue, { n: event.lapM }) : null].filter((x): x is string => !!x);
  const cap = cn(label, "text-muted-foreground");
  const social = socialLinks();
  const pillCls = "flex min-h-11 items-center justify-center gap-1 rounded-full border px-3 text-center text-[0.9375rem] font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <div className="space-y-2">
      {meeting && (
        <section className={cn(card, "flex items-center gap-3")}>
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ebf0ff] text-primary"><MapPin className="size-5" /></span>
          <div className="min-w-0 flex-1"><h2 className={cap}>{t.lobby.meeting}</h2><p className="font-medium leading-snug">{meeting}</p></div>
          {/* The maps of the phone in a new tab: no map inside the app (another site, with its cookies). */}
          <a href={mapsUrl(meeting, state.city, isAppleDevice())} target="_blank" rel="noopener noreferrer" aria-label={fmt(t.gara.brief.mapLabel, { place: meeting })}
            className="inline-flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{t.gara.brief.map}<ChevronRight className="size-4" aria-hidden /></a>
        </section>
      )}
      {(starts.length > 0 || state.startsAt) && (
        <section className={card}>
          <h2 className={cap}>{t.lobby.schedule}</h2>
          <ol className="mt-2 space-y-2">
            {starts.length > 0 ? starts.map((w) => (
              <li key={w.leagues.join("-")} className="flex items-baseline gap-3">
                <span className="w-14 shrink-0 text-xl font-bold tabular-nums">{when(w.startsAt!).time}</span>
                <span className="text-sm text-muted-foreground">{starts.length === 1 ? t.ev.singleStart : w.leagues.map((l) => t.leagues[l]).join(` ${t.lobby.and} `)}</span>
              </li>
            )) : <li className="flex items-baseline gap-3"><span className="w-14 shrink-0 text-xl font-bold tabular-nums text-primary">{when(state.startsAt!).time}</span><span className="text-sm text-muted-foreground">{t.ev.start}</span></li>}
          </ol>
        </section>
      )}
      {/* Race day schedule (docs/sql/30), free text of the admin, next to the start times. */}
      {event?.daySchedule && (
        <section className={card}>
          <h2 className={cap}>{t.gare30.schedule.title}</h2>
          <p className="mt-1 whitespace-pre-line">{event.daySchedule}</p>
        </section>
      )}
      <section className={card}>
        <h2 className={cap}>{t.ev.briefing}</h2>
        <p className={cn("mt-1 whitespace-pre-line", !event?.briefing && "text-muted-foreground")}>{event?.briefing || t.lobby.noBriefing}</p>
      </section>
      {event?.raceRules && (
        <section className={card}>
          <h2 className={cap}>{t.gare30.rules.title}</h2>
          <p className="mt-1 whitespace-pre-line">{event.raceRules}</p>
        </section>
      )}
      {(tour || chips.length > 0) && (
        <section className={cn(card, "flex flex-wrap items-center justify-between gap-3")}>
          <div><h2 className={cap}>{t.ev.route}</h2>{chips.length > 0 && <p className="mt-1.5 flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium">{c}</span>)}</p>}</div>
          {tour && <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-medium text-background">{t.ev.routeOpen}<ExternalLink className="size-4" aria-hidden /></a>}
        </section>
      )}
      {social.length > 0 && (
        <section className={cn(card, "flex flex-wrap items-center justify-between gap-2")}>
          <h2 className={cap}>{t.gara.brief.community}</h2>
          <ul className="flex flex-wrap gap-1.5">
            {social.map((l) => (
              <li key={l.network}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: SOCIAL_DOT[l.network] }} />{t.gara.brief.social[l.network]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2">
        {/* The general PEAQ rules, with the pilot relay as one of its sections (docs/sql/30). */}
        <Link to="/app/rules" className={pillCls}>{t.gare30.regolamento.title}<ChevronRight className="size-4" aria-hidden /></Link>
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(state.title)}`} className={pillCls}>{t.gara.brief.contact}</a>
      </div>
    </div>
  );
}

/** The coloured dot of each network, as in Figma. */
const SOCIAL_DOT = { instagram: "#e1306c", tiktok: "#000000", strava: "#fc4c02" } as const;

// ── Start grids

function GridsTab({ eventId }: { eventId: string }) {
  const { t } = useAppLang();
  const grids = useQuery({ queryKey: ["lobby", "grids", eventId], queryFn: () => lobbyService.grids(eventId), refetchInterval: 60_000 });
  // Untouched, my own start is the open one; then the one I tapped (or none).
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const list = grids.data ?? [];
  const mine = list.find((g) => g.athletes.some((a) => a.me))?.number ?? null;
  const open = picked === undefined ? mine : picked;
  if (grids.isError && !grids.data) return <div className="space-y-2"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={() => grids.refetch()}>{t.common.retry}</PrimaryButton></div>;
  if (grids.isLoading) return <p className="py-8 text-center text-sm text-muted-foreground">{t.common.loading}</p>;
  // The pilot relay: the teams are drawn on the day. The rating is the one of the profile, as in every race (one rule
  // for all, decided on 9 December).
  const pilot = isPilotRelay({ id: eventId });
  return (
    <div className="space-y-3">
      <p className="px-3.5 pt-1 text-[0.8125rem] text-muted-foreground">{pilot ? t.lobby.gridsIntroPilot : t.lobby.gridsIntro}</p>
      {list.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t.lobby.gridsEmpty}</p>
        : list.map((g) => <GridCard key={g.number} grid={g} mine={g.number === mine} open={open === g.number} only={list.filter((x) => x.number !== 0).length === 1} onToggle={() => setPicked(open === g.number ? null : g.number)} />)}
    </div>
  );
}

function GridCard({ grid: g, mine, open, only = false, onToggle }: { grid: Grid; mine: boolean; open: boolean; /** The race has this start only: it is called «Partenza unica», not by its league. */ only?: boolean; onToggle: () => void }) {
  const { t, lang } = useAppLang();
  const when = useWhen();
  // One league: its colour (black text on the light ones, white on Cresta and PEAQ). Several: black with a dot each.
  const single = g.leagues.length === 1 ? g.leagues[0]! : null;
  const tint = single ? { background: leagueColorVar(single), color: leagueInk(single) } : undefined;
  const dark = !single && "bg-foreground text-background";
  const name = g.number === 0 ? t.lobby.noStart : only ? t.ev.singleStart : g.leagues.map((l) => t.leagues[l]).join(` ${t.lobby.and} `);
  const time = g.startsAt ? when(g.startsAt).time : null;
  const friends = g.athletes.filter((a) => a.following && !a.me).length;
  const hidden = Math.max(0, g.total - g.athletes.length);
  // My place on the grid (docs/sql/30): «Parti dalla 3ª fila · 5° su 14», two athletes per row as in Figma.
  const myPos = g.positions ? g.athletes.find((a) => a.me)?.position ?? null : null;
  const where = myPos ? fmt(t.gare30.grid.rowPos, { n: gridRow(myPos), p: ordinal(myPos, lang), t: Math.max(g.total, myPos) }) : null;
  const followingText = friends === 1 ? t.lobby.following1 : fmt(t.lobby.followingN, { n: friends });
  const id = `grid-${g.number}`;
  return (
    <section>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} style={tint}
          className={cn("flex min-h-16 w-full items-center justify-between gap-3 rounded-[2rem] px-6 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", dark, mine && "border-[3px] border-foreground", mine && !single && "ring-2 ring-primary")}>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs">
              {!single && g.leagues.map((l) => <span key={l} aria-hidden className="size-2.5 rounded-full" style={{ background: leagueColorVar(l) }} />)}
              {[g.number > 0 ? fmt(t.lobby.startN, { n: g.number }) : null, time].filter(Boolean).join(" · ")}
            </span>
            <span className="block truncate text-lg font-medium leading-tight">{name}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-sm">
            {/* The number alone would say nothing to a screen reader: the pill reads «2 atleti che segui partono qui». */}
            {friends > 0 && <span role="img" aria-label={followingText} className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-xs font-medium text-foreground"><Users className="size-3.5" aria-hidden />{friends}</span>}
            <span>{g.total === 1 ? t.lobby.athletes1 : fmt(t.lobby.athletesN, { n: g.total })}{mine && ` · ${t.lobby.you}`}</span>
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </span>
        </button>
      </h2>
      {open && (
        <div id={id} className="mt-2 rounded-3xl border p-3">
          {friends > 0 && <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-medium text-[#166534]"><Users className="size-3.5" aria-hidden />{followingText}</p>}
          <p className={cn("rounded-[0.625rem] px-3 py-2 text-center text-[0.8125rem] font-semibold uppercase tracking-[0.08em]", dark)} style={tint}>{time ? fmt(t.lobby.startAt, { time }) : t.lobby.startTbd}</p>
          {/* The chequered start line. */}
          <div aria-hidden className="mt-1 h-7 border bg-[repeating-conic-gradient(#111_0_25%,#fff_0_50%)] bg-[length:1.75rem_1.75rem]" />
          {g.athletes.length > 0 && (g.positions ? (
            // Figma D1 «Griglie»: two per row, the right one a little behind; each place says its number (P1, P2…).
            <ol className="relative grid grid-cols-2 gap-x-6 gap-y-3 rounded-b-2xl bg-[#f4f5f8] px-4 pb-10 pt-4 before:absolute before:inset-y-3 before:left-1/2 before:border-l-2 before:border-dashed before:border-border before:content-['']">
              {g.athletes.map((a) => (
                <li key={a.userId} className={cn("relative flex flex-col items-center", a.position != null && a.position % 2 === 0 && "translate-y-6")}
                  style={a.position != null ? { gridColumn: a.position % 2 === 0 ? 2 : 1, gridRow: gridRow(a.position) } : undefined}>
                  {a.position != null && <span className="mb-1 w-full border-t-2 border-x-2 border-border pt-0.5 pl-1.5 text-[0.6875rem] font-semibold text-muted-foreground" aria-hidden>{fmt(t.gare30.grid.pos, { n: a.position })}</span>}
                  <span className="sr-only">{a.position != null ? fmt(t.gare30.grid.posOf, { n: a.position, name: a.me ? t.lobby.you : a.username }) : null}</span>
                  <GridTile a={a} league={only && a.rating != null ? leagueFor(a.rating) : a.league ?? single} />
                </li>
              ))}
            </ol>
          ) : (
            <ul className="grid grid-cols-3 gap-x-2 gap-y-4 rounded-b-2xl bg-[#f4f5f8] px-2 py-4">
              {g.athletes.map((a) => <li key={a.userId} className="flex justify-center"><GridTile a={a} league={only && a.rating != null ? leagueFor(a.rating) : a.league ?? single} /></li>)}
            </ul>
          ))}
          {/* Figma D1 «Griglie»: my row and place, in a dark pill under the grid. */}
          {where && <p className="mx-auto mt-3 w-fit rounded-full bg-[#0a1f7a] px-4 py-2 text-center text-sm font-medium text-white">{where}</p>}
          {hidden > 0 && <p className="mt-2 px-1 text-xs text-muted-foreground">{hidden === 1 ? t.lobby.hidden1 : fmt(t.lobby.hiddenN, { n: hidden })}</p>}
        </div>
      )}
    </section>
  );
}

/** One athlete of a start: the bib number under the league colour, the name (a green dot if I follow them), the rating. */
function GridTile({ a, league }: { a: GridAthlete; league: League | null }) {
  const { t } = useAppLang();
  const band = league ? leagueColorVar(league) : "var(--border)";
  const body = (
    <>
      <span className="block w-[4.25rem] overflow-hidden rounded-[0.625rem] border bg-background" style={a.me && league ? { background: band, color: leagueInk(league), borderColor: "transparent" } : undefined}>
        <span aria-hidden className="block h-2.5" style={{ background: band }} />
        <span className={cn("font-display block pb-1 text-center text-[1.375rem] leading-8", !a.me && "text-[#0a1f7a]")}>{a.bib ?? "—"}</span>
      </span>
      <span className="mt-1 flex max-w-full items-center justify-center gap-1 text-xs font-medium">
        {a.following && !a.me && <span className="size-1.5 shrink-0 rounded-full bg-success" role="img" aria-label={t.lobby.followed} />}
        <span className="truncate">{a.me ? t.lobby.you : a.username}</span>
      </span>
      {a.rating != null && <span className="block text-[0.6875rem] text-muted-foreground tabular-nums">{a.rating}</span>}
    </>
  );
  const cls = "flex w-full min-w-0 flex-col items-center text-center";
  return SOCIAL_OPEN && !a.me
    ? <Link to="/app/athletes/$userId" params={{ userId: a.userId }} className={cn(cls, "rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

// ── Race day

/** The check-in code as a QR, drawn here: black on white whatever the theme, with the quiet border scanners need. */
export function Qr({ value, label }: { value: string; label: string }) {
  const { size, d } = useMemo(() => qrPath(value), [value]);
  const m = 4;
  return (
    <svg role="img" aria-label={label} viewBox={`${-m} ${-m} ${size + 2 * m} ${size + 2 * m}`} shapeRendering="crispEdges" className="mx-auto block w-full max-w-60 rounded-xl">
      <rect x={-m} y={-m} width={size + 2 * m} height={size + 2 * m} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

/** A step already done: green, with a tick, its time or place, and an optional action on the right. */
function DoneRow({ title, sub, action }: { title: string; sub?: string | null | undefined; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-success/10 px-4 py-2">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white"><Check className="size-4" /></span>
      {/* The grey of the app on this green reaches only 4.3:1: the line under the title is black. */}
      <div className="min-w-0 flex-1"><p className="font-semibold text-[#166534]">{title}</p>{sub && <p className="text-xs text-foreground">{sub}</p>}</div>
      {action}
    </div>
  );
}

function Step({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3 text-left">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
      <div><h2 className="text-lg font-bold leading-7 tracking-tight">{title}</h2>{sub && <p className="text-sm text-muted-foreground">{sub}</p>}</div>
    </div>
  );
}

/**
 * Race day (Figma D3): my bib and my start, the code to show to the staff, and what to do once they have checked me in:
 * go to the start, line up («Pronto al via», «Tutto pronto»), then «Gara in corso» until the result. The steps follow
 * the clock and my registration (`raceDayStep`); the tap on «In griglia» only changes this screen.
 * The check-in is done by the staff only: while I wait, the page asks every few seconds whether it has happened.
 */
export function RaceDayPanel({ eventId, state, me, single = false }: { eventId: string; state: LobbyState; me: LobbyMe | null; /** One start only: «Partenza unica» in place of the league. */ single?: boolean }) {
  const { t } = useAppLang();
  const when = useWhen();
  const now = useNow(5000);
  const [ready, setReady] = useState(false);
  const my = state.my;
  const waiting = my?.status === "confirmed";
  // Same query (and key) as the page: here it only asks more often while the staff has not scanned the code yet.
  useQuery({ queryKey: stateKey(eventId), queryFn: () => lobbyService.state(eventId), refetchInterval: waiting ? 5000 : false });
  const before = useRef(my?.status);
  useEffect(() => {
    if (before.current === "confirmed" && my?.status === "checked_in") toast.success(t.ev.checkedIn);
    before.current = my?.status;
  }, [my?.status, t.ev.checkedIn]);
  const [show, setShow] = useState(false);
  // Results are published also for who gets no outcome written on the registration (a disqualification): after the
  // start, the published result itself says so (same query and key as the race page).
  const outcome = !!my && ["finished", "dnf", "dns"].includes(my.status);
  const started = !!state.startsAt && Date.parse(state.startsAt) < now;
  const result = useQuery({ queryKey: ["event-result", eventId, me?.userId], queryFn: () => eventsService.myResult(eventId, me!.userId), enabled: !!my && !!me && !outcome && started, retry: false });
  if (!my) return null;

  const league = (single ? me?.ownLeague : null) ?? my.league ?? "collina";
  const startAt = my.startAt ?? state.startsAt;
  const name = me?.username ?? "";
  const step = raceDayStep(my.status, startAt, now);
  const td = t.gara.day, lg = my.league ? t.leagues[my.league] : null;
  // The pilot relay: only the first leg starts at the arch; the others wait for the change with their team (docs/05).
  const relay = isPilotRelay({ id: eventId });
  const atStartSub = relay ? td.relayAtStartSub : lg ? fmt(td.atStartSub, { league: lg }) : td.atStartSubAny;
  const readyBody = relay ? td.relayReadyBody : lg ? fmt(td.readyBody, { league: lg }) : td.readyBodyAny;
  const readyDone = relay ? td.relayReadyDoneSub : lg ? fmt(td.readyDoneSub, { league: lg }) : td.readyDoneSubAny;
  const readyCta = relay ? td.relayReadyCta : lg ? fmt(td.readyCta, { league: lg }) : td.readyCtaAny;
  const qr = my.code ? (
    <>
      <div className="mt-4"><Qr value={checkinPayload(my.code)} label={fmt(t.lobby.qrLabel, { name })} /></div>
      {me?.bib != null && <p className="mt-2 text-center text-sm font-medium text-muted-foreground">{fmt(t.lobby.bibLine, { n: me.bib, name })}</p>}
    </>
  ) : null;
  return (
    <div className="space-y-2">
      <section className={cn(card, "grid items-center gap-4", me?.bib != null && "grid-cols-[1.15fr_1fr]")}>
        {me?.bib != null && <Bib number={me.bib} username={me.username} discipline={me.discipline} league={league} />}
        <div className="min-w-0">
          <h2 className={cn(label, "text-muted-foreground")}>{t.lobby.yourStart}</h2>
          <p className="text-[2.5rem] font-bold leading-tight tabular-nums">{startAt ? when(startAt).time : "—"}</p>
          {my.league && <p className="font-medium">{single ? t.ev.singleStart : fmt(t.lobby.leagueOf, { league: t.leagues[my.league] })}</p>}
          {(state.meetingPoint ?? state.location) && <p className="text-xs text-muted-foreground">{state.meetingPoint ?? state.location}</p>}
        </div>
      </section>

      {my.status === "confirmed" ? (
        my.code ? (
          <>
            <section className={cn(card, "p-5")}><Step n={1} title={t.lobby.step1} sub={t.lobby.step1Sub} />{qr}</section>
            <p className="px-4 pt-2 text-center text-sm font-medium">{t.lobby.handsOff}</p>
          </>
        ) : <Notice>{t.lobby.noCode}</Notice>
      ) : my.status === "checked_in" && step !== "over" ? (
        <>
          <div role="status">
            <DoneRow title={t.lobby.checkedIn} sub={my.checkedInAt ? fmt(t.lobby.checkedInAt, { time: when(my.checkedInAt).time }) : null}
              action={my.code && <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="min-h-11 shrink-0 text-sm font-medium text-[#166534] underline-offset-4 hover:underline">{show ? t.lobby.hideCode : t.lobby.showCode}</button>} />
          </div>
          {show && <section className={cn(card, "pt-1")}>{qr}</section>}
          {step === "to_start" ? <section className="rounded-3xl border-2 border-primary p-5"><Step n={2} title={t.lobby.step2} /><p className="mt-2 text-sm">{t.lobby.step2Body}</p></section> : (
            <>
              <DoneRow title={td.atStart} sub={atStartSub} />
              {step === "ready" && !ready
                ? <section className="rounded-3xl border-2 border-primary p-5"><Step n={3} title={td.ready} /><p className="mt-2 text-sm">{readyBody}</p></section>
                : <DoneRow title={td.ready} sub={readyDone} />}
              {step === "ready" && ready && <p className="px-4 pt-2 text-center text-lg font-bold text-[#166534]">{name ? fmt(td.seeYou, { name }) : td.seeYouNoName}</p>}
              {step === "running" && <p className="px-4 pt-2 text-center text-lg font-bold text-[#166534]">{td.resultsAfter}</p>}
            </>
          )}
          {startAt && (step === "ready" || step === "running") && (
            <div className="sticky z-20 -mx-2.5 space-y-2 border-t bg-background/95 px-4 py-3 backdrop-blur" style={{ bottom: ABOVE_NAV }}>
              <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#166534]"><span aria-hidden className="size-2 rounded-full bg-success" />
                {step === "running" ? (relay ? fmt(td.relayGone, { time: when(startAt).time }) : lg ? fmt(td.leagueGone, { league: lg, time: when(startAt).time }) : fmt(td.anyGone, { time: when(startAt).time }))
                  : relay ? fmt(td.relayAt, { time: when(startAt).time }) : lg ? fmt(td.leagueAt, { league: lg, time: when(startAt).time }) : fmt(td.anyAt, { time: when(startAt).time })}</p>
              {step === "ready" && !ready
                ? <PrimaryButton onClick={() => setReady(true)}><Flag className="size-5" aria-hidden />{readyCta}</PrimaryButton>
                : <p role="status" className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-success px-4 text-lg font-semibold text-white"><Check className="size-5" aria-hidden />{step === "running" ? td.running : td.allSet}</p>}
            </div>
          )}
        </>
      ) : outcome || result.data ? (
        // Results published (admin_publish_results writes the outcome on my registration): say it, with the way to my result.
        <>
          <Notice>{t.lobby.resultsOut}</Notice>
          <ButtonLink to="/app/events/$eventId/result" params={{ eventId }}>{t.res.open}</ButtonLink>
        </>
      ) : <Notice>{t.lobby.raceOver}</Notice>}
    </div>
  );
}

// ── Entry points on the race page

/**
 * The two ways in from the race page, for who has a spot: «Lobby» and «Check-in». Before the lobby opens there is one
 * button, off, that says when it opens; once it has closed, nothing. `status` is my registration status.
 */
export function LobbyEntry({ eventId, startsAt, status }: { eventId: string; startsAt: string | null; status: string | null | undefined }) {
  const { t } = useAppLang();
  const when = useWhen();
  if (!status || !["confirmed", "checked_in", "finished", "dnf"].includes(status)) return null;
  const phase = lobbyPhaseAt(startsAt, Date.now());
  if (phase === "closed") return null;
  const pill = "flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  if (phase !== "open") {
    const w = lobbyWindow(startsAt);
    return <button type="button" disabled className={cn(pill, "w-full cursor-not-allowed bg-[#eef0f4] text-[#4a4f5c]")}>{w ? fmt(t.lobby.opensOn, when(w.opensAt)) : t.lobby.opensTbd}</button>;
  }
  const checkin = status === "confirmed" || status === "checked_in";
  return (
    <div className={cn("grid gap-2", checkin && "grid-cols-2")}>
      <Link to="/app/events/$eventId/lobby" params={{ eventId }} className={cn(pill, "bg-primary text-primary-foreground")}>{t.lobby.enter}</Link>
      {checkin && <Link to="/app/events/$eventId/checkin" params={{ eventId }} className={cn(pill, "border-[1.5px] border-foreground bg-background")}><QrCode className="size-5" aria-hidden />{t.lobby.checkinTitle}</Link>}
    </div>
  );
}
