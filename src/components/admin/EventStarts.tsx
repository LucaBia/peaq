import { useQuery } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { adminExtra, type AdminEvent } from "@/lib/admin/extra";
import { MIN_CLASSIFIED, startGroups } from "@/lib/admin/starts";
import { toRomeTime } from "@/lib/admin/time";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { actionCls, LeagueChip } from "./extra";
import { EmptyState, Panel, Spinner } from "./ui";

/**
 * The starts of a race with who is in each (Figma «Admin» F4), read-only: the starts are written in «Dettagli», an
 * athlete moves with «Cambia lega» in «Iscritti». Creating the starts by themselves, merging the small ones and
 * publishing them apart from the race are not in the data model or not decided, so they are not here.
 */
export function EventStarts({ event, onRoster }: { event: AdminEvent; onRoster: () => void }) {
  const { t } = useAppLang();
  const ts = t.admin.starts;
  const list = useQuery({ queryKey: ["admin", "registrations", event.id], queryFn: () => adminExtra.registrations(event.id) });
  if (list.isError) return <Notice tone="error">{t.admin.loadError}</Notice>;
  if (list.isLoading) return <Spinner />;
  const groups = startGroups(list.data ?? [], event.event_waves);

  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">{ts.sub}</p>
      {event.event_waves.length === 0 && <div className="mb-4"><Notice>{ts.empty}</Notice></div>}
      {groups.length === 0 ? <Panel><EmptyState icon={<Flag className="size-8" aria-hidden />}>{ts.none}</EmptyState></Panel> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => {
            const out = g.number === null, few = !out && g.athletes.length > 0 && g.athletes.length < MIN_CLASSIFIED;
            return (
              <section key={g.number ?? "none"} className={cn("flex flex-col rounded-[14px] border bg-background", (out || few) && "border-amber-500")}>
                <header className="border-b px-5 py-4">
                  <h2 className="text-base font-bold">{out ? ts.noStart : `${fmt(ts.start, { n: g.number! })} · ${g.starts_at ? toRomeTime(g.starts_at) : ts.noTime}`}</h2>
                  {!out && <p className="mt-1.5 flex flex-wrap gap-1.5">{g.leagues.map((l) => <LeagueChip key={l} league={l}>{t.leagues[l]}</LeagueChip>)}</p>}
                  <p className="mt-1.5 text-sm font-medium text-primary">{fmt(ts.athletesN, { n: g.athletes.length })}</p>
                </header>
                {g.athletes.length === 0 ? <p className="px-5 py-4 text-sm text-muted-foreground">{ts.none}</p> : (
                  <ul className="max-h-80 space-y-1.5 overflow-y-auto p-3">
                    {g.athletes.map((a) => (
                      <li key={a.user_id} className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-muted px-3 text-sm">
                        <span className="min-w-0 truncate"><span className="mr-2 tabular-nums text-muted-foreground">{a.bib_number != null ? `#${a.bib_number}` : "—"}</span><span className="font-medium">{a.username ?? "—"}</span></span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {a.status === "checked_in" && <span className="text-xs text-muted-foreground">{ts.present}</span>}
                          {a.league && (out || g.leagues.length > 1) && <LeagueChip league={a.league}>{t.leagues[a.league]}</LeagueChip>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {(out || few) && (
                  <div className="mt-auto border-t px-5 py-3 text-xs text-amber-800">
                    <p>{out ? ts.noStartSub : ts.few}</p>
                    {out && <button type="button" onClick={onRoster} className={cn(actionCls, "-ml-3 mt-1 text-primary")}>{t.admin.evo.goRoster}</button>}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{ts.mergeNote}</p>
    </>
  );
}
