import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { adminExtra, errorCode, type ReportStatus, when } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { actionCls, Chips } from "@/components/admin/extra";
import { LobbyReported } from "@/components/admin/EventLobby";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/moderation")({ component: ModerationPage });

/** Reports on athlete profiles (docs/sql/02): open ones first; an admin marks them handled or dismisses them. */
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

  const rows = useMemo(() => (reports.data ?? []).filter((r) => filter === "all" || r.status === "open"), [reports.data, filter]);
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
                    {r.reports_on_athlete > 1 && <span className="mt-0.5 block text-xs text-muted-foreground">{fmt(tm.times, { n: r.reports_on_athlete })}</span>}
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
      <p className="mt-4 max-w-2xl text-xs text-muted-foreground">{tm.note}</p>
      <div className="mt-8"><LobbyReported /></div>
    </>
  );
}
