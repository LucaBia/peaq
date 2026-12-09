import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { adminExtra, errorCode, type Report, type ReportStatus, when } from "@/lib/admin/extra";
import { adminPeople } from "@/lib/admin/people";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { actionCls, Chips } from "@/components/admin/extra";
import { BlockedWords } from "@/components/admin/BlockedWords";
import { LobbyReported } from "@/components/admin/EventLobby";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/moderation")({ head: () => ({ meta: [{ title: appDict.it.titles.adminModeration }, { name: "robots", content: "noindex" }] }), component: ModerationPage });

/** A report with what docs/sql/31 adds: the reason, the details and whether the athlete is suspended now (missing before that script). */
type ReportRow = Report & { reason?: string | null; details?: string | null; reported_suspended?: boolean | null };

/**
 * Reports on athlete profiles (docs/sql/02): open ones first, with the reason chosen by who reported (docs/sql/31); an
 * admin marks them handled or dismisses them. Suspending an account is done from the athlete card (Users).
 * Below, why lobby messages were reported, then the messages themselves, then the blocked words (docs/sql/49).
 */
function ModerationPage() {
  const { t, lang } = useAppLang();
  const tm = t.admin.moderation;
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [err, setErr] = useState<string | null>(null);
  const reports = useQuery({ queryKey: ["admin", "reports"], queryFn: adminExtra.reports });
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ReportStatus }) => adminExtra.reviewReport(id, status),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "reports"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); },
    // "already_open": the profile already has another open report, so this one can't be reopened next to it.
    onError: (e) => { setErr(/already_open/.test(errorCode(e)) ? tm.alreadyOpen : t.admin.saveError); qc.invalidateQueries({ queryKey: ["admin", "reports"] }); },
  });
  const set = (id: string, status: ReportStatus) => { setErr(null); review.mutate({ id, status }); };

  const rows = useMemo(() => ((reports.data ?? []) as ReportRow[]).filter((r) => filter === "all" || r.status === "open"), [reports.data, filter]);
  const tp = t.persone31;
  const reasonText = (r: string | null | undefined) => (r ? (tp.reasonsAll as Record<string, string>)[r] ?? r : tp.mod.noReason);
  const status = { open: tm.stOpen, reviewed: tm.stReviewed, dismissed: tm.stDismissed };

  return (
    <>
      <PageHead
        title={tm.title}
        sub={tm.sub}
        action={<Chips label={tm.status} value={filter} onChange={setFilter} options={[{ value: "open", label: tm.fOpen }, { value: "all", label: tm.fAll }]} />}
      />
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {reports.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : reports.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={<ShieldCheck className="size-8" aria-hidden />}>{filter === "open" ? tm.emptyOpen : tm.empty}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{tm.when}</th>
                <th className={headCls}>{tm.reported}</th>
                <th className={headCls}>{tp.mod.reason}</th>
                <th className={headCls}>{tm.by}</th>
                <th className={headCls}>{tm.status}</th>
                <th className={`${headCls} text-right`}>{tm.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{when(r.created_at, lang)}</td>
                  <td className={cellCls}>
                    {/* A deleted account has no name and no profile to open (docs/sql/17): the report stays, without them. */}
                    {r.reported_id && r.reported_username ? (
                      <Link to="/app/athletes/$userId" params={{ userId: r.reported_id }} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2" title={tm.profile}>
                        {r.reported_username}
                      </Link>
                    ) : <span className="inline-flex min-h-11 items-center italic text-muted-foreground">{tm.deleted}</span>}
                    {r.reported_bib != null && <span className="ml-2 tabular-nums text-muted-foreground">#{r.reported_bib}</span>}
                    {r.reported_suspended && <span className="ml-2"><Badge tone="danger">{tp.mod.suspended}</Badge></span>}
                    {r.reports_on_athlete > 1 && <span className="mt-0.5 block text-xs text-muted-foreground">{fmt(tm.times, { n: r.reports_on_athlete })}</span>}
                  </td>
                  <td className={cellCls}>
                    <span className={r.reason ? "font-medium" : "italic text-muted-foreground"}>{reasonText(r.reason)}</span>
                    {r.details && <span className="mt-0.5 block max-w-xs break-words text-xs text-muted-foreground">{r.details}</span>}
                  </td>
                  <td className={cellCls}>{r.reporter_username ?? <span className="italic text-muted-foreground">{tm.deleted}</span>}</td>
                  <td className={cellCls}><Badge tone={r.status === "open" ? "warning" : r.status === "reviewed" ? "success" : "neutral"}>{status[r.status]}</Badge></td>
                  <td className={cellCls}>
                    <div className="flex justify-end gap-1">
                      {r.status === "open" ? (
                        <>
                          <button type="button" disabled={review.isPending} onClick={() => set(r.id, "reviewed")} className={actionCls}>{tm.review}</button>
                          <button type="button" disabled={review.isPending} onClick={() => set(r.id, "dismissed")} className={`${actionCls} text-muted-foreground`}>{tm.dismiss}</button>
                        </>
                      ) : (
                        <button type="button" disabled={review.isPending} onClick={() => set(r.id, "open")} className={`${actionCls} text-muted-foreground`}>{tm.reopen}</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <p className="mt-4 max-w-2xl text-xs text-muted-foreground">{tp.mod.note}</p>
      <LobbyReasons reasonText={reasonText} />
      <div className="mt-8"><LobbyReported /></div>
      <BlockedWords />
    </>
  );
}

/** Why the lobby messages were reported (docs/sql/31): one line per open report. Hidden until that script is on the database. */
function LobbyReasons({ reasonText }: { reasonText: (r: string | null | undefined) => string }) {
  const { t, lang } = useAppLang();
  const tp = t.persone31.mod;
  const list = useQuery({ queryKey: ["admin", "reports", "lobby-reasons"], queryFn: adminPeople.lobbyReasons, retry: false });
  if (!list.data) return null;
  return (
    <div className="mt-8">
      <h2 className="mb-3 text-lg font-normal">{tp.lobbyTitle}</h2>
      {list.data.length === 0 ? <Panel><EmptyState icon={<ShieldCheck className="size-8" aria-hidden />}>{tp.lobbyEmpty}</EmptyState></Panel> : (
        <Panel>
          <ul className="divide-y">
            {list.data.map((r) => (
              <li key={r.id} className="space-y-1 px-4 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2"><Badge tone="warning">{reasonText(r.reason)}</Badge><span className="text-xs text-muted-foreground">{when(r.created_at, lang)}</span></p>
                <p className="break-words">«{r.body}»</p>
                {r.details && <p className="break-words text-xs text-muted-foreground">{r.details}</p>}
                <p className="text-xs text-muted-foreground">{fmt(tp.lobbyBy, { race: r.event_title, author: r.author_username ?? t.admin.moderation.deleted, by: r.reporter_username ?? t.admin.moderation.deleted })}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
