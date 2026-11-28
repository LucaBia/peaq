import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { dateParts, holdsSpot, matchesSport, type AppEvent } from "@/lib/app/events";
import type { League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Notice, OptionList, PrimaryButton, Segmented, Sheet } from "./ui";

type Sport = "all" | "run" | "bike";

const label = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
const photoShade = "absolute inset-0 bg-gradient-to-b from-black/35 via-black/15 to-black/80";

function Badge({ children }: { children: ReactNode }) {
  return <span className={cn(label, "rounded-full bg-white px-2.5 py-1 text-black")}>{children}</span>;
}

/** Events tab: sport filter + posters (the soonest one large, the others in two columns). */
export function EventsList({ events, loading }: { events: AppEvent[]; loading?: boolean }) {
  const { t } = useAppLang();
  const [sport, setSport] = useState<Sport>("all");
  const list = events.filter((e) => matchesSport(e, sport));
  const [first, ...rest] = list;

  return (
    <main className="pt-safe flex flex-1 flex-col px-4 animate-in fade-in duration-300">
      <h1 className="px-2 pt-4 text-[2rem] font-bold tracking-tight">{t.app.eventsTitle}</h1>
      <div className="mt-4"><Segmented label={t.ev.filter} value={sport} onChange={setSport} options={(["all", "run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} /></div>
      {first ? (
        <div className="mt-4 space-y-3 pb-8">
          <EventPoster event={first} size="lg" />
          {rest.length > 0 && <div className="grid grid-cols-2 gap-3">{rest.map((e) => <EventPoster key={e.id} event={e} size="sm" />)}</div>}
        </div>
      ) : !loading && (
        <p className="flex flex-1 items-center justify-center px-6 pb-16 text-center text-muted-foreground">{sport === "bike" ? t.ev.emptyBike : t.ev.emptyRun}</p>
      )}
    </main>
  );
}

function EventPoster({ event: e, size }: { event: AppEvent; size: "lg" | "sm" }) {
  const { t, lang } = useAppLang();
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const lg = size === "lg";
  const meta = [e.location, d?.time, e.discipline === "both" ? null : t.ev[e.discipline], e.free ? t.ev.free : null].filter(Boolean).join(" · ");
  return (
    <Link to="/app/events/$eventId" params={{ eventId: e.id }}
      className={cn("relative flex flex-col justify-between overflow-hidden bg-black text-white transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", lg ? "aspect-[10/11] rounded-[1.75rem] p-5" : "aspect-[4/5] rounded-3xl p-3.5")}>
      <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      <div className={photoShade} />
      <div className="relative flex items-start justify-between gap-2">
        {d ? (
          <div className="flex items-start gap-2">
            <span className={cn("font-display leading-[0.85]", lg ? "text-[5.5rem]" : "text-6xl")}>{d.day}</span>
            <span className="pt-1"><span className={cn("font-display block uppercase leading-none", lg ? "text-2xl" : "text-lg")}>{d.month}</span>{lg && <span className={cn(label, "mt-1.5 block")}>{d.weekday}</span>}</span>
          </div>
        ) : <span className={cn(label, "pt-1.5")}>{t.ev.dateTbd}</span>}
        {e.inviteOnly && <Badge>{t.ev.inviteOnly}</Badge>}
      </div>
      <div className="relative">
        <h2 className={cn("font-display uppercase leading-[0.95]", lg ? "text-[2.75rem]" : "text-2xl")}>{e.title}</h2>
        <p className={cn("mt-2 text-white/90", lg ? "text-sm" : "text-xs")}>{meta}</p>
      </div>
    </Link>
  );
}

function Field({ name, children, className }: { name: string; children: ReactNode; className?: string | undefined }) {
  return <div className={className}><dt className={cn(label, "text-muted-foreground")}>{name}</dt><dd className="mt-0.5 font-semibold leading-snug">{children}</dd></div>;
}

/**
 * Confirming a spot at a race where athletes pick their start league (docs/sql/10). `open` is the admin switch;
 * someone already confirmed can still cancel while it is closed.
 */
export type Rsvp = {
  name: string; status: string | null; league: League | null; taken: number; open: boolean; saving: boolean;
  error: false | "full" | "generic"; onConfirm: (league: League) => void; onCancel: () => void;
};

const km = (m: number) => `${(m / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 })} km`;
const euros = (cents: number, lang: "it" | "en") => (cents / 100).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { style: "currency", currency: "EUR" });

/** Event page: the ticket, then what the race has (format, starts by league, notes) and, when it applies, the confirmation bar. */
export function EventDetail({ event: e, bib, rsvp }: { event: AppEvent; bib: number | null | undefined; rsvp?: Rsvp | undefined }) {
  const { t, lang } = useAppLang();
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const sport = e.discipline === "both" ? `${t.ev.run} · ${t.ev.bike}` : t.ev[e.discipline];
  const choose = e.signup === "choose_league";
  const mine = holdsSpot(rsvp?.status) ? rsvp?.league ?? null : null;
  const extras: [string, string][] = [
    ...(e.lapM ? [[t.ev.lap, fmt(t.ev.lapValue, { n: e.lapM })] as [string, string]] : []),
    ...(e.distanceM ? [[t.ev.distance, km(e.distanceM)] as [string, string]] : []),
    ...(e.laps ? [[t.ev.laps, String(e.laps)] as [string, string]] : []),
    ...(e.format === "elimination" ? [[t.ev.format, t.ev.formatElimination] as [string, string]] : []),
    ...(e.waves.length > 0 ? [[t.ev.leagues, e.waves.length === 1 ? t.ev.oneStart : fmt(t.ev.startsN, { n: e.waves.length })] as [string, string]] : []),
  ];

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <header className="pt-safe flex items-center gap-1 px-2 pb-2">
        <Link to="/app/events" aria-label={t.ev.backToEvents} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><ChevronLeft className="size-6" /></Link>
        <h1 className="truncate text-xl font-bold tracking-tight">{e.title}</h1>
      </header>

      <div className="flex-1 space-y-6 px-4 pb-6 pt-2">
        <section className="overflow-hidden rounded-3xl border">
          <div className="relative flex h-36 flex-col justify-between bg-black p-5 text-white">
            <img src={e.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            <div className={photoShade} />
            <p className={cn(label, "relative")}>{[d ? d.full : t.ev.dateTbd, sport].join(" · ")}</p>
            <p className="font-display relative text-[2rem] uppercase leading-none">{e.title}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-5">
            <Field name={t.ev.date}>{d ? d.full : t.ev.dateTbd}</Field>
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
            <Field name={t.ev.yourBib}><span className="font-display text-3xl leading-none">{bib ? `#${bib}` : "—"}</span></Field>
            {choose ? <Field name={t.ev.startWith}>{mine ? t.leagues[mine] : t.ev.startWithValue}</Field> : <Field name={t.ev.sport}>{sport}</Field>}
            <Field name={t.ev.spots}>{e.capacity == null ? "—" : rsvp ? `${rsvp.taken}/${e.capacity}` : e.capacity}</Field>
          </dl>
        </section>

        <EventSections event={e} rsvp={rsvp} />
      </div>

      {choose && <SignupBar event={e} rsvp={rsvp} />}
    </main>
  );
}

/** Bottom bar of a race with confirmations: off while they are closed, then "confirm" or "change / cancel". */
function SignupBar({ event: e, rsvp }: { event: AppEvent; rsvp?: Rsvp | undefined }) {
  const { t } = useAppLang();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<League | null>(null);
  const leagues = e.waves.flatMap((w) => w.leagues);
  const hints: Partial<Record<League, string>> = t.ev.startHint;
  const off = (text: string) => <button type="button" disabled className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-muted px-4 text-center text-base font-semibold text-muted-foreground">{text}</button>;
  const closedText = e.startsAt ? t.ev.closed : t.ev.closedTbd;
  if (rsvp?.status === "checked_in") return null;
  return (
    // Sits just above the tab bar of the app layout (3.5rem + its bottom safe area + 1px border).
    <div className="sticky z-20 space-y-2 border-t bg-background/95 px-4 py-3 backdrop-blur" style={{ bottom: "calc(3.5rem + max(env(safe-area-inset-bottom), 1rem) + 1px)" }}>
      {!rsvp ? off(closedText) : rsvp.status === "cancelled_by_admin" ? off(t.ev.removed) : (
        <>
          {rsvp.error && <Notice tone="error">{rsvp.error === "full" ? t.ev.full : t.ev.saveError}</Notice>}
          {rsvp.status === "confirmed" ? (
            <div className={cn("grid gap-2", rsvp.open && "grid-cols-2")}>
              {rsvp.open && <PrimaryButton variant="outline" loading={rsvp.saving} onClick={() => { setPick(rsvp.league); setOpen(true); }}>{t.ev.change}</PrimaryButton>}
              <PrimaryButton variant="outline" disabled={rsvp.saving} onClick={rsvp.onCancel}>{t.ev.cancel}</PrimaryButton>
            </div>
          ) : rsvp.open ? <PrimaryButton loading={rsvp.saving} onClick={() => { setPick(null); setOpen(true); }}>{t.ev.confirm}</PrimaryButton> : off(closedText)}
          <Sheet open={open} onOpenChange={setOpen} title={t.ev.chooseTitle}>
            <OptionList options={leagues.map((l) => ({ value: l, label: t.leagues[l], sub: hints[l] }))} value={pick} onSelect={setPick} />
            <div className="px-6 pt-4"><PrimaryButton disabled={!pick} onClick={() => { if (pick) { rsvp.onConfirm(pick); setOpen(false); } }}>{pick ? t.ev.confirmCta : t.ev.chooseFirst}</PrimaryButton></div>
          </Sheet>
        </>
      )}
    </div>
  );
}

function EventSections({ event: e, rsvp }: { event: AppEvent; rsvp?: Rsvp | undefined }) {
  const { t, lang } = useAppLang();
  const h2 = "text-xl font-bold tracking-tight";
  const d = e.startsAt ? dateParts(e.startsAt, lang) : null;
  const mine = holdsSpot(rsvp?.status) ? rsvp : null;
  const hints: Partial<Record<League, string>> = t.ev.startHint;
  const access = [e.inviteOnly ? t.ev.inviteOnly : null, e.capacity ? fmt(t.ev.spotsN, { n: e.capacity }) : null].filter(Boolean).join(" · ");
  const cost = [e.free ? t.ev.freeLong : fmt(t.ev.price, { p: euros(e.priceCents, lang) }), e.inviteOnly && !d ? t.ev.inviteWhenDate : null].filter(Boolean).join(" ");
  return (
    <>
      {mine ? (
        <div className="rounded-3xl bg-success/10 p-5">
          <p className={cn(label, "flex items-center gap-1.5")}><Check className="size-4 text-success" aria-hidden />{t.ev.confirmed}</p>
          <p className="mt-1 text-2xl font-bold leading-tight">{fmt(t.ev.confirmedHi, { name: mine.name })}</p>
          {mine.league && <p className="mt-1 font-semibold">{fmt(t.ev.confirmedWith, { league: t.leagues[mine.league] })}</p>}
          <p className="mt-2 text-sm text-muted-foreground">{mine.status === "checked_in" ? t.ev.checkedIn : d ? fmt(t.ev.confirmedDated, { date: d.full, time: d.time }) : t.ev.confirmedTbd}</p>
        </div>
      ) : (access || e.free) && (
        <div className="rounded-3xl bg-muted p-5">
          {access && <p className="font-semibold">{access}</p>}
          <p className={cn("text-sm text-muted-foreground", access && "mt-1")}>{cost}</p>
        </div>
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

      {e.waves.length > 0 && (
        <section>
          <h2 className={cn(h2, "px-1")}>{t.ev.startsTitle}</h2>
          {e.signup === "choose_league" && <p className="mt-1 px-1 text-sm text-muted-foreground">{t.ev.startsSub}</p>}
          <ul className="mt-3 divide-y rounded-3xl border">
            {e.waves.flatMap((w) => w.leagues.map((l) => (
              <li key={l} className="flex items-start gap-3 p-4">
                <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: `var(--league-${l})` }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-2 font-semibold">{t.leagues[l]}{w.startsAt && <span className="shrink-0 text-sm font-normal text-muted-foreground">{fmt(t.ev.startAt, { time: dateParts(w.startsAt, lang).time })}</span>}</p>
                  {e.signup === "choose_league" && hints[l] && <p className="text-sm text-muted-foreground">{hints[l]}</p>}
                </div>
              </li>
            )))}
          </ul>
        </section>
      )}

      {(e.description || e.meetingPoint || e.location) && (
        <section className="px-1">
          <h2 className={h2}>{t.ev.info}</h2>
          {e.description && <p className="mt-2 whitespace-pre-line text-muted-foreground">{e.description}</p>}
          {(e.meetingPoint ?? e.location) && <p className="mt-3 flex items-start gap-1.5 text-sm font-medium"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{e.meetingPoint ? `${t.ev.meeting}: ${e.meetingPoint}` : e.location}</span></p>}
          {/* The only rules page so far is the one of the lap-elimination race. */}
          {e.format === "elimination" && <Link to="/app/rules" className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">{t.ev.rulesLink}<ChevronRight className="size-4" aria-hidden /></Link>}
        </section>
      )}

      {e.briefing && (
        <section className="px-1">
          <h2 className={h2}>{t.ev.briefing}</h2>
          <p className="mt-2 whitespace-pre-line text-muted-foreground">{e.briefing}</p>
        </section>
      )}
    </>
  );
}
