import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck, Trash2 } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, day, type DocumentToDelete } from "@/lib/admin/extra";
import { adminMembership } from "@/lib/admin/membership";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { actionCls, Chips } from "@/components/admin/extra";
import { MembershipRequests } from "@/components/admin/MembershipRequests";
import { askConfirm } from "@/components/admin/confirm";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/documents")({ head: () => ({ meta: [{ title: appDict.it.titles.adminDocuments }, { name: "robots", content: "noindex" }] }), component: DocsPage });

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

  const list = docs.data ?? [];
  // Which certificate (docs/sql/28): athletics or cycling. Empty before the script: then no sport is shown.
  const medIds = list.filter((d) => d.doc_type === "medical_certificate").map((d) => d.id);
  const sports = useQuery({ queryKey: ["admin", "documents", "sports", medIds], queryFn: () => adminMembership.certificateSports(medIds), enabled: medIds.length > 0 });
  const typeLabel = (x: string, id?: string) => {
    if (x !== "medical_certificate") return td.tMembership;
    const s = id ? sports.data?.[id] : undefined;
    return s ? `${td.tMedical} · ${t.profilo.doc.sportName[s]}` : td.tMedical;
  };
  const statusBadge = (s: string) =>
    s === "approved" ? <Badge tone="success">{td.stApproved}</Badge>
    : s === "rejected" ? <Badge tone="danger">{td.stRejected}</Badge>
    : s === "expired" ? <Badge tone="danger">{td.stExpired}</Badge>
    : <Badge tone="warning">{td.stPending}</Badge>;
  const filterLabel = (f: Filter) => (f === "all" ? td.all : f === "pending" ? td.pending : f === "approved" ? td.approved : td.rejected);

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
                    {typeLabel(d.doc_type, d.id)}
                    {d.card_number && <span className="block text-xs text-muted-foreground">{d.card_number}</span>}
                  </td>
                  <td className={cellCls}>{d.organization ?? "—"}</td>
                  <td className={cellCls}>
                    {statusBadge(d.status)}
                    {/* Without an expiry date (old site) a document doesn't count in the app: it can't be approved (P80). */}
                    {!d.expires_on && d.status !== "rejected" && <span className="mt-1 block text-xs text-muted-foreground">{td.noExpiry}</span>}
                  </td>
                  <td className={cellCls}>
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => openFile(d.storage_path)} disabled={!d.storage_path} className={cn(actionCls, "text-muted-foreground")}>
                        {d.storage_path ? td.view : td.noFile}
                      </button>
                      {d.status !== "approved" && (
                        <button type="button" disabled={review.isPending || !d.expires_on} onClick={() => { setErr(null); review.mutate({ id: d.id, status: "approved" }); }} className={cn(actionCls, "text-success")}>{d.expires_on ? td.approve : td.needExpiry}</button>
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
      <MembershipRequests />
      <ToDelete />
    </>
  );
}

/**
 * Certificates and cards rejected or expired more than 30 days ago (docs/sql/17): the admin deletes them, file first
 * and then the row (adminExtra.deleteDocument). Nothing is deleted on its own.
 */
function ToDelete() {
  const { t, lang } = useAppLang();
  const td = t.admin.documents;
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "documents", "to-delete"], queryFn: adminExtra.documentsToDelete });
  const del = useMutation({
    mutationFn: (d: DocumentToDelete) => adminExtra.deleteDocument(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "documents"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); },
    // The file may be gone and the row not: the list is read again, and the button tries once more.
    onError: () => { setErr(td.delError); qc.invalidateQueries({ queryKey: ["admin", "documents", "to-delete"] }); },
  });
  const typeLabel = (x: string) => (x === "medical_certificate" ? td.tMedical : td.tMembership);
  const why = (d: DocumentToDelete) =>
    d.status === "rejected" && d.reviewed_at ? fmt(td.delRejected, { d: day(d.reviewed_at, lang) }) : d.expires_on ? fmt(td.delExpired, { d: day(d.expires_on, lang) }) : null;
  const rows = list.data ?? [];

  return (
    <section className="mt-10" aria-labelledby="docs-to-delete">
      <h2 id="docs-to-delete" className="text-lg font-normal">{td.delTitle}</h2>
      <p className="mb-4 text-sm text-muted-foreground">{td.delSub}</p>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {list.isError ? <Notice tone="error">{t.admin.loadError}</Notice>
        : list.isLoading ? <Spinner />
        : rows.length === 0 ? <Panel><EmptyState icon={<Trash2 className="size-8" aria-hidden />}>{td.delEmpty}</EmptyState></Panel>
        : (
          <Panel>
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className={headCls}>{td.user}</th>
                  <th className={headCls}>{td.type}</th>
                  <th className={headCls}>{td.status}</th>
                  <th className={`${headCls} text-right`}>{td.actions}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-b last:border-0">
                    <td className={`${cellCls} font-medium`}>{d.username ? `@${d.username}` : "—"}</td>
                    <td className={cellCls}>{typeLabel(d.doc_type)}{!d.storage_path && <span className="block text-xs text-muted-foreground">{td.noFile}</span>}</td>
                    <td className={cellCls}>{why(d) ?? "—"}</td>
                    <td className={cellCls}>
                      <div className="flex justify-end">
                        <button type="button" disabled={del.isPending}
                          onClick={() => { setErr(null); void askConfirm(fmt(td.delConfirm, { doc: typeLabel(d.doc_type), u: d.username ?? "—" }), { danger: true }).then((ok) => { if (ok) del.mutate(d); }); }}
                          className={cn(actionCls, "text-destructive")}>{td.delCta}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
    </section>
  );
}
