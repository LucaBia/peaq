import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, errorCode, type AdminEvent, type EventInput, type Terrain, type WaveInput } from "@/lib/admin/extra";
import { isPaymentLink } from "@/lib/admin/payments";
import { romeToUtc, toRomeInput, toRomeTime } from "@/lib/admin/time";
import { eventImageUrl, PILOT_STARTS } from "@/lib/app/events";
import { komootEmbedUrl, komootTour, komootTourUrl, normalizeKomootLink } from "@/lib/app/komoot";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { leagueColorVar, leagueInk, LEAGUES, type League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { btnOutline, btnPrimary } from "./extra";
import { Choice, ChoiceCards, fieldCls, FormField, Input, Section, Textarea, Toggle } from "./form";

type Disc = "run" | "bike" | "both";
type Draft = {
  title: string; description: string; discipline: Disc; imagePath: string | null;
  date: string; dateTbd: boolean; cityId: string | null; location: string; meetingPoint: string;
  format: "classic" | "elimination"; distanceKm: string; lapM: string; laps: string;
  capacity: string; minParticipants: string; inviteOnly: boolean; price: string; signupMode: "none" | "choose_league" | "register";
  waves: { leagues: League[]; time: string }[]; briefing: string; route: string;
  /** Full signup only (docs/sql/19): the external payment page, and when registrations open and close (empty = the usual dates). */
  payLink: string; regOpens: string; regCloses: string;
  /** «Programma della giornata» and «Regole di questa gara» (docs/sql/30), free text. */
  schedule: string; raceRules: string;
  /** Elevation gain in metres and kind of course (docs/sql/40), both optional; terrain "" = not said. */
  elevation: string; terrain: Terrain | "";
};

// Day and times are written and shown as in Italy, whatever the time zone of the admin's computer (lib/admin/time).
const str = (n: number | null | undefined) => (n == null ? "" : String(n));

// Number fields are checked as text, so nothing is rounded or reread behind the admin's back ("1.000" is not 1, "1e3"
// is not 1000). Whole numbers; kilometres down to the metre; euros down to the cent.
const WHOLE = /^\d+$/, KM = /^\d+([.,]\d{1,3})?$/, EUR = /^\d+([.,]\d{1,2})?$/;
// Far above any real race and far below what the integer columns hold, also once km become metres and euros cents.
const MAX_ELEVATION = 9000, MAX_WHOLE = 1_000_000, MAX_KM = 1_000, MAX_EUR = 10_000;
/** What a number field holds: nothing, a usable number, or text the form refuses. */
type Num = { n: number | null; err: null | "format" | "big" };
const parse = (s: string, shape: RegExp, max: number, zeroOk = false): Num => {
  const v = s.trim();
  if (!v) return { n: null, err: null };
  if (!shape.test(v)) return { n: null, err: "format" };
  const n = Number(v.replace(",", "."));
  if (n > max) return { n: null, err: "big" };
  return n > 0 || zeroOk ? { n, err: null } : { n: null, err: "format" };
};
const numbers = (d: Draft) => ({
  km: parse(d.distanceKm, KM, MAX_KM), lap: parse(d.lapM, WHOLE, MAX_WHOLE), laps: parse(d.laps, WHOLE, MAX_WHOLE),
  elevation: parse(d.elevation, WHOLE, MAX_ELEVATION, true), capacity: parse(d.capacity, WHOLE, MAX_WHOLE), min: parse(d.minParticipants, WHOLE, MAX_WHOLE), price: parse(d.price, EUR, MAX_EUR, true),
});

const emptyDraft = (): Draft => ({
  title: "", description: "", discipline: "run", imagePath: null, date: "", dateTbd: false, cityId: null, location: "", meetingPoint: "",
  format: "classic", distanceKm: "", lapM: "", laps: "", capacity: "", minParticipants: "", inviteOnly: false, price: "0", signupMode: "none", waves: [], briefing: "", route: "", payLink: "", regOpens: "", regCloses: "",
  schedule: "", raceRules: "", elevation: "", terrain: "",
});
const fromEvent = (e: AdminEvent): Draft => ({
  title: e.title, description: e.description ?? "", discipline: e.discipline as Disc, imagePath: e.image_path, date: toRomeInput(e.starts_at), dateTbd: e.date_tbd,
  cityId: e.city_id, location: e.location ?? "", meetingPoint: e.meeting_point ?? "", format: e.format === "elimination" ? "elimination" : "classic",
  distanceKm: e.distance_m ? String(e.distance_m / 1000) : "", lapM: str(e.lap_m), laps: str(e.laps), capacity: str(e.capacity), minParticipants: str(e.min_participants),
  inviteOnly: e.invite_only, price: String(e.price_cents / 100), signupMode: e.signup_mode === "choose_league" || e.signup_mode === "register" ? e.signup_mode : "none",
  waves: e.event_waves.map((w) => ({ leagues: w.leagues, time: w.starts_at ? toRomeTime(w.starts_at) : "" })), briefing: e.briefing ?? "", route: e.route_url ?? "",
  payLink: e.payment_url ?? "", regOpens: e.registration_opens_at ? toRomeInput(e.registration_opens_at) : "", regCloses: e.registration_closes_at ? toRomeInput(e.registration_closes_at) : "",
  schedule: (e as AdminEvent & { day_schedule?: string | null }).day_schedule ?? "", raceRules: (e as AdminEvent & { race_rules?: string | null }).race_rules ?? "",
  elevation: str(e.elevation_m), terrain: e.terrain ?? "",
});
/** The two text columns of docs/sql/30, sent only when the admin changed them: before the script they don't exist yet. */
type FormInput = EventInput & Partial<{ day_schedule: string | null; race_rules: string | null }>;
/** Only called on a draft the form has accepted, so every number is either empty or valid. */
const toInput = (d: Draft, base: Draft): FormInput => {
  const n = numbers(d);
  return {
    ...(d.schedule !== base.schedule && { day_schedule: d.schedule.trim() || null }),
    ...(d.raceRules !== base.raceRules && { race_rules: d.raceRules.trim() || null }),
    // Like the two above: sent only when changed, because before docs/sql/40 the columns don't exist.
    ...(d.elevation !== base.elevation && { elevation_m: n.elevation.n }),
    ...(d.terrain !== base.terrain && { terrain: d.terrain || null }),
    title: d.title.trim(), description: d.description.trim() || null, discipline: d.discipline, image_path: d.imagePath,
    starts_at: romeToUtc(d.date)!, date_tbd: d.dateTbd, city_id: d.cityId, location: d.location.trim() || null, meeting_point: d.meetingPoint.trim() || null,
    format: d.format, distance_m: n.km.n === null ? null : Math.round(n.km.n * 1000), lap_m: n.lap.n, laps: n.laps.n, capacity: n.capacity.n, min_participants: n.min.n,
    invite_only: d.inviteOnly, price_cents: Math.round((n.price.n ?? 0) * 100), signup_mode: d.signupMode, briefing: d.briefing.trim() || null,
    route_url: normalizeKomootLink(d.route) || null,
    // Only for a race with full signup: the other races keep what the database has (nothing is wiped by a change of mode).
    ...(d.signupMode === "register" && {
      payment_url: d.payLink.trim() || null,
      registration_opens_at: d.regOpens ? romeToUtc(d.regOpens) : null, registration_closes_at: d.regCloses ? romeToUtc(d.regCloses) : null,
    }),
  };
};
/** Each start gets the race's day with its own time. */
const toWaves = (d: Draft): WaveInput[] =>
  d.waves.map((w) => ({ leagues: w.leagues, starts_at: w.time && d.date ? romeToUtc(`${d.date.slice(0, 10)}T${w.time}`) : null }));
/**
 * The starts are sent only when they really changed: another list, or the same list on another day (a start with a
 * time carries the race's day). Sending them for nothing would rewrite them and log a change that didn't happen.
 */
const startsChanged = (d: Draft, base: Draft) =>
  JSON.stringify(d.waves) !== JSON.stringify(base.waves) || (d.date.slice(0, 10) !== base.date.slice(0, 10) && d.waves.some((w) => w.time));

/** The race form of the admin panel: every column of `events` the app shows, plus the starts by league. */
export function EventForm({ event, onSaved, saved = false, onDirtyChange }: {
  event: AdminEvent | null;
  /** Called after a save went through. The form keeps saying "saving" until the promise settles (the parent reads the race again, or opens the new one). */
  onSaved: (id: string) => void | Promise<unknown>;
  /** Shows "saved" until the next edit. */
  saved?: boolean;
  /** Tells the parent whether there is something here that leaving the page would lose. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const qc = useQueryClient();
  // What is in the database: the race as it was read, then whatever this form saved last.
  const [initial, setInitial] = useState(() => (event ? fromEvent(event) : emptyDraft()));
  const [d, setD] = useState(initial);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const [uploading, setUploading] = useState(false);
  // The id of a race this form has just created. If a later step of the same save fails, the retry updates that row
  // instead of inserting a second one.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const unsaved = dirty || uploading;
  useEffect(() => { onDirtyChange?.(unsaved); return () => onDirtyChange?.(false); }, [unsaved, onDirtyChange]);

  const n = numbers(d);
  const minOverCap = n.capacity.n !== null && n.min.n !== null && n.min.n > n.capacity.n;
  const numberError = () => {
    if (n.km.err) return n.km.err === "big" ? fmt(te.errTooBig, { f: te.fDistance }) : te.errDistance;
    for (const [x, f] of [[n.elevation, te.fElevation], [n.lap, te.fLap], [n.laps, te.fLaps], [n.capacity, te.fCapacity], [n.min, te.fMin]] as const) if (x.err) return fmt(x.err === "big" ? te.errTooBig : te.errNumber, { f });
    if (n.price.err === "big") return fmt(te.errTooBig, { f: te.fPrice });
    if (n.price.err || n.price.n === null) return te.errPriceValue;
    return minOverCap ? te.errMinCap : null;
  };
  // Full signup: a price needs the page where to pay it; the two dates, when written, must be real and in order.
  const register = d.signupMode === "register", payLink = d.payLink.trim();
  const opens = d.regOpens ? romeToUtc(d.regOpens) : null, closes = d.regCloses ? romeToUtc(d.regCloses) : null;
  const registerError = () =>
    !register ? null
    : payLink && !isPaymentLink(payLink) ? te.errPayLinkFormat
    : !payLink && (n.price.n ?? 0) > 0 ? te.errPayLink
    : d.regOpens && !opens ? te.errRegOpens
    : d.regCloses && !closes ? te.errRegCloses
    : opens && closes && opens >= closes ? te.errRegDates
    : null;
  const missing =
    uploading ? te.photoWait
    : d.title.trim().length < 3 ? te.errTitle
    : !d.date || romeToUtc(d.date) === null ? (d.dateTbd ? te.errDateTbd : te.errDate)
    : d.route.trim() && !komootTour(d.route) ? te.errRoute
    : numberError() ?? (
      d.waves.some((w) => w.leagues.length === 0) ? te.errWaveEmpty
      : d.signupMode === "choose_league" && (n.price.n ?? 0) > 0 ? te.errPrice
      : d.signupMode === "choose_league" && d.waves.length === 0 ? te.errWaves
      : registerError());

  const save = useMutation({
    mutationFn: async ({ snap, id }: { snap: Draft; id: string | null }) => {
      const input = toInput(snap, initial) as EventInput, waves = startsChanged(snap, initial) ? toWaves(snap) : null;
      if (id) {
        // Starts first: the database refuses them when a league with athletes disappears or results are in, and then
        // nothing at all has been saved.
        if (waves) await adminExtra.setWaves(id, waves);
        await adminExtra.saveEvent(id, input);
        return { id, snap };
      }
      const newId = await adminExtra.saveEvent(null, input);
      setCreatedId(newId);
      if (waves) await adminExtra.setWaves(newId, waves);
      return { id: newId, snap };
    },
    // The saved draft becomes the new starting point, so the form is clean again even before the race is read back.
    onSuccess: async ({ id, snap }) => { setInitial(snap); await onSaved(id); },
    // One of the two steps may have gone through (the new row, or the starts): let the list and the page read it again.
    onError: () => { qc.invalidateQueries({ queryKey: ["admin", "events"] }); if (event) qc.invalidateQueries({ queryKey: ["admin", "event", event.id] }); },
    onSettled: () => { inFlight.current = false; },
  });
  // A finished creation stays busy until the new race's page opens: one more click would be a second save.
  const busy = save.isPending || (!event && save.isSuccess);
  function submit() {
    if (missing || !dirty || busy || inFlight.current) return;
    inFlight.current = true;
    save.mutate({ snap: d, id: event?.id ?? createdId });
  }
  const code = save.isError ? errorCode(save.error) : "";
  const failure = !save.isError ? null
    : /league_in_use/.test(code) ? te.errLeagueInUse
    : /has_results/.test(code) ? te.errHasResults
    : /not_found/.test(code) ? te.notFound
    : !event && createdId ? te.savePartial
    : t.admin.saveError;

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Section title={te.secInfo}>
            <FormField id="ev-title" label={te.fTitle}>
              <Input id="ev-title" value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} />
            </FormField>
            <FormField id="ev-disc" label={te.fDiscipline} group>
              <Choice labelledBy="ev-disc" value={d.discipline} onChange={(discipline) => set({ discipline })} options={(["run", "bike", "both"] as const).map((x) => ({ value: x, label: t.disc[x] }))} />
            </FormField>
            <FormField id="ev-desc" label={te.fDesc} note={te.optional} hint={te.fDescHint}>
              <Textarea id="ev-desc" value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} rows={5} />
            </FormField>
            <Photo path={d.imagePath} onChange={(imagePath) => set({ imagePath })} onBusy={setUploading} />
          </Section>

          <Section title={te.secWhen}>
            <FormField id="ev-date" label={te.fDate} note={te.fDateNote}>
              <Input id="ev-date" type="datetime-local" value={d.date} onChange={(e) => set({ date: e.target.value })} />
            </FormField>
            <Toggle id="ev-tbd" checked={d.dateTbd} onChange={(dateTbd) => set({ dateTbd })} label={te.fDateTbd} sub={te.fDateTbdHint} />
            <City id={d.cityId} onChange={(cityId) => set({ cityId })} />
            <FormField id="ev-loc" label={te.fLocation} note={te.optional}>
              <Input id="ev-loc" value={d.location} onChange={(e) => set({ location: e.target.value })} maxLength={160} />
            </FormField>
            <FormField id="ev-meet" label={te.fMeeting} note={te.optional}>
              <Input id="ev-meet" value={d.meetingPoint} onChange={(e) => set({ meetingPoint: e.target.value })} maxLength={200} />
            </FormField>
            <RouteField value={d.route} onChange={(route) => set({ route })} />
          </Section>

          <Section title={te.secBriefing}>
            <FormField id="ev-brief" label={te.fBriefing} note={te.optional} hint={te.fBriefingHint}>
              <Textarea id="ev-brief" value={d.briefing} onChange={(e) => set({ briefing: e.target.value })} maxLength={4000} rows={5} />
            </FormField>
            <FormField id="ev-schedule" label={t.gare30.form.schedule} note={te.optional} hint={t.gare30.form.scheduleHint}>
              <Textarea id="ev-schedule" value={d.schedule} onChange={(e) => set({ schedule: e.target.value })} maxLength={4000} rows={5} />
            </FormField>
            <FormField id="ev-race-rules" label={t.gare30.form.rules} note={te.optional} hint={t.gare30.form.rulesHint}>
              <Textarea id="ev-race-rules" value={d.raceRules} onChange={(e) => set({ raceRules: e.target.value })} maxLength={4000} rows={5} />
            </FormField>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title={te.secFormat}>
            <FormField id="ev-format" label={te.fFormat} group>
              <Choice labelledBy="ev-format" value={d.format} onChange={(format) => set({ format })} options={[{ value: "classic", label: te.formatClassic }, { value: "elimination", label: te.formatElimination }]} />
            </FormField>
            <div className="grid grid-cols-3 gap-3">
              <FormField id="ev-km" label={te.fDistance}><Input id="ev-km" inputMode="decimal" aria-invalid={!!n.km.err} value={d.distanceKm} onChange={(e) => set({ distanceKm: e.target.value })} /></FormField>
              <FormField id="ev-lap" label={te.fLap}><Input id="ev-lap" inputMode="numeric" aria-invalid={!!n.lap.err} value={d.lapM} onChange={(e) => set({ lapM: e.target.value })} /></FormField>
              <FormField id="ev-laps" label={te.fLaps}><Input id="ev-laps" inputMode="numeric" aria-invalid={!!n.laps.err} value={d.laps} onChange={(e) => set({ laps: e.target.value })} /></FormField>
            </div>
            {/* Before docs/sql/40 an existing race has no such columns: the fields stay out rather than fail at saving. */}
            {(!event || "elevation_m" in event) && <>
              <FormField id="ev-elev" label={te.fElevation} note={te.optional} hint={te.fElevationHint}>
                <Input id="ev-elev" inputMode="numeric" aria-invalid={!!n.elevation.err} value={d.elevation} onChange={(e) => set({ elevation: e.target.value })} />
              </FormField>
              <FormField id="ev-terrain" label={te.fTerrain} note={te.optional} group>
                <Choice labelledBy="ev-terrain" value={d.terrain} onChange={(terrain) => set({ terrain })} options={[{ value: "", label: te.terrain.none }, { value: "piatto", label: te.terrain.piatto }, { value: "ondulato", label: te.terrain.ondulato }, { value: "salita", label: te.terrain.salita }]} />
              </FormField>
            </>}
          </Section>

          <Section title={te.secSignup}>
            <div className="grid grid-cols-3 gap-3">
              <FormField id="ev-cap" label={te.fCapacity}><Input id="ev-cap" inputMode="numeric" aria-invalid={!!n.capacity.err} value={d.capacity} onChange={(e) => set({ capacity: e.target.value })} /></FormField>
              <FormField id="ev-min" label={te.fMin}><Input id="ev-min" inputMode="numeric" aria-invalid={!!n.min.err || minOverCap} value={d.minParticipants} onChange={(e) => set({ minParticipants: e.target.value })} /></FormField>
              <FormField id="ev-price" label={te.fPrice}><Input id="ev-price" inputMode="decimal" aria-invalid={!!n.price.err || n.price.n === null} value={d.price} onChange={(e) => set({ price: e.target.value })} /></FormField>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">{te.fPriceHint}</p>
            <Toggle id="ev-invite" checked={d.inviteOnly} onChange={(inviteOnly) => set({ inviteOnly })} label={te.fInvite} sub={te.fInviteHint} />
            <FormField id="ev-signup" label={te.fSignup} group>
              <ChoiceCards labelledBy="ev-signup" value={d.signupMode} onChange={(signupMode) => set({ signupMode })}
                options={[{ value: "none", label: te.signupNone, sub: te.signupNoneHint }, { value: "choose_league", label: te.signupChoose, sub: te.signupChooseHint }, { value: "register", label: te.signupRegister, sub: te.signupRegisterHint }]} />
            </FormField>
            {register && <>
              <FormField id="ev-pay" label={te.fPayLink} note={(n.price.n ?? 0) > 0 ? te.fPayLinkNote : te.optional} hint={payLink && !isPaymentLink(payLink) ? <span className="text-destructive">{te.errPayLinkFormat}</span> : te.fPayLinkHint}>
                <Input id="ev-pay" type="url" inputMode="url" placeholder="https://…" aria-invalid={(!!payLink && !isPaymentLink(payLink)) || (!payLink && (n.price.n ?? 0) > 0)} value={d.payLink} onChange={(e) => set({ payLink: e.target.value })} maxLength={500} />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="ev-reg-opens" label={te.fRegOpens} note={te.fDateNote}>
                  <Input id="ev-reg-opens" type="datetime-local" aria-invalid={(!!d.regOpens && !opens) || (!!opens && !!closes && opens >= closes)} value={d.regOpens} onChange={(e) => set({ regOpens: e.target.value })} />
                </FormField>
                <FormField id="ev-reg-closes" label={te.fRegCloses} note={te.fDateNote}>
                  <Input id="ev-reg-closes" type="datetime-local" aria-invalid={(!!d.regCloses && !closes) || (!!opens && !!closes && opens >= closes)} value={d.regCloses} onChange={(e) => set({ regCloses: e.target.value })} />
                </FormField>
              </div>
              <p className="-mt-2 text-xs text-muted-foreground">{te.regDatesHint}</p>
            </>}
          </Section>

          <Section title={te.secWaves} sub={te.wavesHint}>
            <Waves waves={d.waves} onChange={(waves) => set({ waves })} />
          </Section>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center justify-end gap-3 border-t bg-[#f7f7f7]/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="min-w-0 flex-1" aria-live="polite">
          {failure ? <Notice tone="error">{failure}</Notice> : saved && !dirty ? <p className="text-sm text-success">{te.saved}</p> : null}
        </div>
        <button type="submit" disabled={!!missing || !dirty || busy} className={btnPrimary}>
          {busy ? te.saving : missing ?? (dirty ? (event ? te.save : te.create) : te.noChanges)}
        </button>
      </div>
    </form>
  );
}

/** The race photo: uploaded right away to the public folder; the path is saved with the form. */
function Photo({ path, onChange, onBusy }: { path: string | null; onChange: (p: string | null) => void; /** True while a file is going up: saving the race in the middle would store it without the photo. */ onBusy: (busy: boolean) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const upload = useMutation({ mutationFn: (f: File) => adminExtra.uploadImage(f), onSuccess: onChange, onError: () => setErr(te.photoError) });
  useEffect(() => { onBusy(upload.isPending); return () => onBusy(false); }, [upload.isPending, onBusy]);
  function pick(f: File | undefined) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErr(te.photoType);
    if (f.size > 5 * 1024 * 1024) return setErr(te.photoTooBig);
    setErr(null);
    upload.mutate(f);
  }
  return (
    <FormField id="ev-photo" label={te.fPhoto} note={te.optional} group>
      {path && <img src={eventImageUrl(path)} alt="" className="mb-3 aspect-[16/9] w-full rounded-xl border object-cover" />}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div role="group" aria-labelledby="ev-photo" className="flex flex-wrap gap-2">
        <button type="button" disabled={upload.isPending} onClick={() => input.current?.click()} className={btnOutline}>
          <ImagePlus className="size-4" aria-hidden />{upload.isPending ? te.photoUploading : path ? te.photoChange : te.photoAdd}
        </button>
        {path && <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center rounded-full px-4 text-base font-medium text-muted-foreground hover:bg-muted">{te.photoRemove}</button>}
      </div>
      {err ? <p className="mt-1.5 text-xs text-destructive" role="alert">{err}</p> : <p className="mt-1.5 text-xs text-muted-foreground">{te.photoHint}</p>}
    </FormField>
  );
}

/**
 * City of the race: a search over the `cities` table. One input for both states: while searching it lists the cities
 * under it; once a city is picked it shows its name, read-only, with a button to remove it.
 */
function City({ id, onChange }: { id: string | null; onChange: (id: string | null) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const term = q.trim();
  const label = useQuery({ queryKey: ["admin", "city", id], queryFn: () => adminService.cityLabel(id), enabled: !!id });
  const found = useQuery({ queryKey: ["admin", "cities", term.toLowerCase()], queryFn: () => adminService.searchCities(term), enabled: !id && term.length >= 2 });
  const list = !id && term.length >= 2 ? found.data ?? [] : [];
  const pick = (cityId: string) => { onChange(cityId); setQ(""); setOpen(false); };
  // Text without a city picked is not saved: say so instead of letting it look like an answer.
  const hint = id || !term ? null : term.length < 2 ? te.cityShort : found.isError ? t.admin.loadError : found.isSuccess && list.length === 0 ? te.cityNone : te.cityPick;
  return (
    <FormField id="ev-city" label={te.fCity} note={te.optional} hint={hint && <span role="status">{hint}</span>}>
      {/* Focus leaving the field and its list closes the list. */}
      <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <input
          ref={input} id="ev-city" autoComplete="off" readOnly={!!id} value={id ? label.data ?? "…" : q} placeholder={te.cityPlaceholder}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            // Enter here would save the whole race: it picks the first city of the list instead.
            if (e.key === "Enter") { e.preventDefault(); const first = list[0]; if (first) pick(first.id); }
            else if (e.key === "Escape") setOpen(false);
          }}
          className={cn(fieldCls, id && "pr-12")}
        />
        {id && (
          <button type="button" onClick={() => { onChange(null); setQ(""); input.current?.focus(); }} aria-label={te.cityClear} className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-4" aria-hidden /></button>
        )}
        {open && list.length > 0 && (
          // A press on a city must not take the focus away from the field first (Safari gives buttons no focus), or the list would close before the click.
          <ul aria-label={te.fCity} onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border bg-background py-1 shadow-lg">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => pick(c.id)} className="flex min-h-11 w-full items-center px-3.5 text-left text-sm hover:bg-muted">{c.name}{c.region ? <span className="ml-1.5 text-muted-foreground">{c.region}</span> : null}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </FormField>
  );
}

/** The starts by league, in starting order. A league can be in one start only. */
function Waves({ waves, onChange }: { waves: Draft["waves"]; onChange: (w: Draft["waves"]) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const patch = (i: number, w: Partial<Draft["waves"][number]>) => onChange(waves.map((x, j) => (j === i ? { ...x, ...w } : x)));
  /** The other start that already has this league, or -1. */
  const owner = (i: number, l: League) => waves.findIndex((w, j) => j !== i && w.leagues.includes(l));
  const toggle = (i: number, l: League) => {
    const has = waves[i]!.leagues.includes(l);
    // Keeps the leagues of a start in the order of the mountain, whatever the order of the clicks.
    patch(i, { leagues: LEAGUES.filter((x) => (x === l ? !has : waves[i]!.leagues.includes(x))) });
  };
  return (
    <div className="space-y-3">
      {waves.map((w, i) => (
        <div key={i} className="rounded-xl border p-3">
          <div className="flex items-center gap-3">
            <span className="flex-1 text-sm font-semibold">{fmt(te.wave, { n: i + 1 })}</span>
            <input type="time" value={w.time} onChange={(e) => patch(i, { time: e.target.value })} aria-label={fmt(te.waveTime, { n: i + 1 })} className={cn(fieldCls, "w-32")} />
            <button type="button" onClick={() => onChange(waves.filter((_, j) => j !== i))} aria-label={fmt(te.waveRemove, { n: i + 1 })} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="size-4" aria-hidden /></button>
          </div>
          <div role="group" aria-label={fmt(te.waveLeagues, { n: i + 1 })} className="mt-3 flex flex-wrap gap-2">
            {LEAGUES.map((l) => {
              const on = w.leagues.includes(l), other = owner(i, l);
              // A league that is off because another start has it says so, to the mouse and to a screen reader.
              const why = other >= 0 ? fmt(te.waveLeagueTaken, { l: t.leagues[l], n: other + 1 }) : undefined;
              return (
                <button key={l} type="button" aria-pressed={on} disabled={other >= 0} title={why} aria-label={why} onClick={() => toggle(i, l)}
                  className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted-foreground", !on && "bg-background enabled:hover:border-foreground")}
                  style={on ? { background: leagueColorVar(l), color: leagueInk(l), borderColor: "transparent" } : undefined}>
                  {t.leagues[l]}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChange([...waves, { leagues: [], time: "" }])} disabled={waves.length >= LEAGUES.length} className={btnOutline}><Plus className="size-4" aria-hidden />{te.waveAdd}</button>
        {waves.length === 0 && <button type="button" onClick={() => onChange(PILOT_STARTS.map((l) => ({ leagues: [l], time: "" })))} className="inline-flex min-h-11 items-center rounded-full px-4 text-base font-medium text-primary hover:bg-primary-soft">{te.wavePreset}</button>}
      </div>
    </div>
  );
}

/**
 * The route: the link of a Komoot tour, with Komoot's map under it as soon as the link is right, so the admin sees
 * what the athletes will see. The admin chose the tour, so here the map loads without asking.
 */
function RouteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const tour = komootTour(value), wrong = !!value.trim() && !tour;
  return (
    <FormField id="ev-route" label={te.fRoute} note={te.optional} hint={wrong ? <span className="text-destructive">{te.errRoute}</span> : te.fRouteHint}>
      {/* With the map under it the field is not alone in FormField: it points to its hint (or error) itself. */}
      <Input id="ev-route" type="url" inputMode="url" placeholder="https://www.komoot.com/tour/…" aria-invalid={wrong} aria-describedby="ev-route-hint" value={value} onChange={(e) => onChange(e.target.value)} maxLength={500} />
      {tour && (
        <div className="mt-3 overflow-hidden rounded-xl border">
          <iframe src={komootEmbedUrl(tour)} title={te.routePreview} className="block h-[30rem] w-full" loading="lazy" referrerPolicy="no-referrer" />
          <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center border-t text-sm font-medium hover:bg-muted">{t.ev.routeOpen}</a>
        </div>
      )}
    </FormField>
  );
}
