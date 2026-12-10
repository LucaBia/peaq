import { useId, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { adminExtra, day } from "@/lib/admin/extra";
import type { EventState } from "@/lib/admin/eventState";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { leagueColorVar, leagueInk, type League } from "@/lib/app/rating";
import { Notice, Sheet } from "@/components/app/ui";
import { labelAbove } from "./form";
import { Badge } from "./ui";

/**
 * Pieces for the admin pages taken from the Figma page «Admin» (cards with a big number, filter chips, pill buttons).
 * They sit next to Luca's `ui.tsx`, which the older pages keep using as it is.
 */
// A disabled pill carries the text that says what is missing, so it gets its own grey colours (4.5:1) instead of a
// faded version of the live ones, which would be too pale to read. Text 16 px Regular, as the buttons of Figma «Admin».
export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-base font-normal text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:ring-1 disabled:ring-inset disabled:ring-input";
export const btnOutline =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-foreground bg-background px-5 text-base font-normal transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:border-input disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100";
/** A text action inside a table row or a sheet: 44 px tall like every other target. */
export const actionCls = "inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-3 text-sm font-medium hover:bg-muted disabled:opacity-60";

type To = NonNullable<LinkProps["to"]>;

/**
 * A number with its label; the whole card is a link when `to` is given. As in Figma (F0, F1b, F7, F9) the number
 * (28 px Regular) is on top and the label under it; in the page the label comes first (`order-first` moves the number
 * up), so a screen reader says what the number is before the number.
 */
export function Stat({ label, value, sub, to, badge }: { label: string; value: ReactNode; sub?: string; to?: To; badge?: ReactNode }) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="order-first flex items-start justify-between gap-2">
        <span data-stat-value className="text-page-title font-normal tabular-nums leading-none">{value}</span>
        {badge}
      </span>
      {sub && <span className="-mt-2 text-xs text-muted-foreground">{sub}</span>}
    </>
  );
  const cls = "flex flex-col gap-2.5 rounded-2xl border bg-background p-5";
  return to ? <Link to={to} className={cn(cls, "transition-colors hover:border-foreground")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A white card with its title (18 px Regular, as in Figma) and, when given, a line under the title. */
export function Card({ title, sub, children, className }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-background", className)}>
      <header className="border-b px-5 py-4">
        <h2 className="text-lg font-normal">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      </header>
      {children}
    </section>
  );
}

/** A row of a card that leads somewhere: label on the left, a count or a note on the right. */
export function RowLink({ to, label, right }: { to: To; label: ReactNode; right?: ReactNode }) {
  return (
    <Link to={to} className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-3 text-sm transition-colors last:border-0 hover:bg-muted">
      <span className="min-w-0">{label}</span>
      <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
        {right}
        <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

/** Filter chips: the active one is black, as in Figma. */
export function Chips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors",
            value === o.value ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The sections of a page as in Figma F1b–F7: words in a row, the open one in blue with a blue line under it. Pressed
 * buttons like `Chips` (a real tablist would also need arrow keys and a roving tabindex); 44 px tall.
 */
export function TabBar<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    // The grey base line is an inset shadow, not a border: the row scrolls sideways on a phone, and a border would be
    // clipped under the blue line of the open section.
    <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn("min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-base transition-colors", value === o.value ? "border-primary font-normal text-primary" : "border-transparent hover:text-primary")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A league name on its colour (black text on the light ones, white on Cresta and PEAQ, as the accessibility rule asks). */
export function LeagueChip({ league, children }: { league: League; children: ReactNode }) {
  return <span className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{children}</span>;
}

/** League chips to choose one league out of the starts of a race; the chosen one takes its colour. */
export function LeaguePicker({ label, leagues, value, onChange }: { label: string; leagues: League[]; value: League | null; onChange: (l: League) => void }) {
  const { t } = useAppLang();
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={labelAbove}>{label}</p>
      <div className="flex flex-wrap gap-2">
        {leagues.map((l) => (
          <button key={l} type="button" aria-pressed={value === l} onClick={() => onChange(l)}
            className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold", value !== l && "bg-background hover:border-foreground")}
            style={value === l ? { background: leagueColorVar(l), color: leagueInk(l), borderColor: "transparent" } : undefined}>
            {t.leagues[l]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Rows to pick from inside a sheet: plain buttons. With `value` they say which one is pressed; without it a tap acts
 * right away (the caller asks for confirmation).
 */
export function PickList<V extends string>({ label, options, value, onSelect, disabled }: { label: string; options: { value: V; label: ReactNode; sub?: ReactNode }[]; value?: V | null; onSelect: (v: V) => void; disabled?: boolean }) {
  return (
    <ul aria-label={label} className="px-2">
      {options.map((o) => (
        <li key={o.value}>
          <button type="button" aria-pressed={value === undefined ? undefined : value === o.value} disabled={disabled} onClick={() => onSelect(o.value)}
            className={cn("flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-4 py-2 text-left hover:bg-muted disabled:opacity-60", value === o.value && "bg-primary-soft")}>
            {/* On the pale blue of the chosen row the usual grey stops at 4.3:1: a darker grey there. */}
            <span className="min-w-0"><span className="block truncate text-base">{o.label}</span>{o.sub && <span className={cn("block truncate text-sm", value === o.value ? "text-muted-strong" : "text-muted-foreground")}>{o.sub}</span>}</span>
            {value === o.value && <Check className="size-5 shrink-0 text-primary" aria-hidden />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Sheet where an admin gives an athlete another bib number; `athlete` null keeps it closed. */
export function BibSheet({ athlete, onClose }: { athlete: { user_id: string; username: string | null; bib_number: number | null } | null; onClose: () => void }) {
  const { t } = useAppLang();
  const tu = t.admin.users;
  const qc = useQueryClient();
  const [value, setValue] = useState("");
  const n = /^\d{1,4}$/.test(value.trim()) ? Number(value.trim()) : NaN;
  const valid = n >= 1 && n <= 9999;
  const same = valid && n === athlete?.bib_number;
  const save = useMutation({
    mutationFn: () => adminExtra.setBib(athlete!.user_id, n),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["athlete"] }); close(); },
  });
  function close() { setValue(""); save.reset(); onClose(); }
  const taken = /\btaken\b/.test((save.error as { message?: string } | null)?.message ?? "");

  return (
    <Sheet open={athlete !== null} onOpenChange={(o) => { if (!o) close(); }} title={fmt(tu.bibTitle, { u: athlete?.username ?? "—" })}>
      <form className="space-y-4 pb-2" onSubmit={(e) => { e.preventDefault(); if (valid && !same && !save.isPending) save.mutate(); }}>
        <p className="text-sm text-muted-foreground">{athlete?.bib_number != null ? fmt(tu.bibNow, { n: `#${athlete.bib_number}` }) : tu.bibNone}</p>
        <label className="block">
          <span className={labelAbove}>{tu.bibLabel}</span>
          <input
            value={value}
            onChange={(e) => { setValue(e.target.value.replace(/\D/g, "").slice(0, 4)); save.reset(); }}
            inputMode="numeric"
            autoFocus
            className="mt-1 h-12 w-full rounded-xl border bg-background px-4 text-lg tabular-nums outline-none focus:border-foreground"
          />
        </label>
        {save.isError && <Notice tone="error">{taken ? tu.bibTaken : t.admin.saveError}</Notice>}
        <button type="submit" disabled={!valid || same || save.isPending} className={cn(btnPrimary, "w-full")}>
          {!valid ? tu.bibInvalid : same ? tu.bibSame : tu.bibSave}
        </button>
        <p className="text-xs text-muted-foreground">{tu.bibNote}</p>
      </form>
    </Sheet>
  );
}

/** Status of a race as a chip. */
export function EventStatusBadge({ status }: { status: string }) {
  const { t } = useAppLang();
  const te = t.admin.events;
  return status === "published" ? <Badge tone="success">{te.stPublished}</Badge> : status === "cancelled" ? <Badge tone="danger">{te.stCancelled}</Badge> : <Badge>{te.stDraft}</Badge>;
}

/** The state of a race worked out from its data (lib/admin/eventState.ts): «Opens 14 Nov», «Sold out», «Finished»… */
export function EventStateBadge({ state }: { state: EventState }) {
  const { t, lang } = useAppLang();
  const text = t.admin.events.state[state.key];
  const tone = state.key === "open" ? "success" : state.key === "cancelled" ? "danger" : state.key === "soldout" || state.key === "running" || state.key === "opens" ? "warning" : "neutral";
  return <Badge tone={tone}>{state.at ? fmt(text, { d: day(state.at, lang) }) : text}</Badge>;
}
