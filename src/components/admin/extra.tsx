import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Pieces for the admin pages taken from the Figma page «Admin» (cards with a big number, filter chips, pill buttons).
 * They sit next to Luca's `ui.tsx`, which the older pages keep using as it is.
 */
export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60";
export const btnOutline =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-foreground bg-background px-5 text-sm font-semibold transition-colors hover:bg-muted disabled:opacity-60";

type To = NonNullable<LinkProps["to"]>;

/** A number with its label; the whole card is a link when `to` is given. */
export function Stat({ label, value, sub, to, badge }: { label: string; value: ReactNode; sub?: string; to?: To; badge?: ReactNode }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        {badge}
      </div>
      <div className="mt-2 text-4xl font-bold tabular-nums leading-none">{value}</div>
      {sub && <p className="mt-2 text-xs text-muted-foreground">{sub}</p>}
    </>
  );
  const cls = "block rounded-[14px] border bg-background p-5";
  return to ? <Link to={to} className={cn(cls, "transition-colors hover:border-foreground")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Card({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[14px] border bg-background", className)}>
      <h2 className="border-b px-5 py-4 text-base font-bold">{title}</h2>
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

/** A league name on its colour (black text on the light ones, as the accessibility rule asks). */
export function LeagueChip({ league, children }: { league: "valle" | "collina" | "passo"; children: ReactNode }) {
  const bg = { valle: "bg-[var(--league-valle)]", collina: "bg-[var(--league-collina)]", passo: "bg-[var(--league-passo)]" }[league];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-black", bg)}>{children}</span>;
}
