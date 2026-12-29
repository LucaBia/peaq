;
import { dateParts } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { activePause, type Absences } from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { useShortDay } from "./EventExtras";
import { BackHeader, ButtonLink, Notice, PrimaryButton, EmptyState, staggerCls } from "./ui";

/**
 * «Gare saltate» (Figma N · B5 – Avviso assenze, 1485:20475): how many races I missed without cancelling in the last
 * 6 months, which ones, and the pause when there is one (docs/sql/30). Opened from the notifications and from the
 * orange card of a race page. `absences` null = not readable (no script yet, or no connection).
 */
export function AbsencesScreen({ absences: a, onRetry }: { absences: Absences | null; onRetry?: (() => void) | undefined }) {
  const { t, lang } = useAppLang();
  const ta = t.gare30.absences;
  const day = useShortDay();
  const until = activePause(a);
  const done = <ButtonLink to="/app">{ta.ok}</ButtonLink>;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={ta.title} onBack={() => window.history.back()} />
      <div className={cn("flex-1 space-y-4 px-page pb-6 pt-2", staggerCls)}>
        {!a ? (
          <div className="space-y-2"><Notice tone="error">{ta.loadError}</Notice>{onRetry && <PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton>}</div>
        ) : a.count === 0 ? <EmptyState look="card">{ta.none}</EmptyState> : (
          <section className={cn("rounded-card border p-5", a.count >= 2 && "border-[#f58214]")}>
            <div className="flex items-center gap-4">
              <span className="text-hero font-bold leading-none tabular-nums text-warning-ink">{a.count}</span>
              <span className="text-card-title font-medium leading-snug">{a.count === 1 ? ta.count1 : ta.countN}</span>
            </div>
            <ul className="mt-4 space-y-2 border-t pt-3 text-body-sm">
              {a.races.map((r) => { const d = dateParts(r.startsAt, lang); return <li key={r.eventId}>{r.title} · {d.weekday.slice(0, 3)} {d.day} {d.month}</li>; })}
            </ul>
          </section>
        )}
        {until && (
          <section className="rounded-card border p-5">
            <h2 className="text-label font-semibold uppercase tracking-label text-muted-foreground">{ta.pausedUntil}</h2>
            <p className="mt-1 text-figure font-bold leading-tight">{day(until)}</p>
            <p className="mt-1 text-note text-muted-foreground">{ta.pausedNote}</p>
          </section>
        )}
        {a && a.count === 1 && <p className="px-1 text-body text-muted-foreground">{ta.warn}</p>}
        <p className="px-1 text-body text-muted-foreground">{ta.rule}</p>
        <p className="px-1 text-body text-muted-foreground">{ta.tip}</p>
      </div>
      <div className="pb-safe px-page pb-4">{done}</div>
    </main>
  );
}
