import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Loader2, MoreHorizontal } from "lucide-react";
import { clubHex, type ClubSport } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { komootTour, komootTourUrl } from "@/lib/app/komoot";
import {
  eventAsOuting, OUTING_DETAILS_MAX, OUTING_PLACE_MAX, OUTING_TITLE_MAX, outingDay, outingError, outingNeed, outingWhen,
  type ClubEvent, type ClubEvents, type NextRace, type NextRaceWho, type Outing, type OutingDetail, type OutingErrorKey, type OutingInput, type RacePerson,
} from "@/lib/app/outings";
import { initials } from "@/lib/app/rankings";
import { leagueColorVar, leagueInk, LEAGUE_TEXT } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { AthleteLink } from "./Athletes";
import { clubCard, clubLabel } from "./Clubs";
import { BackHeader, BottomBar, Field, Loading, Notice, PrimaryButton, Segmented, Sheet, TextInput, staggerCls, EmptyArt, tintStyle } from "./ui";

/**
 * The light card in the club colour (Figma G3: the colour at 8%). Here at 4%: on 8% the grey text (#6B7080) of the
 * cards stays under 4.5:1 with every club colour; at 4% it reaches it with all seven, and so does the label in the
 * club colour.
 */
export const clubTint = tintStyle;
const tint = clubTint;
const pill = "flex h-tap min-w-24 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-body font-semibold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** How many people «Chi viene?» lists before «+N». */
const WHO_MAX = 8;
/** The bib number on a small tile in the colour of the league (black text on the light leagues, white on Cresta and PEAQ); the initials without a bib. */
function BibChip({ p, label }: { p: RacePerson; label: string }) {
  return (
    <span className={cn("flex h-7 min-w-9 shrink-0 items-center justify-center rounded-mark px-1.5 text-note font-semibold tabular-nums", !p.league && "bg-muted")}
      style={p.league ? { background: leagueColorVar(p.league), color: leagueInk(p.league) } : undefined}>
      {p.bib != null ? <><span className="sr-only">{fmt(label, { n: p.bib })}</span><span aria-hidden>{p.bib}</span></> : <span aria-hidden>{initials(p.username)}</span>}
    </span>
  );
}

/**
 * «Prossima gara insieme» (Figma G3, G6): the first race ahead with at least 2 members. «Ci sei» when I have a place,
 * otherwise «Vedi». For the members of the club also «Chi viene?» (docs/sql/53): `who` lists the members with a place,
 * as the others may see them, and the button becomes «Vengo anch'io» while I could still sign up (it only opens the page
 * of the race) or «Ci sei anche tu». Without `who` (not a member, script 53 not run, another race) the card stays as it was.
 */
export function NextRaceCard({ race, color, who, athleteLinks = true }: { race: NextRace; color: string; who?: NextRaceWho | null | undefined; athleteLinks?: boolean }) {
  const { t, lang } = useAppLang();
  const to = t.outing;
  const hex = clubHex(color);
  const list = who && who.eventId === race.eventId ? who : null;
  const meIn = list ? list.meIn : race.meIn;
  const label = list ? (meIn ? to.youToo : list.signupOpen ? to.comeToo : to.see) : meIn ? to.youreIn : to.see;
  // Full colour for what I can do or did before script 53; «Ci sei anche tu» is a state, drawn as the «Ci sei» of an outing.
  const look = list && meIn ? "outline" : meIn || list?.signupOpen ? "full" : "plain";
  const more = list ? list.people.length - WHO_MAX : 0;
  return (
    <section className="tint-card rounded-card border p-4 pl-5" style={tint(hex)}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className={clubLabel} style={{ color: hex }}>{to.nextRace}</p>
          <h3 className="mt-0.5 truncate text-card-title font-medium">{race.title}</h3>
          <p className="truncate text-body-sm text-muted-foreground">{[outingDay(race.startsAt, lang), race.members === 1 ? to.nextRace1 : fmt(to.nextRaceN, { n: race.members })].join(" · ")}</p>
        </div>
        <Link to="/app/events/$eventId" params={{ eventId: race.eventId }} className={cn(pill, look === "full" ? "text-white" : "border-[1.5px] bg-background")}
          style={look === "full" ? { background: hex } : look === "outline" ? { borderColor: hex, color: hex } : undefined}
          aria-label={`${label}: ${race.title}`}>{label}</Link>
      </div>
      {list && list.people.length > 0 && (
        <div className="mt-3 border-t border-black/10 pt-2">
          <h4 className={cn(clubLabel, "text-muted-foreground")}>{to.whoTitle}</h4>
          <ul className="flex flex-wrap gap-x-4">
            {list.people.slice(0, WHO_MAX).map((p) => (
              <li key={p.userId} className="min-w-0">
                <AthleteLink id={p.userId} on={athleteLinks && !p.isMe} className="flex min-h-tap min-w-0 items-center gap-2 rounded-box focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <BibChip p={p} label={to.whoBib} /><span className="truncate text-body font-medium">{p.isMe ? `${p.username} (${to.you})` : p.username}</span>
                </AthleteLink>
              </li>
            ))}
            {more > 0 && <li className="flex min-h-tap items-center text-body text-muted-foreground tabular-nums">{fmt(to.whoMore, { n: more })}</li>}
          </ul>
          {list.people.length < list.members && <p className="text-note text-muted-foreground">{to.whoHidden}</p>}
        </div>
      )}
    </section>
  );
}

/**
 * The outings of a club for its members (Figma G3): one card each, the first one is «the next outing». Members say
 * «I'm in» from the card; captain and vice have «New» (not with `noNew`: the «Eventi» tab has its own link). No outing:
 * captain and vice see the way to create one, the others nothing.
 */
export function OutingCards({ clubId, color, outings, manages, onGoing, noNew }: {
  clubId: string; color: string; outings: Outing[]; manages: boolean; onGoing: (o: Outing, going: boolean) => Promise<unknown>; noNew?: boolean;
}) {
  const { t, lang } = useAppLang();
  const to = t.outing;
  const hex = clubHex(color);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<OutingErrorKey | null>(null);
  const toggle = (o: Outing) => {
    if (busy) return;
    setBusy(o.id); setError(null);
    onGoing(o, !o.meGoing).catch((e) => setError(outingError(e))).finally(() => setBusy(null));
  };
  const newLink = <Link to="/app/clubs/$clubId/outings/new" params={{ clubId }} aria-label={to.newOuting} className="-my-2 -mr-2 flex min-h-tap shrink-0 items-center gap-0.5 rounded-full px-2 text-body font-semibold focus-visible:outline-2 focus-visible:outline-ring" style={{ color: hex }}>{to.newShort}<ChevronRight className="size-4" aria-hidden /></Link>;
  if (outings.length === 0) return manages ? (
    <section className="tint-card rounded-card border p-4 pl-5" style={tint(hex)}>
      <div className="flex items-start gap-3"><p className={cn(clubLabel, "flex-1 pt-0.5")} style={{ color: hex }}>{to.none}</p>{newLink}</div>
      <p className="mt-1 text-body-sm text-muted-foreground">{to.noneSub}</p>
    </section>
  ) : null;
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{to.err[error]}</Notice>}
      {outings.map((o, i) => {
        const off = o.status === "cancelled", started = Date.parse(o.startsAt) <= Date.now();
        return (
          <section key={o.id} className="tint-card rounded-card border p-4 pl-5" style={tint(hex)}>
            <div className="flex items-start gap-3">
              <p className={cn(clubLabel, "flex-1 pt-0.5")} style={{ color: hex }}>{i === 0 ? to.next : to.later}</p>
              {i === 0 && manages && !noNew && newLink}
            </div>
            <div className="mt-0.5 flex items-center gap-3">
              <Link to="/app/clubs/$clubId/outings/$outingId" params={{ clubId, outingId: o.id }} className="block min-w-0 flex-1 rounded-box focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <h3 className={cn("truncate text-card-title font-medium", off && "text-muted-foreground line-through")}>{o.title}</h3>
                <p className="truncate text-body-sm text-muted-foreground">{[outingWhen(o.startsAt, lang), o.meetingPoint].filter(Boolean).join(" · ")}</p>
              </Link>
              {off ? <span className="shrink-0 rounded-full bg-background px-3 py-1 text-note font-medium">{to.cancelledTag}</span>
                : !started && (
                  <button type="button" disabled={!!busy} onClick={() => toggle(o)} aria-pressed={o.meGoing} aria-label={`${o.meGoing ? to.youreIn : to.imIn}: ${o.title}`}
                    className={cn(pill, o.meGoing ? "border-[1.5px] bg-background" : "text-white")} style={o.meGoing ? { borderColor: hex, color: hex } : { background: hex }}>
                    {busy === o.id && <Loader2 className="size-4 animate-spin" aria-hidden />}{o.meGoing ? to.youreIn : to.imIn}
                  </button>
                )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * The «Eventi» tab of the club page (docs/sql/52): the outings ahead and, below, the last ones gone by. Members get the
 * cards of the board, with «I'm in»; captain and vice the link to create one. Who is not a member sees title, day and
 * time, sport, details and route, never the meeting point nor who is in, and reads «join the club to take part» where
 * the button would be. `events` undefined = not read yet; null = can't be read now (no error on screen).
 */
export function ClubEventsTab({ clubId, color, events, manages, onGoing }: {
  clubId: string; color: string; events: ClubEvents | null | undefined; manages: boolean; onGoing?: ((o: Outing, going: boolean) => Promise<unknown>) | undefined;
}) {
  const { t, lang } = useAppLang();
  const to = t.outing;
  const hex = clubHex(color);
  if (events === undefined) return <Loading className="py-10" />;
  if (events === null) return <section className={cn(clubCard, "p-5")}><h3 className="text-card-title font-semibold">{to.evUnavailable}</h3><p className="mt-1 text-body-sm text-muted-foreground">{to.evUnavailableSub}</p></section>;
  const member = events.member;
  const tag = <span className="shrink-0 rounded-full bg-background px-3 py-1 text-note font-medium">{to.cancelledTag}</span>;
  const routeLink = (e: ClubEvent) => {
    const tour = komootTour(e.routeUrl);
    return tour ? <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer" aria-label={`${to.openRoute}: ${e.title}`} className="mt-1 flex min-h-tap w-fit items-center gap-1 rounded-box text-body font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{to.openRoute}<ChevronRight className="size-4" aria-hidden /></a> : null;
  };
  return (
    <>
      <div className="flex min-h-tap items-center gap-3 px-2">
        <p className={cn(clubLabel, "flex-1 text-muted-foreground")}>{to.evUpcoming}</p>
        {manages && <Link to="/app/clubs/$clubId/outings/new" params={{ clubId }} className="flex min-h-tap shrink-0 items-center gap-0.5 rounded-full border-[1.5px] px-4 text-body font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{to.newOuting}<ChevronRight className="size-4" aria-hidden /></Link>}
      </div>
      {events.upcoming.length === 0 ? (
        <section className={cn(clubCard, "p-5 text-center")}>
          <EmptyArt kind="flag" className="mb-3" />
          <h3 className="text-card-title font-semibold">{to.none}</h3>
          <p className="mt-1 text-body-sm text-muted-foreground">{manages ? to.noneSub : member ? to.evNoneMember : to.evNoneVisitor}</p>
        </section>
      ) : member && onGoing ? <OutingCards clubId={clubId} color={color} outings={events.upcoming.map(eventAsOuting)} manages={manages} onGoing={onGoing} noNew /> : (
        <ul className="space-y-3">
          {events.upcoming.map((e) => {
            const off = e.status === "cancelled", started = Date.parse(e.startsAt) <= Date.now();
            return (
              <li key={e.id} className="tint-card rounded-card border p-4 pl-5" style={tint(hex)}>
                <div className="flex items-start gap-3"><p className={cn(clubLabel, "flex-1 pt-0.5")} style={{ color: hex }}>{to.evVisitorTag}</p>{off && tag}</div>
                <h3 className={cn("mt-0.5 break-words text-card-title font-medium", off && "text-muted-foreground line-through")}>{e.title}</h3>
                <p className="text-body-sm text-muted-foreground">{[outingWhen(e.startsAt, lang), t.ev[e.sport]].join(" · ")}</p>
                {e.details && <p className="mt-1 break-words text-body">{e.details}</p>}
                {routeLink(e)}
                {!off && !started && <p className="mt-2 text-body-sm font-medium">{to.evJoinToTake}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {events.past.length > 0 && (
        <>
          <p className={cn(clubLabel, "px-2 pt-2 text-muted-foreground")}>{to.evPast}</p>
          <ul className={cn(clubCard, "divide-y px-4")}>
            {events.past.map((e) => {
              const off = e.status === "cancelled";
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate font-medium", off && "text-muted-foreground line-through")}>{e.title}</span>
                    <span className="block truncate text-body-sm text-muted-foreground">{[outingWhen(e.startsAt, lang), member ? e.meetingPoint : t.ev[e.sport], member ? null : e.details].filter(Boolean).join(" · ")}</span>
                  </span>
                  {off && <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-note font-medium">{to.cancelledTag}</span>}
                </>
              );
              return (
                <li key={e.id}>
                  {member ? <Link to="/app/clubs/$clubId/outings/$outingId" params={{ clubId, outingId: e.id }} className="flex min-h-row items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{body}<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></Link>
                    : <div className="flex min-h-row items-center gap-3 py-2">{body}</div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="px-2 text-body-sm text-muted-foreground">{member ? to.note : to.evVisitorNote}</p>
    </>
  );
}

/**
 * New outing / edit outing (Figma G14): what, when, meeting point, distance and pace, and for a «run and bike» club the
 * sport; a Komoot route if there is one. No «pin» (the next outing is always on top of the board) and no «notify the
 * members» (club notifications don't exist yet). The button says what is missing.
 */
export function OutingForm({ clubId, clubSport, initial, editing, busy, error, onSave }: {
  clubId: string; clubSport: ClubSport; initial: OutingInput; editing?: boolean; busy?: boolean; error?: OutingErrorKey | null; onSave: (i: OutingInput) => void;
}) {
  const { t } = useAppLang();
  const to = t.outing;
  const [v, setV] = useState<OutingInput>(initial);
  const set = (p: Partial<OutingInput>) => setV((x) => ({ ...x, ...p }));
  const need = outingNeed(v);
  const routeBad = need === "route", detailsLong = v.details.trim().length > OUTING_DETAILS_MAX;
  const back = editing ? undefined : `/app/clubs/${clubId}`;
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <BackHeader title={editing ? to.editTitle : to.newTitle} {...(back ? { to: back } : { onBack: () => window.history.back() })} />
        <div className={cn("space-y-4 px-page pb-6 pt-1", staggerCls)}>
          <Field id="outing-title" label={to.what}><TextInput id="outing-title" value={v.title} maxLength={OUTING_TITLE_MAX} placeholder={to.whatPh} onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field id="outing-when" label={to.when} error={need === "past" || need === "far" ? to.need[need] : null}>
            <TextInput id="outing-when" type="datetime-local" value={v.when} invalid={need === "past" || need === "far"} onChange={(e) => set({ when: e.target.value })} />
          </Field>
          <Field id="outing-where" label={to.where}><TextInput id="outing-where" value={v.meetingPoint} maxLength={OUTING_PLACE_MAX} placeholder={to.wherePh} onChange={(e) => set({ meetingPoint: e.target.value })} /></Field>
          <Field id="outing-details" label={to.details} error={detailsLong ? to.need.details : null}>
            <TextInput id="outing-details" value={v.details} invalid={detailsLong} placeholder={to.detailsPh} onChange={(e) => set({ details: e.target.value })} />
          </Field>
          {clubSport === "both" && <div className="pt-1"><Segmented label={to.sport} value={v.sport} onChange={(s) => set({ sport: s })} options={(["run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} /></div>}
          <Field id="outing-route" label={to.route} error={routeBad ? to.need.route : null}>
            <TextInput id="outing-route" value={v.route} inputMode="url" invalid={routeBad} placeholder={to.routePh} onChange={(e) => set({ route: e.target.value })} />
          </Field>
          <p className="px-3 pt-1 text-body-sm text-muted-foreground">{to.note}</p>
          {error && <Notice tone="error">{to.err[error]}</Notice>}
        </div>
      </main>
      <BottomBar><PrimaryButton type="button" disabled={!!need} loading={!!busy} onClick={() => onSave(v)}>{need ? to.need[need] : editing ? to.save : to.publish}</PrimaryButton></BottomBar>
    </>
  );
}

/**
 * The page of an outing (Figma G15): when and where, how many are in, who (as the reader may see them), «I'm in» or
 * «I'm out». Captain and vice edit or cancel it from «…». Members only: the database gives nothing to the others.
 */
export function OutingScreen({ outing, meId, athleteLinks = true, onGoing, onCancel }: {
  outing: OutingDetail; meId: string; athleteLinks?: boolean; onGoing: (going: boolean) => Promise<unknown>; onCancel: () => Promise<unknown>;
}) {
  const { t, lang } = useAppLang();
  const to = t.outing;
  const hex = clubHex(outing.clubColor);
  const [sheet, setSheet] = useState<null | "options" | "cancel">(null);
  const [busy, setBusy] = useState<null | "going" | "cancel">(null);
  const [error, setError] = useState<OutingErrorKey | null>(null);
  const run = (k: "going" | "cancel", f: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(k); setError(null);
    f().then(() => setSheet(null), (e) => setError(outingError(e))).finally(() => setBusy(null));
  };
  const tour = komootTour(outing.routeUrl);
  const hidden = Math.max(0, outing.going - outing.participants.length);
  const off = outing.status === "cancelled";
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <div className="flex items-center pr-4">
          <div className="min-w-0 flex-1"><BackHeader title={outing.title} to={`/app/clubs/${outing.clubId}`} /></div>
          {outing.canManage && <button type="button" onClick={() => { setError(null); setSheet("options"); }} aria-label={to.options} className="mt-[env(safe-area-inset-top)] flex size-tap shrink-0 items-center justify-center rounded-full border-[1.5px] hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><MoreHorizontal className="size-5" aria-hidden /></button>}
        </div>
        <div className={cn("space-y-4 px-page pb-8", staggerCls)}>
          <div className="px-2">
            <p className="text-body text-muted-foreground">{[outingWhen(outing.startsAt, lang), outing.meetingPoint].join(" · ")}</p>
            {outing.details && <p className="mt-0.5 text-body">{outing.details}</p>}
            <p className="mt-0.5 text-body-sm text-muted-foreground">{[outing.clubName, outing.clubSport === "both" ? t.ev[outing.sport] : null, outing.createdBy ? fmt(to.by, { name: outing.createdBy }) : null].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 px-2">
            <span className="rounded-full bg-foreground px-3 py-1.5 text-body-sm font-semibold text-background tabular-nums">{fmt(to.going, { n: outing.going })}</span>
            {off && <span className="rounded-full bg-muted px-3 py-1.5 text-body-sm font-medium">{to.cancelledTag}</span>}
          </div>
          {tour && outing.routeUrl && <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer" className="flex min-h-button items-center justify-between rounded-card border-[1.5px] px-5 text-body font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{to.openRoute}<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></a>}
          {off ? <Notice>{to.cancelled}</Notice> : !outing.open && <Notice>{to.over}</Notice>}
          {error && !sheet && <Notice tone="error">{to.err[error]}</Notice>}
          <h2 className={cn(clubLabel, "px-2 pt-1 text-muted-foreground")}>{to.whoIs}</h2>
          {outing.participants.length === 0 ? <p className="px-2 text-body text-muted-foreground">{hidden > 0 ? (hidden === 1 ? to.hidden1 : fmt(to.hiddenN, { n: hidden })) : to.nobody}</p> : (
            <ul className="divide-y rounded-card border-[1.5px] px-4">
              {outing.participants.map((p) => (
                <li key={p.userId}>
                  <AthleteLink id={p.userId} on={athleteLinks && p.userId !== meId} className="flex min-h-row items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 text-body-sm font-semibold" style={p.league ? { borderColor: `var(--league-${p.league})` } : undefined}>{initials(p.username)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.userId === meId ? `${p.username} (${to.you})` : p.username}</span>
                      {/* League and rating in the league's colour (Figma G15). */}
                      {p.league ? <span className="block text-body-sm" style={{ color: LEAGUE_TEXT[p.league] }}>{[t.leagues[p.league], p.rating].filter((x) => x != null).join(" · ")}</span>
                        : <span className="block text-body-sm text-muted-foreground">{t.club.noRating}</span>}
                    </span>
                    {p.role !== "member" && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-label font-medium">{t.club.roles[p.role]}</span>}
                  </AthleteLink>
                </li>
              ))}
            </ul>
          )}
          {outing.participants.length > 0 && hidden > 0 && <p className="px-2 text-body-sm text-muted-foreground">{hidden === 1 ? to.hidden1 : fmt(to.hiddenN, { n: hidden })}</p>}
          <p className="px-2 text-body-sm text-muted-foreground">{to.note}</p>
        </div>
      </main>
      {outing.open && (
        <BottomBar>
          <PrimaryButton type="button" variant={outing.meGoing ? "outline" : "primary"} loading={busy === "going"} onClick={() => run("going", () => onGoing(!outing.meGoing))}
            style={outing.meGoing ? undefined : { background: hex }}>{outing.meGoing ? to.btnOut : to.btnIn}</PrimaryButton>
        </BottomBar>
      )}

      <Sheet open={sheet === "options"} onOpenChange={(o) => !o && setSheet(null)} title={to.options}>
        <div className="px-sheet pb-4">
          <div className="divide-y">
            <Link to="/app/clubs/$clubId/outings/$outingId/edit" params={{ clubId: outing.clubId, outingId: outing.id }} className="flex min-h-row w-full items-center text-card-title focus-visible:outline-2 focus-visible:outline-ring">{to.edit}</Link>
            <button type="button" className="flex min-h-row w-full items-center text-left text-card-title text-destructive focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setSheet("cancel")}>{to.cancel}</button>
          </div>
          <PrimaryButton variant="outline" className="mt-3" onClick={() => setSheet(null)}>{t.club.cancel}</PrimaryButton>
        </div>
      </Sheet>
      <Sheet open={sheet === "cancel"} onOpenChange={(o) => !o && setSheet(null)} title={to.cancelTitle}>
        <div className="space-y-3 px-sheet pb-4">
          <p className="pb-2 text-muted-foreground">{to.cancelBody}</p>
          {error && <Notice tone="error">{to.err[error]}</Notice>}
          <PrimaryButton className="bg-destructive text-white" loading={busy === "cancel"} onClick={() => run("cancel", onCancel)}>{to.cancelYes}</PrimaryButton>
          <PrimaryButton variant="outline" onClick={() => setSheet(null)}>{to.keep}</PrimaryButton>
        </div>
      </Sheet>
    </>
  );
}
