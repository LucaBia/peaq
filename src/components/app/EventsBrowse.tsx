import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, List, Rows2, Search, X } from "lucide-react";
import { formatMeters, useUnits, type DistanceUnit } from "@/lib/app/units";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { dateParts, isUpcoming, singleStart, type AppEvent, type EventSummary, type MyReg } from "@/lib/app/events";
import {
  calendarRange, dayLabel, eventBadge, monthLabel, monthOf, monthWeeks, raceDay, racesByDay, searchEvents, shiftMonth, startMonth, weekdayInitials,
  type EventsLayout, type EventsSearch, type EventTag,
} from "@/lib/app/eventViews";
import { cn } from "@/lib/utils";

/**
 * The pieces of the Events tab (Figma C1): the poster and the row of a race, the three round buttons that change the
 * view, the calendar and the search. Events.tsx puts them together.
 */
export const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
/** Darker at the top than it was (35%): the big white date sits there, also on a light sky. */
export const photoShade = "absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-black/80";
/** Small white text over a photo sits on its own dark chip: the shade alone does not reach 4.5:1 on a light photo. */
export const photoLabel = cn(label, "w-fit rounded-full bg-black/60 px-2.5 py-1 text-white");
export const km = (m: number, lang: "it" | "en", unit: DistanceUnit = "km") => formatMeters(m, unit, lang);

/** «Su invito» on a poster: white on the app blue, as in Figma C1 (7:1). */
function Badge({ children }: { children: ReactNode }) {
  return <span className={cn(label, "rounded-full bg-primary px-2.5 py-1 text-primary-foreground")}>{children}</span>;
}

/** My registrations and the numbers of the races (docs/sql/24), by race id: both optional, the views work without. */
export type Around = { mine?: Record<string, MyReg> | undefined; summaries?: Record<string, EventSummary> | undefined };
/** What a race says about me or its spots, already in words: a coloured tag and a short note next to it. */
export type RaceTag = { kind: EventTag | null; tag: string | null; note: string | null };

// Green = I am in, red = sold out, blue = something of mine still open (to pay, waiting list, offered spot). Always white text.
const tagTone: Record<EventTag, string> = { in: "bg-success text-white", full: "bg-[#e1232d] text-white", toPay: "bg-primary text-primary-foreground", waiting: "bg-primary text-primary-foreground", offered: "bg-primary text-primary-foreground" };
function Tag({ kind, children }: { kind: EventTag; children: ReactNode }) {
  return <span className={cn(label, "w-fit shrink-0 rounded-full px-2.5 py-1", tagTone[kind])}>{children}</span>;
}

export function useEventTag({ mine, summaries }: Around) {
  const { t, lang } = useAppLang();
  return (e: AppEvent): RaceTag => {
    const b = eventBadge(e, mine?.[e.id], summaries?.[e.id]), n = b.note;
    const tag = b.tag === "in" ? (e.signup === "register" ? t.reg.registeredTag : t.ev.tagConfirmed) : b.tag === "toPay" ? t.races.mine.toPay
      : b.tag === "waiting" ? t.races.mine.waiting : b.tag === "offered" ? t.ev.tagOffered : b.tag === "full" ? t.ev.tagFull : null;
    const opens = n?.kind === "opens" ? dateParts(n.at, lang) : null;
    const note = !n ? null : n.kind === "league" ? (singleStart(e) ? t.ev.singleStart : fmt(t.ev.confirmedWith, { league: t.leagues[n.league] })) : n.kind === "waiting" ? fmt(t.ev.waitingN, { n: n.n })
      : opens ? fmt(t.ev.opensOn, { date: `${opens.day} ${opens.month}` }) : t.reg.offClosed;
    return { kind: b.tag, tag, note };
  };
}

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
/**
 * A link drawn like the main button of the athlete app (PrimaryButton): a button inside a link would be two controls
 * in one for a screen reader. Primary = blue, outline = black border.
 */
export const linkButton = (variant: "primary" | "outline" = "primary") => cn("flex h-14 w-full items-center justify-center gap-2 rounded-full text-lg font-semibold transition-all active:scale-[0.98]", focus,
  variant === "primary" ? "bg-primary text-primary-foreground" : "border-[1.5px] border-foreground bg-background");

/** A race as a poster: the soonest one large, the others in two columns, one wide under the calendar. */
export function EventPoster({ event: e, size, tag }: { event: AppEvent; size: "lg" | "sm" | "wide"; tag?: RaceTag | undefined }) {
  const { t, lang } = useAppLang();
  const { units } = useUnits(lang);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const sm = size === "sm", lg = size === "lg";
  // Figma C1: place · time · distance (or the loop). The sport is a «Bici» chip on bike races: running is the default.
  const length = e.distanceM ? km(e.distanceM, lang, units.distance) : e.lapM ? `${t.ev.lap} ${km(e.lapM, lang, units.distance)}` : null;
  const meta = [e.location, d?.time, length, e.free ? t.ev.free : null].filter(Boolean).join(" · ");
  const chip = tag?.kind && tag.tag ? <Tag kind={tag.kind}>{tag.tag}</Tag> : null;
  return (
    <Link to="/app/events/$eventId" params={{ eventId: e.id }}
      className={cn("relative flex flex-col justify-between overflow-hidden bg-black text-white transition-transform active:scale-[0.98]", focus, lg ? "aspect-[10/11] rounded-[1.75rem] p-5" : sm ? "aspect-[4/5] rounded-3xl p-3.5" : "aspect-[17/10] rounded-[1.75rem] p-5")}>
      <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      <div className={photoShade} />
      <div className="relative flex items-start justify-between gap-2">
        {d ? (
          <div className="flex items-start gap-2">
            <span className={cn("font-display leading-[0.85]", lg ? "text-[5.5rem]" : sm ? "text-6xl" : "text-[4.5rem]")}>{d.day}</span>
            {/* The weekday is small text: on its own dark chip, like every small label over a photo. */}
            <span className="pt-1"><span className={cn("font-display block uppercase leading-none", sm ? "text-lg" : "text-2xl")}>{d.month}</span>{!sm && <span className={cn(photoLabel, "mt-1.5 block")}>{d.weekday}</span>}</span>
          </div>
        ) : <span className={photoLabel}>{t.ev.dateTbd}</span>}
        {/* On a small poster the tag goes above the title: next to the date a long one ("In lista d'attesa") would not fit. */}
        <span className="flex flex-col items-end gap-1.5">{!sm && chip}{e.inviteOnly && <Badge>{t.ev.inviteOnly}</Badge>}{e.discipline === "bike" && <span className={photoLabel}>{t.ev.bike}</span>}</span>
      </div>
      <div className="relative">
        {sm && chip && <p className="mb-1.5 flex">{chip}</p>}
        <h2 className={cn("font-display uppercase leading-[0.95]", lg ? "text-[2.75rem]" : sm ? "text-2xl" : "text-[2.25rem]")}>{e.title}</h2>
        <p className={cn("mt-2 text-white/90", sm ? "text-xs" : "text-sm")}>{meta}</p>
      </div>
    </Link>
  );
}

/** A race as a row of the list (Figma C1 · lista): the photo with the date, then name, when and where, sport and spots, and what it says about me. */
export function EventRow({ event: e, tag, summary: s }: { event: AppEvent; tag: RaceTag; summary?: EventSummary | undefined }) {
  const { t, lang } = useAppLang();
  const { units } = useUnits(lang);
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const spots = s && e.capacity != null ? `${s.taken} / ${e.capacity}` : s && s.taken > 0 ? (s.taken === 1 ? t.ev.signed1 : fmt(t.ev.signedN, { n: s.taken }))
    : e.capacity != null ? (e.capacity === 1 ? t.ev.spots1 : fmt(t.ev.spotsN, { n: e.capacity })) : null;
  const facts = [e.discipline === "both" ? t.disc.both : t.ev[e.discipline], e.distanceM ? km(e.distanceM, lang, units.distance) : e.lapM ? `${t.ev.lap} ${km(e.lapM, lang, units.distance)}` : null, spots, e.free ? t.ev.free : null];
  return (
    <Link to="/app/events/$eventId" params={{ eventId: e.id }} className={cn("flex items-center gap-3.5 rounded-[1.75rem] border-[1.5px] p-3 transition-transform active:scale-[0.99]", focus)}>
      <span className="relative flex size-[5.75rem] shrink-0 flex-col overflow-hidden rounded-[1.25rem] bg-black px-2.5 py-1.5 text-white">
        <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        {/* Dark down to the month too (13px white text): 4.5:1 also on a light photo. */}
        <span className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/55 to-black/35" />
        {d && <><span className="font-display relative text-[2.5rem] leading-none">{d.day}</span><span className="font-display relative text-[0.8125rem] uppercase leading-tight">{d.month}</span></>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xl leading-tight">{e.title}</span>
        <span className="mt-1 block truncate text-sm text-muted-foreground">{(d ? [d.weekday, d.time, e.location] : [t.ev.dateTbd, e.location]).filter(Boolean).join(" · ")}</span>
        <span className="block truncate text-sm text-muted-foreground">{facts.filter(Boolean).join(" · ")}</span>
        {(tag.tag || tag.note || e.inviteOnly) && (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {tag.kind && tag.tag && <Tag kind={tag.kind}>{tag.tag}</Tag>}
            {tag.note ?? (e.inviteOnly && !tag.tag ? t.ev.inviteOnly : null)}
          </span>
        )}
      </span>
    </Link>
  );
}

/**
 * The three round buttons next to «Eventi». The first one changes between posters and list (and, from the calendar or
 * the search, goes back to the one in use); the other two open and close the calendar and the search.
 */
export function ViewSwitch({ layout, view, onLayout, onView }: { layout: EventsLayout; view: EventsSearch["view"]; onLayout: (v: EventsLayout) => void; onView: (v: EventsSearch["view"]) => void }) {
  const { t } = useAppLang();
  // What the first button shows next: the other layout while browsing, the layout in use from the calendar or the search.
  const next: EventsLayout = view ? layout : layout === "cards" ? "list" : "cards";
  const round = (on: boolean) => cn("flex size-11 items-center justify-center rounded-full border shadow-sm transition-colors", focus, on ? "border-foreground bg-foreground text-background" : "bg-background");
  return (
    <div role="group" aria-label={t.ev.viewLabel} className="flex gap-2">
      <button type="button" onClick={() => (view ? onView(undefined) : onLayout(next))} aria-label={next === "list" ? t.ev.viewList : t.ev.viewCards} className={round(false)}>
        {next === "list" ? <List className="size-5" aria-hidden /> : <Rows2 className="size-5" aria-hidden />}
      </button>
      <button type="button" onClick={() => onView(view === "calendar" ? undefined : "calendar")} aria-pressed={view === "calendar"} aria-label={t.ev.viewCalendar} className={round(view === "calendar")}><CalendarDays className="size-5" aria-hidden /></button>
      <button type="button" onClick={() => onView(view === "search" ? undefined : "search")} aria-pressed={view === "search"} aria-label={t.ev.viewSearch} className={round(view === "search")}><Search className="size-5" aria-hidden /></button>
    </div>
  );
}

// The bike dot is red and the running dot blue, as in Figma; the day also says the sport in words for who can't tell them apart.
const dot = { run: "bg-primary", bike: "bg-[#b42318]" } as const;

/**
 * The calendar (Figma C1 · Calendario): one month, a dot under the days with a race, black the days of my races, a ring
 * on today. Under it the races of the month, or of the day tapped; then those with the date to be announced, which are
 * on no day. Days and months are in Italian time.
 */
export function EventsCalendar({ events, month: asked, onMonth, mine, summaries }: { events: AppEvent[]; month?: string | undefined; onMonth: (m: string) => void } & Around) {
  const { t, lang } = useAppLang();
  const tagOf = useEventTag({ mine, summaries });
  const range = calendarRange(events);
  const month = asked && asked >= range.min && asked <= range.max ? asked : startMonth(events);
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && monthOf(picked) === month ? picked : null;
  const byDay = racesByDay(events), today = raceDay(Date.now());
  const shown = day ? byDay[day] ?? [] : Object.keys(byDay).filter((d) => monthOf(d) === month).sort().flatMap((d) => byDay[d]!);
  const tbd = events.filter((e) => e.startsAt === null);
  const arrow = cn("flex size-11 items-center justify-center rounded-full hover:bg-muted disabled:text-[#9aa0ad] disabled:hover:bg-transparent", focus);
  return (
    <div className="mt-4 space-y-4 pb-8">
      <section className="rounded-[1.75rem] border-[1.5px] px-2 pb-4 pt-2">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => onMonth(shiftMonth(month, -1))} disabled={month <= range.min} aria-label={t.ev.calPrev} className={arrow}><ChevronLeft className="size-5" aria-hidden /></button>
          <h2 aria-live="polite" className="text-xl font-medium">{monthLabel(month, lang)}</h2>
          <button type="button" onClick={() => onMonth(shiftMonth(month, 1))} disabled={month >= range.max} aria-label={t.ev.calNext} className={arrow}><ChevronRight className="size-5" aria-hidden /></button>
        </div>
        <div className="mt-1 grid grid-cols-7 justify-items-center text-xs text-muted-foreground" aria-hidden>{weekdayInitials(lang).map((w, i) => <span key={i} className="py-1.5">{w}</span>)}</div>
        <div className="grid grid-cols-7 justify-items-center gap-y-1">
          {monthWeeks(month).flat().map((d, i) => {
            if (!d) return <span key={i} />;
            const races = byDay[d] ?? [], isMine = races.some((e) => tagOf(e).kind === "in");
            const sports = (["run", "bike"] as const).filter((s) => races.some((e) => e.discipline === s || e.discipline === "both"));
            const circle = cn("flex size-11 items-center justify-center rounded-full text-[0.9375rem] tabular-nums",
              isMine ? "bg-foreground font-semibold text-background" : d === today ? "border-[1.5px] border-foreground" : d < today && "text-muted-foreground");
            const names = races.map((e) => `${e.title} (${e.discipline === "both" ? t.disc.both : t.ev[e.discipline]})`).join(", ");
            return (
              <div key={d} className="flex h-14 flex-col items-center gap-0.5">
                {races.length > 0 ? (
                  <button type="button" onClick={() => setPicked(day === d ? null : d)} aria-pressed={day === d} aria-label={fmt(isMine ? t.ev.calDayMine : t.ev.calDay, { day: dayLabel(d, lang), races: names })}
                    className={cn(circle, focus, day === d && "ring-2 ring-primary ring-offset-2 ring-offset-background")}>{Number(d.slice(8))}</button>
                ) : <span className={circle}>{Number(d.slice(8))}{d === today && <span className="sr-only"> ({t.ev.calToday})</span>}</span>}
                <span className="flex h-2 gap-1" aria-hidden>{sports.map((s) => <span key={s} className={cn("size-2 rounded-full", dot[s])} />)}</span>
              </div>
            );
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-3 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5"><span className={cn("size-2 rounded-full", dot.run)} aria-hidden />{t.ev.calRun}</li>
          <li className="flex items-center gap-1.5"><span className={cn("size-2 rounded-full", dot.bike)} aria-hidden />{t.ev.calBike}</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-foreground" aria-hidden />{t.ev.calIn}</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-full border-[1.5px] border-foreground" aria-hidden />{t.ev.calToday}</li>
        </ul>
      </section>

      <section className="space-y-3" aria-live="polite">
        {/* The month is already written on the calendar: only a tapped day gets its own title. */}
        {day && <h2 className={cn(label, "px-2 text-muted-foreground")}>{dayLabel(day, lang)}</h2>}
        {shown.length > 0 ? shown.map((e) => <EventPoster key={e.id} event={e} size="wide" tag={tagOf(e)} />) : <p className="px-2 py-4 text-center text-muted-foreground">{t.ev.calEmpty}</p>}
      </section>
      {tbd.length > 0 && (
        <section className="space-y-3">
          <h2 className={cn(label, "px-2 pt-2 text-muted-foreground")}>{t.ev.dateTbd}</h2>
          <div className="grid grid-cols-2 gap-3">{tbd.map((e) => <EventPoster key={e.id} event={e} size="sm" tag={tagOf(e)} />)}</div>
        </section>
      )}
    </div>
  );
}

/**
 * The search (Figma C1 · Cerca): one field that looks in the name and in the place of the races. Nothing typed: the
 * races to come, as posters. The filters by distance, period, type and level are for later («Ricerca e filtri avanzati»).
 */
export function EventsSearchView({ events, q, onQ, mine, summaries }: { events: AppEvent[]; q?: string | undefined; onQ: (q: string) => void } & Around) {
  const { t, lang } = useAppLang();
  const tagOf = useEventTag({ mine, summaries });
  // The field keeps its own text (the address follows it a moment later): typing never waits for the router.
  const [text, setText] = useState(q ?? "");
  const change = (v: string) => { setText(v); onQ(v.trim()); };
  const typed = text.trim(), found = searchEvents(events, typed), upcoming = events.filter(isUpcoming);
  return (
    <div className="mt-4 space-y-4 pb-8">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input type="search" autoFocus enterKeyHint="search" autoComplete="off" value={text} maxLength={60} onChange={(ev) => change(ev.target.value)} placeholder={t.ev.searchPlaceholder} aria-label={t.ev.searchPlaceholder}
          className="h-12 w-full rounded-full bg-muted pl-12 pr-12 text-base outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:hidden" />
        {text && <button type="button" onClick={() => change("")} aria-label={t.ev.searchClear} className={cn("absolute right-0.5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground", focus)}><X className="size-5" aria-hidden /></button>}
      </div>
      <div aria-live="polite">
        {!typed ? (
          upcoming.length > 0 ? <div className="grid grid-cols-2 gap-3">{upcoming.map((e) => <EventPoster key={e.id} event={e} size="sm" tag={tagOf(e)} />)}</div>
            : <p className="px-2 py-6 text-center text-muted-foreground">{t.ev.emptyAll}</p>
        ) : found.length === 0 ? <p className="px-2 py-6 text-center text-muted-foreground">{fmt(t.ev.searchNone, { q: typed })}</p> : (
          <section className="rounded-[1.75rem] border-[1.5px] py-2">
            <h2 className={cn(label, "px-5 pb-1 pt-2 text-muted-foreground")}>{t.ev.searchRaces}</h2>
            <ul className="divide-y">
              {found.map((e) => {
                const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
                // "mar 10 nov · 19:15" as in Figma; a past race is told apart by its full date, year included.
                const when = !d ? [t.ev.dateTbd] : isUpcoming(e) ? [d.short, d.time] : [d.full];
                return (
                  <li key={e.id}>
                    <Link to="/app/events/$eventId" params={{ eventId: e.id }} className={cn("flex min-h-14 flex-col justify-center px-5 py-2.5 hover:bg-muted/50", focus)}>
                      <span className="truncate text-[1.0625rem] font-medium">{e.title}</span>
                      <span className="truncate text-sm text-muted-foreground">{[...when, e.location, tagOf(e).tag].filter(Boolean).join(" · ")}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
