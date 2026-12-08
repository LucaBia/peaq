import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, Merge } from "lucide-react";
import { adminExtra, errorCode, type AdminEvent } from "@/lib/admin/extra";
import { adminStarts, MIN_CLASSIFIED, mergeProposals, signupsClosed, startGroups, type MergeProposal } from "@/lib/admin/starts";
import { toRomeTime } from "@/lib/admin/time";
import { fmt, useAppLang } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnOutline, LeagueChip } from "./extra";
import { EmptyState, Panel, Spinner } from "./ui";

/**
 * The starts of a race with who is in each (Figma «Admin» F4). The starts are written in «Dettagli», an athlete moves
 * with «Cambia lega» in «Iscritti». Once signups are closed, a start with fewer than 5 athletes gets a proposal to merge
 * with the nearest league that has a start (rules version 4, docs/sql/29): the admin confirms, the database moves the
 * leagues and the athletes. Publishing the starts apart from the race is not in the data model.
 */
export function EventStarts({ event, onRoster }: { event: AdminEvent; onRoster: () => void }) {
  const { t } = useAppLang();
  const ts = t.admin.starts, tm = t.regole4.merge;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["admin", "registrations", event.id], queryFn: () => adminExtra.registrations(event.id) });
  const merge = useMutation({
    mutationFn: (p: MergeProposal) => adminStarts.merge(event.id, p.from, p.into),
    onSettled: () => {
      for (const key of [["admin", "event", event.id], ["admin", "registrations", event.id], ["admin", "events"], ["admin", "attention"]]) void qc.invalidateQueries({ queryKey: key });
    },
  });
  if (list.isError) return <Notice tone="error">{t.admin.loadError}</Notice>;
  if (list.isLoading) return <Spinner />;
  const groups = startGroups(list.data ?? [], event.event_waves);
  const closed = signupsClosed(event);
  const proposals = closed ? mergeProposals(groups) : [];
  const names = (ls: League[]) => ls.map((l) => t.leagues[l]).join(", ");
  const askMerge = (p: MergeProposal, from: League[]) => {
    merge.reset();
    void askConfirm(fmt(tm.confirm, { a: p.from, b: p.into, from: names(from), into: names(p.leagues) })).then((ok) => { if (ok) merge.mutate(p); });
  };
  const hasFew = groups.some((g) => g.number !== null && g.athletes.length > 0 && g.athletes.length < MIN_CLASSIFIED);

  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">{ts.sub}</p>
      {event.event_waves.length === 0 && <div className="mb-4"><Notice>{ts.empty}</Notice></div>}
      {merge.isSuccess && <div className="mb-4"><Notice tone="success">{fmt(tm.done, { n: merge.data })}</Notice></div>}
      {merge.isError && <div className="mb-4"><Notice tone="error">{/has_results/.test(errorCode(merge.error)) ? tm.errResults : tm.error}</Notice></div>}
      {!closed && hasFew && <div className="mb-4"><Notice>{tm.open}</Notice></div>}
      {groups.length === 0 ? <Panel><EmptyState icon={<Flag className="size-8" aria-hidden />}>{ts.none}</EmptyState></Panel> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => {
            const out = g.number === null, few = !out && g.athletes.length > 0 && g.athletes.length < MIN_CLASSIFIED;
            const proposal = proposals.find((p) => p.from === g.number);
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
                    {proposal ? <p><span className="font-semibold">{tm.title}.</span> {tm.body}</p> : <p>{out ? ts.noStartSub : ts.few}</p>}
                    {out && <button type="button" onClick={onRoster} className={cn(actionCls, "-ml-3 mt-1 text-primary")}>{t.admin.evo.goRoster}</button>}
                    {proposal && (
                      <button type="button" disabled={merge.isPending} onClick={() => askMerge(proposal, g.leagues)} className={cn(btnOutline, "mt-2 w-full justify-center")}>
                        <Merge className="size-4" aria-hidden />{fmt(tm.cta, { n: proposal.into, leagues: names(proposal.leagues) })}
                      </button>
                    )}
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
