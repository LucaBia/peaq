import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { actionCls, Chips } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/documents")({ component: DocsPage });

const FILTERS = ["all", "pending", "approved", "rejected"] as const;
type Filter = (typeof FILTERS)[number];

function DocsPage() {
  const { t } = useAppLang();
  const td = t.admin.documents;
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("pending");
  const [err, setErr] = useState<string | null>(null);
  const docs = useQuery({ queryKey: ["admin", "documents", filter], queryFn: () => adminService.listDocuments(filter === "all" ? undefined : filter) });

  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) => adminService.reviewDocument(id, status),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "documents"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); },
    onError: () => setErr(t.admin.saveError),
  });

  // The tab is opened during the click, then pointed at the file: a tab opened after waiting for the link is blocked
  // by Safari and iOS as a pop-up.
  async function openFile(path: string | null) {
    if (!path) return;
    setErr(null);
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await adminService.documentUrl(path);
      if (tab) tab.location.href = url;
      else window.open(url, "_blank", "noopener");
    } catch {
      tab?.close();
      setErr(td.openError);
    }
  }

  const typeLabel = (x: string) => (x === "medical_certificate" ? td.tMedical : td.tMembership);
  const statusBadge = (s: string) =>
    s === "approved" ? <Badge tone="success">{td.stApproved}</Badge>
    : s === "rejected" ? <Badge tone="danger">{td.stRejected}</Badge>
    : s === "expired" ? <Badge tone="danger">{td.stExpired}</Badge>
    : <Badge tone="warning">{td.stPending}</Badge>;
  const filterLabel = (f: Filter) => (f === "all" ? td.all : f === "pending" ? td.pending : f === "approved" ? td.approved : td.rejected);
  const list = docs.data ?? [];

  return (
    <>
      <PageHead title={td.title} sub={td.sub} />
      <div className="mb-4">
        <Chips label={td.filter} value={filter} onChange={(f) => { setErr(null); setFilter(f); }} options={FILTERS.map((f) => ({ value: f, label: filterLabel(f) }))} />
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {docs.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : docs.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Panel>
          <EmptyState icon={<FileCheck className="size-8" aria-hidden />}>{td.empty}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{td.user}</th>
                <th className={headCls}>{td.type}</th>
                <th className={headCls}>{td.org}</th>
                <th className={headCls}>{td.status}</th>
                <th className={`${headCls} text-right`}>{td.actions}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium`}>
                    {d.username ? `@${d.username}` : d.email}
                    <span className="block text-xs font-normal text-muted-foreground">{d.email}</span>
                  </td>
                  <td className={cellCls}>
                    {typeLabel(d.doc_type)}
                    {d.card_number && <span className="block text-xs text-muted-foreground">{d.card_number}</span>}
                  </td>
                  <td className={cellCls}>{d.organization ?? "—"}</td>
                  <td className={cellCls}>{statusBadge(d.status)}</td>
                  <td className={cellCls}>
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => openFile(d.storage_path)} disabled={!d.storage_path} className={cn(actionCls, "text-muted-foreground")}>
                        {d.storage_path ? td.view : td.noFile}
                      </button>
                      {d.status !== "approved" && (
                        <button type="button" disabled={review.isPending} onClick={() => { setErr(null); review.mutate({ id: d.id, status: "approved" }); }} className={cn(actionCls, "text-success")}>{td.approve}</button>
                      )}
                      {d.status !== "rejected" && (
                        <button type="button" disabled={review.isPending} onClick={() => { setErr(null); review.mutate({ id: d.id, status: "rejected" }); }} className={cn(actionCls, "text-destructive")}>{td.reject}</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
