import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";
import { dateParts, type AppEvent, type EventFriend } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { NAME_MAX, nameProblem } from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { Field, PrimaryButton, Sheet, TextInput } from "./ui";

/**
 * Pieces of the race page added with docs/sql/30: the pause after two races missed, first and last name at the first
 * race, the «Iscritti» row with the people I know, the race day schedule and the rules of the race.
 */

/** "sab 5 dic": the day a pause ends, in Italian time. */
export function useShortDay() {
  const { lang } = useAppLang();
  return (iso: string) => { const d = dateParts(iso, lang); return `${d.weekday.slice(0, 3)} ${d.day} ${d.month}`; };
}

/** Figma «Iscrizioni in pausa» (1485:20518): the orange card above the race, with a link to «Gare saltate». */
export function PauseBanner({ until }: { until: string }) {
  const { t } = useAppLang();
  const day = useShortDay();
  return (
    <section role="status" className="rounded-3xl border border-[#f58214] bg-[#fff4e8] p-5">
      <h2 className="font-semibold">{fmt(t.gare30.pause.title, { date: day(until) })}</h2>
      <p className="mt-0.5 text-sm">{t.gare30.pause.body}</p>
      <Link to="/app/absences" className="mt-1 inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-primary underline-offset-4 hover:underline">{t.gare30.pause.why}<ChevronRight className="size-4" aria-hidden /></Link>
    </section>
  );
}

/** The switched-off button of a paused athlete, with the day signups come back above it (Figma 1485:20518). */
export function PausedBar({ until, label }: { until: string; /** What the button would do: «Iscriviti», «Conferma»… */ label: string }) {
  const { t } = useAppLang();
  const day = useShortDay();
  return (
    <>
      <p className="text-center text-xs text-muted-foreground">{fmt(t.gare30.pause.again, { date: day(until) })}</p>
      <button type="button" disabled aria-label={fmt(t.gare30.pause.off, { date: day(until) })}
        className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#eef0f4] px-4 text-center text-base font-semibold text-[#4a4f5c]">{label}</button>
    </>
  );
}

/** The two name fields, as the signup form shows them when «Dati personali» have no name yet. */
export function NameFields({ first, last, onFirst, onLast, idPrefix }: { first: string; last: string; onFirst: (v: string) => void; onLast: (v: string) => void; idPrefix: string }) {
  const { t } = useAppLang();
  const tn = t.gare30.name;
  return (
    <div className="space-y-2">
      <Field id={`${idPrefix}-first`} label={tn.first}><TextInput id={`${idPrefix}-first`} value={first} onChange={(e) => onFirst(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name" required /></Field>
      <Field id={`${idPrefix}-last`} label={tn.last}><TextInput id={`${idPrefix}-last`} value={last} onChange={(e) => onLast(e.target.value)} maxLength={NAME_MAX} autoComplete="family-name" required /></Field>
    </div>
  );
}

/**
 * Asked before the first confirmation when «Dati personali» have no name (docs/sql/30): the names are saved there by
 * the page, then the race is confirmed. The button says what is missing.
 */
export function NameSheet({ open, onOpenChange, onDone, saving }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (name: { first: string; last: string }) => void; saving?: boolean | undefined }) {
  const { t } = useAppLang();
  const tn = t.gare30.name;
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const problem = nameProblem(first, last);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!problem && !saving) onDone({ first: first.trim(), last: last.trim() });
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={tn.title}>
      <form onSubmit={submit} noValidate className="space-y-3 px-6 pb-2">
        <p className="text-muted-foreground">{tn.body}</p>
        <NameFields first={first} last={last} onFirst={setFirst} onLast={setLast} idPrefix="name-sheet" />
        <PrimaryButton type="submit" loading={!!saving} disabled={!!problem}>{problem === "first" ? tn.needFirst : problem === "last" ? tn.needLast : tn.save}</PrimaryButton>
      </form>
    </Sheet>
  );
}

/**
 * The «Iscritti» row of the race page (Figma C2): spots taken and how many people I know have one, opening «Chi
 * partecipa». `friends` undefined = not known (the function may not be there yet): no row.
 */
export function FriendsRow({ event: e, friends, taken }: { event: AppEvent; friends: EventFriend[] | undefined; taken: number | null | undefined }) {
  const { t } = useAppLang();
  const tp = t.gare30.people;
  if (!friends) return null;
  const n = friends.length;
  return (
    <Link to="/app/events/$eventId/people" params={{ eventId: e.id }}
      className="flex min-h-16 items-center gap-3 rounded-3xl border px-5 py-3 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ebf0ff] text-primary"><Users className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{tp.row}{taken != null && <span className="font-normal tabular-nums"> · {taken}{e.capacity != null && ` / ${e.capacity}`}</span>}</span>
        <span className="block text-sm text-muted-foreground">{n === 0 ? tp.rowNone : n === 1 ? tp.rowFriends1 : fmt(tp.rowFriendsN, { n })}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** «Programma della giornata» and «Regole di questa gara» (docs/sql/30), then the link to the general PEAQ rules. */
export function ScheduleAndRules({ event: e, className }: { event: Pick<AppEvent, "daySchedule" | "raceRules">; className?: string | undefined }) {
  const { t } = useAppLang();
  const h2 = "text-xl font-bold tracking-tight";
  return (
    <>
      {e.daySchedule && (
        <section className={cn("px-1", className)}>
          <h2 className={h2}>{t.gare30.schedule.title}</h2>
          <p className="mt-2 whitespace-pre-line text-muted-foreground">{e.daySchedule}</p>
        </section>
      )}
      <section className={cn("px-1", className)}>
        {e.raceRules && <><h2 className={h2}>{t.gare30.rules.title}</h2><p className="mt-2 whitespace-pre-line text-muted-foreground">{e.raceRules}</p></>}
        <Link to="/app/rules" className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">{t.gare30.rules.general}<ChevronRight className="size-4" aria-hidden /></Link>
      </section>
    </>
  );
}

/** The message of a refused confirmation or signup caused by docs/sql/30. */
export function useSignupErrorText() {
  const { t } = useAppLang();
  const day = useShortDay();
  return (code: "name" | "nameSave" | "pause", until?: string | null) =>
    code === "name" ? t.gare30.name.required : code === "nameSave" ? t.gare30.name.error : until ? fmt(t.gare30.pause.error, { date: day(until) }) : t.gare30.pause.errorAny;
}
