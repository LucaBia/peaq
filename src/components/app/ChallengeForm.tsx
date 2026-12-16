import { useState } from "react";
import { CircleAlert, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { challengeNeed, firstDay, MESSAGE_MAX, PLACE_MAX, TITLE_MAX, type ChallengeError, type ChallengeInput, type ChallengeKind, type ChallengeRules, type RejectReason } from "@/lib/app/challenges";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { ChallengeRulesSheet } from "./Challenges";
import { BottomBar, Checkbox, Field, focusCls, labelCls, Notice, PrimaryButton, RaceBar, BackButton, RaceHead, Segmented, TextInput } from "./ui";

/**
 * Crea una sfida / Cambia la sfida (Figma «Sfide · proposta» screens 2 and B): kind, name, day and time (at least
 * `days_ahead` days ahead, as on a clock in Italy), meeting point, distance, Komoot route and message (optional), spots,
 * who can join, and — only when creating — the challenge rules, never ticked in advance. The button says what is missing.
 */
export function ChallengeForm({ rules, initial, editing, canRated, city, rating, rejection, rematchNames, busy, error, onSave, back }: {
  rules: ChallengeRules; initial: ChallengeInput; editing?: "pending" | "rejected" | undefined; canRated: boolean;
  /** My city and running rating, for the sentence under «Anche chi ha un rating vicino al mio» (when known). */
  city?: string | null | undefined; rating?: number | null | undefined;
  /** The last refusal of PEAQ, shown on top when changing a refused challenge. */
  rejection?: { reason: RejectReason; note: string | null } | null | undefined;
  /** A rematch: who gets the invite as soon as it is created. */
  rematchNames?: string[] | undefined;
  busy?: boolean | undefined; error?: ChallengeError | null | undefined;
  onSave: (v: ChallengeInput, rulesAccepted: boolean) => void; back: () => void;
}) {
  const { t, lang } = useAppLang();
  const ts = t.sfide, tf = ts.form;
  const [v, setV] = useState<ChallengeInput>(initial);
  const [accepted, setAccepted] = useState(false);
  const [sheet, setSheet] = useState(false);
  const set = (p: Partial<ChallengeInput>) => setV((x) => ({ ...x, ...p }));
  const [lo, hi] = rules.places[v.kind];
  const need = challengeNeed(v, rules);
  const block = need ? fmt(tf.need[need], { n: need === "tooFar" ? rules.max_days_ahead : rules.days_ahead }) : !editing && !accepted ? tf.need.rules : null;
  const setKind = (k: ChallengeKind) => set({ kind: k, places: Math.min(rules.places[k][1], Math.max(rules.places[k][0], v.places)) });
  const range = rating != null ? { a: Math.max(0, rating - rules.rating_window), b: Math.min(1000, rating + rules.rating_window) } : null;
  const field = rejection ? ts.rejectField[rejection.reason] : null;
  const names = rematchNames && rematchNames.length > 0 ? new Intl.ListFormat(lang === "it" ? "it" : "en", { type: "conjunction" }).format(rematchNames) : null;
  const radio = (value: boolean, title: string, sub: string) => (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-card border-[1.5px] p-4", v.openCity === value ? "border-primary bg-primary-soft" : "border-border")}>
      <input type="radio" name="challenge-who" checked={v.openCity === value} onChange={() => set({ openCity: value })} className={cn("mt-1 size-5 shrink-0 accent-[var(--primary)]", focusCls)} />
      <span><span className="block text-card-title font-medium">{title}</span><span className="mt-0.5 block text-body-sm text-muted-foreground">{sub}</span></span>
    </label>
  );

  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <RaceBar left={<BackButton onBack={back} />} />
        <div className="space-y-5 px-page pb-6">
          <RaceHead kicker={tf.kicker} title={editing ? tf.editTitle : tf.newTitle} />
          {rejection && (
            <section className="space-y-1 rounded-card p-4" style={{ background: "#fdecea" }}>
              <p className="flex items-center gap-2 text-body font-medium" style={{ color: "#b42318" }}><CircleAlert className="size-5" aria-hidden />{tf.reason}</p>
              {rejection.note && <p className="text-body-sm" style={{ color: "#7a1a12" }}>«{rejection.note}»</p>}
              {field && <p className="text-body-sm font-medium" style={{ color: "#7a1a12" }}>{fmt(ts.page.rejectedField, { field })}</p>}
            </section>
          )}
          {names && <Notice tone="success">{fmt(tf.rematch, { names })}</Notice>}

          <section className="space-y-3">
            <Segmented label={tf.kind} value={v.kind} onChange={(k) => { if (k === "rated" && !canRated) return; setKind(k); }}
              options={[{ value: "friendly", label: ts.kind.friendly }, { value: "rated", label: ts.kind.rated }]} />
            <p className="px-2 text-body-sm text-muted-foreground">
              {v.kind === "rated" ? fmt(tf.ratedNote, { min: rules.min_counted }) : fmt(tf.friendlyNote, { xp: rules.xp_finished })}
            </p>
            <p className={cn("px-2 text-body-sm", canRated ? "text-success-ink" : "text-muted-foreground")}>{canRated ? tf.ratedOk : tf.ratedLocked}</p>
          </section>

          <Field id="ch-title" label={tf.title} error={field && rejection?.reason === "texts" ? fmt(ts.page.rejectedField, { field }) : null}>
            <TextInput id="ch-title" value={v.title} maxLength={TITLE_MAX} placeholder={tf.titlePh} invalid={rejection?.reason === "texts"} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="ch-day" label={tf.day}>
              <TextInput id="ch-day" type="date" min={firstDay(rules)} value={v.day} invalid={need === "tooSoon" || need === "tooFar" || rejection?.reason === "time"} onChange={(e) => set({ day: e.target.value })} />
            </Field>
            <Field id="ch-time" label={tf.time}>
              <TextInput id="ch-time" type="time" step={300} value={v.time} invalid={rejection?.reason === "time"} onChange={(e) => set({ time: e.target.value })} />
            </Field>
          </div>
          <p className="-mt-2 px-2 text-body-sm text-muted-foreground">{fmt(tf.dayHint, { n: rules.days_ahead })}</p>
          <Field id="ch-place" label={tf.place}>
            <TextInput id="ch-place" value={v.meetingPlace} maxLength={PLACE_MAX} placeholder={tf.placePh} invalid={rejection?.reason === "place"} onChange={(e) => set({ meetingPlace: e.target.value })} />
          </Field>
          <Field id="ch-distance" label={tf.distance}>
            <TextInput id="ch-distance" inputMode="decimal" value={v.distanceKm} placeholder={tf.distancePh} invalid={need === "distance" && v.distanceKm.trim() !== ""} onChange={(e) => set({ distanceKm: e.target.value.slice(0, 5) })} />
          </Field>
          <Field id="ch-route" label={tf.route} error={need === "route" ? tf.need.route : null}>
            <TextInput id="ch-route" inputMode="url" value={v.route} placeholder={tf.routePh} invalid={need === "route" || rejection?.reason === "route"} onChange={(e) => set({ route: e.target.value })} />
          </Field>
          <Field id="ch-message" label={tf.message} labelAbove error={need === "message" ? tf.need.message : null}>
            <textarea id="ch-message" value={v.message} rows={3} maxLength={MESSAGE_MAX + 50} placeholder={tf.messagePh} onChange={(e) => set({ message: e.target.value })}
              className={cn("w-full rounded-card border-[1.5px] bg-background px-4 py-3 text-body outline-none placeholder:text-muted-foreground focus:border-foreground", need === "message" && "border-destructive")} />
          </Field>

          <section className="space-y-2">
            <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{tf.places}</h2>
            <div className="flex items-center justify-between gap-3 rounded-card border-[1.5px] px-4 py-2">
              <button type="button" onClick={() => set({ places: Math.max(lo, v.places - 1) })} disabled={v.places <= lo} aria-label={tf.less} className={cn("flex size-tap items-center justify-center rounded-full border disabled:opacity-40", focusCls)}><Minus className="size-5" aria-hidden /></button>
              <span className="text-center"><span className="block font-display text-[2rem] leading-none tabular-nums" aria-live="polite">{v.places}</span><span className="text-body-sm text-muted-foreground">{fmt(tf.placesRange, { a: lo, b: hi })}</span></span>
              <button type="button" onClick={() => set({ places: Math.min(hi, v.places + 1) })} disabled={v.places >= hi} aria-label={tf.more} className={cn("flex size-tap items-center justify-center rounded-full border disabled:opacity-40", focusCls)}><Plus className="size-5" aria-hidden /></button>
            </div>
          </section>

          <fieldset className="space-y-2">
            <legend className={cn(labelCls, "mb-2 px-2 text-muted-foreground")}>{tf.who}</legend>
            {radio(false, tf.onlyInvited, tf.onlyInvitedSub)}
            {radio(true, tf.openCity, city && range ? fmt(tf.openCitySub, { city, a: range.a, b: range.b }) : fmt(tf.openCityAny, { n: rules.rating_window }))}
          </fieldset>

          {!editing && (
            <div className="flex flex-wrap items-center gap-x-1 px-1">
              <Checkbox id="ch-rules" checked={accepted} onChange={setAccepted}>{tf.accept}</Checkbox>
              <span aria-hidden className="text-body-sm text-muted-foreground">·</span>
              <button type="button" onClick={() => setSheet(true)} className={cn("min-h-tap text-body-sm font-medium text-primary underline-offset-4 hover:underline", focusCls)}>{tf.read}</button>
            </div>
          )}
          {error && <Notice tone="error">{ts.err[error]}</Notice>}
        </div>
      </main>
      <BottomBar>
        <PrimaryButton type="button" disabled={!!block} loading={!!busy} onClick={() => onSave(v, accepted)}>
          {block ?? (editing === "rejected" ? tf.resend : editing ? tf.saveBtn : tf.createBtn)}
        </PrimaryButton>
      </BottomBar>
      <ChallengeRulesSheet open={sheet} onOpenChange={setSheet} />
    </>
  );
}
