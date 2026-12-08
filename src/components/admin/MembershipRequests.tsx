import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IdCard } from "lucide-react";
import { adminMembership, handleError, handleProblem, missingFunction, type AdminMembershipRequest, type MembershipFilter } from "@/lib/admin/membership";
import { day } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice, Sheet } from "@/components/app/ui";
import { Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";
import { actionCls, btnPrimary, Chips } from "./extra";
import { FormField, Input, Textarea } from "./form";

const FILTERS: MembershipFilter[] = ["received", "done", "rejected", "all"];

/**
 * Pannello › Documenti: the PEAQ card requests (docs/sql/28). The open ones come first, oldest at the top. «Segna fatta»
 * asks for the card number (and the expiry, one year by default); «Rifiuta» for the reason the athlete will read.
 * Before script 28 the section says so instead of an error.
 */
export function MembershipRequests() {
  const { t, lang } = useAppLang();
  const ta = t.profilo.admin;
  const qc = useQueryClient();
  const [filter, setFilter] = useState<MembershipFilter>("received");
  const [open, setOpen] = useState<{ r: AdminMembershipRequest; kind: "done" | "rejected" } | null>(null);
  const [cardNumber, setCardNumber] = useState(""), [expiry, setExpiry] = useState(""), [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "membership", filter], queryFn: () => adminMembership.list(filter) });
  const save = useMutation({
    mutationFn: () => {
      if (!open) return Promise.resolve();
      return open.kind === "done" ? adminMembership.handle(open.r.id, { status: "done", cardNumber, expiresOn: expiry }) : adminMembership.handle(open.r.id, { status: "rejected", reason });
    },
    onSuccess: () => { close(); qc.invalidateQueries({ queryKey: ["admin", "membership"] }); qc.invalidateQueries({ queryKey: ["admin", "documents"] }); },
    onError: (e) => { const c = handleError(e); setErr(c ? ta.errors[c] : t.admin.saveError); if (c === "not_pending") qc.invalidateQueries({ queryKey: ["admin", "membership"] }); },
  });
  function start(r: AdminMembershipRequest, kind: "done" | "rejected") { setOpen({ r, kind }); setCardNumber(""); setExpiry(""); setReason(""); setErr(null); }
  function close() { setOpen(null); setErr(null); }
  const who = (r: AdminMembershipRequest) => (r.username ? `@${r.username}` : r.email ?? "—");
  const problem = open ? handleProblem(open.kind, { cardNumber, reason }) : null;
  const badge = (s: AdminMembershipRequest["status"]) => <Badge tone={s === "done" ? "success" : s === "rejected" ? "danger" : "warning"}>{ta.st[s]}</Badge>;
  const rows = list.data ?? [];

  return (
    <section className="mt-10" aria-labelledby="membership-requests">
      <h2 id="membership-requests" className="text-lg font-bold tracking-tight">{ta.title}</h2>
      <p className="mb-4 text-sm text-muted-foreground">{ta.sub}</p>
      {list.isError && missingFunction(list.error) ? <Notice>{ta.unavailable}</Notice> : (
        <>
          <div className="mb-4"><Chips label={ta.filter} value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === "all" ? ta.all : ta.st[f] }))} /></div>
          {list.isError ? <Notice tone="error">{t.admin.loadError}</Notice>
            : list.isLoading ? <Spinner />
            : rows.length === 0 ? <Panel><EmptyState icon={<IdCard className="size-8" aria-hidden />}>{ta.empty}</EmptyState></Panel>
            : (
              <Panel>
                <table className="w-full border-collapse">
                  <thead><tr className="border-b"><th className={headCls}>{ta.athlete}</th><th className={headCls}>{ta.data}</th><th className={headCls}>{ta.status}</th><th className={`${headCls} text-right`}>{ta.actions}</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b align-top last:border-0">
                        <td className={`${cellCls} font-medium`}>{who(r)}<span className="block text-xs font-normal text-muted-foreground">{r.email}</span><span className="block text-xs font-normal text-muted-foreground">{fmt(ta.sent, { d: day(r.created_at, lang) })}</span></td>
                        <td className={cellCls}>
                          <span className="block font-medium">{r.full_name}</span>
                          <span className="block text-xs text-muted-foreground">{fmt(ta.born, { d: day(r.date_of_birth, lang), p: r.birth_place })}</span>
                          <span className="block font-mono text-xs">{r.tax_code}</span>
                          <span className="block text-xs text-muted-foreground">{r.address}</span>
                        </td>
                        <td className={cellCls}>
                          {badge(r.status)}
                          {r.card_number && <span className="mt-1 block text-xs">{r.card_number}</span>}
                          {r.reject_reason && <span className="mt-1 block text-xs text-muted-foreground">{r.reject_reason}</span>}
                          {r.handled_at && <span className="mt-1 block text-xs text-muted-foreground">{fmt(ta.handled, { s: ta.st[r.status], d: day(r.handled_at, lang), u: r.handled_by_username ?? "—" })}</span>}
                        </td>
                        <td className={cellCls}>
                          {r.status === "received" && (
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" onClick={() => start(r, "done")} className={cn(actionCls, "text-success")}>{ta.done}</button>
                              <button type="button" onClick={() => start(r, "rejected")} className={cn(actionCls, "text-destructive")}>{ta.reject}</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
        </>
      )}
      <Sheet open={open !== null} onOpenChange={(o) => { if (!o && !save.isPending) close(); }} title={open ? fmt(open.kind === "done" ? ta.doneTitle : ta.rejectTitle, { u: who(open.r) }) : ""}>
        <form className="space-y-4 px-6 pb-2" onSubmit={(e) => { e.preventDefault(); if (!problem && !save.isPending) { setErr(null); save.mutate(); } }}>
          {open?.kind === "done" ? (
            <>
              <FormField id="mr-number" label={ta.cardNumber}><Input id="mr-number" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} maxLength={40} autoComplete="off" /></FormField>
              <FormField id="mr-expiry" label={ta.expiry} note={t.admin.events.optional} hint={ta.expiryHint}><Input id="mr-expiry" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></FormField>
            </>
          ) : (
            <FormField id="mr-reason" label={ta.reason}><Textarea id="mr-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></FormField>
          )}
          {err && <Notice tone="error">{err}</Notice>}
          <button type="submit" disabled={!!problem || save.isPending} className={cn(btnPrimary, "w-full")}>{problem ? ta[problem] : ta.save}</button>
        </form>
      </Sheet>
    </section>
  );
}
