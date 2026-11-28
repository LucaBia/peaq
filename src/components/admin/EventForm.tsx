import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, type AdminEvent, type EventInput, type WaveInput } from "@/lib/admin/extra";
import { eventImageUrl, PILOT_STARTS } from "@/lib/app/events";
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
  capacity: string; minParticipants: string; inviteOnly: boolean; price: string; signupMode: "none" | "choose_league";
  waves: { leagues: League[]; time: string }[]; briefing: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const localTime = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));
const int = (s: string) => { const n = num(s); return n === null ? null : Math.round(n); };
/** Empty, or a number greater than zero. */
const positive = (s: string) => { const n = num(s); return n === null || (Number.isFinite(n) && n > 0); };

const emptyDraft = (): Draft => ({
  title: "", description: "", discipline: "run", imagePath: null, date: "", dateTbd: false, cityId: null, location: "", meetingPoint: "",
  format: "classic", distanceKm: "", lapM: "", laps: "", capacity: "", minParticipants: "", inviteOnly: false, price: "0", signupMode: "none", waves: [], briefing: "",
});
const fromEvent = (e: AdminEvent): Draft => ({
  title: e.title, description: e.description ?? "", discipline: e.discipline as Disc, imagePath: e.image_path, date: localDate(e.starts_at), dateTbd: e.date_tbd,
  cityId: e.city_id, location: e.location ?? "", meetingPoint: e.meeting_point ?? "", format: e.format === "elimination" ? "elimination" : "classic",
  distanceKm: e.distance_m ? String(e.distance_m / 1000) : "", lapM: str(e.lap_m), laps: str(e.laps), capacity: str(e.capacity), minParticipants: str(e.min_participants),
  inviteOnly: e.invite_only, price: String(e.price_cents / 100), signupMode: e.signup_mode === "choose_league" ? "choose_league" : "none",
  waves: e.event_waves.map((w) => ({ leagues: w.leagues, time: w.starts_at ? localTime(w.starts_at) : "" })), briefing: e.briefing ?? "",
});
const toInput = (d: Draft): EventInput => {
  const km = num(d.distanceKm);
  return {
    title: d.title.trim(), description: d.description.trim() || null, discipline: d.discipline, image_path: d.imagePath,
    starts_at: new Date(d.date).toISOString(), date_tbd: d.dateTbd, city_id: d.cityId, location: d.location.trim() || null, meeting_point: d.meetingPoint.trim() || null,
    format: d.format, distance_m: km ? Math.round(km * 1000) : null, lap_m: int(d.lapM), laps: int(d.laps), capacity: int(d.capacity), min_participants: int(d.minParticipants),
    invite_only: d.inviteOnly, price_cents: Math.round((num(d.price) ?? 0) * 100), signup_mode: d.signupMode, briefing: d.briefing.trim() || null,
  };
};
/** Each start gets the race's day with its own time. */
const toWaves = (d: Draft): WaveInput[] =>
  d.waves.map((w) => ({ leagues: w.leagues, starts_at: w.time && d.date ? new Date(`${d.date.slice(0, 10)}T${w.time}`).toISOString() : null }));

/** The race form of the admin panel: every column of `events` the app shows, plus the starts by league. */
export function EventForm({ event, onSaved, saved = false }: { event: AdminEvent | null; onSaved: (id: string) => void; /** Shows "saved" until the next edit: the parent remounts the form after a save. */ saved?: boolean }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const [initial] = useState(() => (event ? fromEvent(event) : emptyDraft()));
  const [d, setD] = useState(initial);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);

  const priceNum = num(d.price);
  const missing =
    d.title.trim().length < 3 ? te.errTitle
    : !d.date || Number.isNaN(new Date(d.date).getTime()) ? (d.dateTbd ? te.errDateTbd : te.errDate)
    : ![d.capacity, d.minParticipants, d.distanceKm, d.lapM, d.laps].every(positive) || priceNum === null || !Number.isFinite(priceNum) || priceNum < 0 ? te.errNumber
    : d.waves.some((w) => w.leagues.length === 0) ? te.errWaveEmpty
    : d.signupMode === "choose_league" && priceNum > 0 ? te.errPrice
    : d.signupMode === "choose_league" && d.waves.length === 0 ? te.errWaves
    : null;

  const save = useMutation({
    mutationFn: async () => {
      const id = await adminExtra.saveEvent(event?.id ?? null, toInput(d));
      if (JSON.stringify(d.waves) !== JSON.stringify(initial.waves) || d.date !== initial.date) await adminExtra.setWaves(id, toWaves(d));
      return id;
    },
    onSuccess: onSaved,
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!missing && dirty && !save.isPending) save.mutate(); }} noValidate>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Section title={te.secInfo}>
            <FormField id="ev-title" label={te.fTitle}>
              <Input id="ev-title" value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} />
            </FormField>
            <FormField id="ev-disc" label={te.fDiscipline}>
              <Choice label={te.fDiscipline} value={d.discipline} onChange={(discipline) => set({ discipline })} options={(["run", "bike", "both"] as const).map((x) => ({ value: x, label: t.disc[x] }))} />
            </FormField>
            <FormField id="ev-desc" label={te.fDesc} note={te.optional} hint={te.fDescHint}>
              <Textarea id="ev-desc" value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} rows={5} />
            </FormField>
            <Photo path={d.imagePath} onChange={(imagePath) => set({ imagePath })} />
          </Section>

          <Section title={te.secWhen}>
            <FormField id="ev-date" label={te.fDate}>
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
          </Section>

          <Section title={te.secBriefing}>
            <FormField id="ev-brief" label={te.fBriefing} note={te.optional} hint={te.fBriefingHint}>
              <Textarea id="ev-brief" value={d.briefing} onChange={(e) => set({ briefing: e.target.value })} maxLength={4000} rows={5} />
            </FormField>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title={te.secFormat}>
            <FormField id="ev-format" label={te.fFormat}>
              <Choice label={te.fFormat} value={d.format} onChange={(format) => set({ format })} options={[{ value: "classic", label: te.formatClassic }, { value: "elimination", label: te.formatElimination }]} />
            </FormField>
            <div className="grid grid-cols-3 gap-3">
              <FormField id="ev-km" label={te.fDistance}><Input id="ev-km" inputMode="decimal" value={d.distanceKm} onChange={(e) => set({ distanceKm: e.target.value })} /></FormField>
              <FormField id="ev-lap" label={te.fLap}><Input id="ev-lap" inputMode="numeric" value={d.lapM} onChange={(e) => set({ lapM: e.target.value })} /></FormField>
              <FormField id="ev-laps" label={te.fLaps}><Input id="ev-laps" inputMode="numeric" value={d.laps} onChange={(e) => set({ laps: e.target.value })} /></FormField>
            </div>
          </Section>

          <Section title={te.secSignup}>
            <div className="grid grid-cols-3 gap-3">
              <FormField id="ev-cap" label={te.fCapacity}><Input id="ev-cap" inputMode="numeric" value={d.capacity} onChange={(e) => set({ capacity: e.target.value })} /></FormField>
              <FormField id="ev-min" label={te.fMin}><Input id="ev-min" inputMode="numeric" value={d.minParticipants} onChange={(e) => set({ minParticipants: e.target.value })} /></FormField>
              <FormField id="ev-price" label={te.fPrice}><Input id="ev-price" inputMode="decimal" value={d.price} onChange={(e) => set({ price: e.target.value })} /></FormField>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">{te.fPriceHint}</p>
            <Toggle id="ev-invite" checked={d.inviteOnly} onChange={(inviteOnly) => set({ inviteOnly })} label={te.fInvite} sub={te.fInviteHint} />
            <FormField id="ev-signup" label={te.fSignup}>
              <ChoiceCards label={te.fSignup} value={d.signupMode} onChange={(signupMode) => set({ signupMode })}
                options={[{ value: "none", label: te.signupNone, sub: te.signupNoneHint }, { value: "choose_league", label: te.signupChoose, sub: te.signupChooseHint }]} />
            </FormField>
          </Section>

          <Section title={te.secWaves} sub={te.wavesHint}>
            <Waves waves={d.waves} onChange={(waves) => set({ waves })} />
          </Section>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center justify-end gap-3 border-t bg-[#f7f7f7]/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="min-w-0 flex-1" aria-live="polite">
          {save.isError ? <Notice tone="error">{te.saveError}</Notice> : saved && !dirty ? <p className="text-sm text-success">{te.saved}</p> : null}
        </div>
        <button type="submit" disabled={!!missing || !dirty || save.isPending} className={btnPrimary}>
          {save.isPending ? te.saving : missing ?? (dirty ? (event ? te.save : te.create) : te.noChanges)}
        </button>
      </div>
    </form>
  );
}

/** The race photo: uploaded right away to the public folder; the path is saved with the form. */
function Photo({ path, onChange }: { path: string | null; onChange: (p: string | null) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const upload = useMutation({ mutationFn: (f: File) => adminExtra.uploadImage(f), onSuccess: onChange, onError: () => setErr(te.photoError) });
  function pick(f: File | undefined) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErr(te.photoType);
    if (f.size > 5 * 1024 * 1024) return setErr(te.photoTooBig);
    setErr(null);
    upload.mutate(f);
  }
  return (
    <div>
      <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">{te.fPhoto}<span className="text-xs font-normal text-muted-foreground">{te.optional}</span></p>
      {path && <img src={eventImageUrl(path)} alt="" className="mb-3 aspect-[16/9] w-full rounded-xl border object-cover" />}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={upload.isPending} onClick={() => input.current?.click()} className={btnOutline}>
          <ImagePlus className="size-4" aria-hidden />{upload.isPending ? te.photoUploading : path ? te.photoChange : te.photoAdd}
        </button>
        {path && <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-muted">{te.photoRemove}</button>}
      </div>
      {err ? <p className="mt-1.5 text-xs text-destructive" role="alert">{err}</p> : <p className="mt-1.5 text-xs text-muted-foreground">{te.photoHint}</p>}
    </div>
  );
}

/** City of the race: a search over the `cities` table; once picked it shows as a removable line. */
function City({ id, onChange }: { id: string | null; onChange: (id: string | null) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const [q, setQ] = useState("");
  const label = useQuery({ queryKey: ["admin", "city", id], queryFn: () => adminService.cityLabel(id), enabled: !!id });
  const found = useQuery({ queryKey: ["admin", "cities", q.trim().toLowerCase()], queryFn: () => adminService.searchCities(q), enabled: !id && q.trim().length >= 2 });
  return (
    <FormField id="ev-city" label={te.fCity} note={te.optional}>
      {id ? (
        <div className={cn(fieldCls, "flex items-center justify-between gap-2 pr-1")}>
          <span className="truncate">{label.data ?? "…"}</span>
          <button type="button" onClick={() => { onChange(null); setQ(""); }} aria-label={te.cityClear} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><X className="size-4" aria-hidden /></button>
        </div>
      ) : (
        <div className="relative">
          <Input id="ev-city" value={q} onChange={(e) => setQ(e.target.value)} placeholder={te.cityPlaceholder} autoComplete="off" role="combobox" aria-expanded={(found.data ?? []).length > 0} aria-controls="ev-city-list" />
          {(found.data ?? []).length > 0 && (
            <ul id="ev-city-list" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border bg-background py-1 shadow-lg">
              {(found.data ?? []).map((c) => (
                <li key={c.id} role="option" aria-selected={false}>
                  <button type="button" onClick={() => onChange(c.id)} className="flex min-h-11 w-full items-center px-3.5 text-left text-sm hover:bg-muted">{c.name}{c.region ? <span className="ml-1.5 text-muted-foreground">{c.region}</span> : null}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </FormField>
  );
}

/** The starts by league, in starting order. A league can be in one start only. */
function Waves({ waves, onChange }: { waves: Draft["waves"]; onChange: (w: Draft["waves"]) => void }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  const patch = (i: number, w: Partial<Draft["waves"][number]>) => onChange(waves.map((x, j) => (j === i ? { ...x, ...w } : x)));
  const taken = (i: number, l: League) => waves.some((w, j) => j !== i && w.leagues.includes(l));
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
              const on = w.leagues.includes(l), off = taken(i, l);
              return (
                <button key={l} type="button" aria-pressed={on} disabled={off} onClick={() => toggle(i, l)}
                  className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:opacity-35", !on && "bg-background hover:border-foreground")}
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
        {waves.length === 0 && <button type="button" onClick={() => onChange(PILOT_STARTS.map((l) => ({ leagues: [l], time: "" })))} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-primary hover:bg-[#ebf0ff]">{te.wavePreset}</button>}
      </div>
    </div>
  );
}
