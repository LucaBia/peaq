import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { errorCode, registrationStatus, when } from "@/lib/admin/extra";
import { adminPayments, filterPayments, paymentActions, paymentTotals, PAYMENT_STATUSES, type Payment, type PaymentAction, type PaymentStatus } from "@/lib/admin/payments";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { euros } from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { Notice, Sheet } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnPrimary, Chips, Stat } from "./extra";
import { FormField, Input } from "./form";
import { AdminSearch, Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";

type Filter = "all" | PaymentStatus;
const TONE = { pending: "warning", paid: "success", to_refund: "danger", refunded: "neutral", failed: "neutral" } as const;

/**
 * Payments (Figma «Admin» F9): the totals, the list with its filters, and the three things an admin marks by hand:
 * arrived, not arrived (the spot goes back), refunded. All of them, or those of one race (`eventId`, the «Pagamenti»
 * section of a race). The money never moves from here: the athlete pays on the external page of the race.
 */
export function PaymentsPanel({ eventId, initialQuery }: { eventId?: string | undefined; initialQuery?: string | undefined }) {
  const { t, lang } = useAppLang();
  const tp = t.admin.payments;
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState(initialQuery ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [paying, setPaying] = useState<Payment | null>(null);
  const list = useQuery({ queryKey: ["admin", "payments", eventId ?? "all"], queryFn: () => adminPayments.list(eventId) });
  // A payment marked changes the registration too (confirmed, or expired with the spot offered to the waiting list).
  const refresh = () => Promise.all([["admin", "payments"], ["admin", "registrations"], ["admin", "counts"], ["admin", "overview"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const mark = useMutation({
    mutationFn: (v: { id: string; status: PaymentAction; method?: string | undefined }) => adminPayments.set(v.id, v.status, v.method),
    onSuccess: () => { setPaying(null); return refresh(); },
    // "invalid_status": someone else marked it meanwhile, or the athlete cancelled. The list is read again with the message.
    onError: (e) => { const c = errorCode(e); setErr(/invalid_status/.test(c) ? tp.errStale : /not_found/.test(c) ? tp.errNotFound : t.admin.saveError); setPaying(null); return refresh(); },
  });

  const all = useMemo(() => list.data ?? [], [list.data]);
  const totals = paymentTotals(all);
  const rows = useMemo(() => filterPayments(all, filter, q), [all, filter, q]);
  const status = { pending: tp.stPending, paid: tp.stPaid, to_refund: tp.stToRefund, refunded: tp.stRefunded, failed: tp.stFailed };
  const filterLabel = { pending: tp.fPending, paid: tp.fPaid, to_refund: tp.fToRefund, refunded: tp.fRefunded, failed: tp.fFailed };
  const count = (s: PaymentStatus) => all.filter((p) => p.status === s).length;
  const who = (p: Payment) => p.username ?? tp.deleted;
  const texts = (p: Payment) => ({ p: euros(p.amount_cents, lang), u: who(p), e: p.event_title ?? tp.noEvent });
  function act(p: Payment, action: PaymentAction) {
    setErr(null);
    if (action === "paid") return setPaying(p);
    void askConfirm(fmt(action === "failed" ? tp.failedConfirm : tp.refundedConfirm, texts(p)), { danger: action === "failed" }).then((ok) => { if (ok) mark.mutate({ id: p.id, status: action }); });
  }
  const actionLabel = { paid: tp.markPaid, failed: tp.markFailed, refunded: tp.markRefunded };

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={tp.collected} value={euros(totals.collected.cents, lang)} sub={fmt(tp.collectedSub, { n: totals.collected.n })} />
        <Stat label={tp.pending} value={euros(totals.pending.cents, lang)} sub={fmt(tp.pendingSub, { n: totals.pending.n })} />
        <Stat label={tp.toRefund} value={<span className={cn(totals.toRefund.n > 0 && "text-destructive")}>{euros(totals.toRefund.cents, lang)}</span>} sub={fmt(tp.toRefundSub, { n: totals.toRefund.n })} />
        <Stat label={tp.refunded} value={euros(totals.refunded.cents, lang)} sub={fmt(tp.refundedSub, { n: totals.refunded.n })} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Chips label={tp.filter} value={filter} onChange={setFilter}
          options={[{ value: "all" as Filter, label: tp.fAll }, ...PAYMENT_STATUSES.map((s) => ({ value: s as Filter, label: count(s) > 0 && s !== "paid" ? `${filterLabel[s]} (${count(s)})` : filterLabel[s] }))]} />
        <AdminSearch value={q} onChange={setQ} placeholder={tp.search} />
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      {list.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : list.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel><EmptyState icon={<CreditCard className="size-8" aria-hidden />}>{all.length === 0 ? tp.empty : tp.noMatch}</EmptyState></Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{tp.date}</th>
                <th className={headCls}>{tp.athlete}</th>
                {!eventId && <th className={headCls}>{tp.event}</th>}
                <th className={`${headCls} text-right`}>{tp.amount}</th>
                <th className={headCls}>{tp.method}</th>
                <th className={headCls}>{tp.status}</th>
                <th className={`${headCls} text-right`}>{tp.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{when(p.created_at, lang)}</td>
                  <td className={cellCls}>
                    <span className={cn("font-medium", !p.username && "italic text-muted-foreground")}>{who(p)}</span>
                    {p.bib_number != null && <span className="ml-2 tabular-nums text-muted-foreground">#{p.bib_number}</span>}
                    {p.email && <span className="block text-xs text-muted-foreground">{p.email}</span>}
                  </td>
                  {!eventId && (
                    <td className={cellCls}>
                      {p.event_id && p.event_title
                        ? <Link to="/admin/events/$eventId" params={{ eventId: p.event_id }} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">{p.event_title}</Link>
                        : <span className="italic text-muted-foreground">{tp.noEvent}</span>}
                    </td>
                  )}
                  <td className={`${cellCls} whitespace-nowrap text-right font-medium tabular-nums`}>{euros(p.amount_cents, lang)}</td>
                  <td className={cellCls}>{p.method_label ?? "—"}</td>
                  <td className={cellCls}>
                    <Badge tone={TONE[p.status as PaymentStatus] ?? "neutral"}>{status[p.status as PaymentStatus] ?? p.status}</Badge>
                    {p.registration_status && <span className="mt-1 block text-xs text-muted-foreground">{fmt(tp.registration, { s: registrationStatus(p.registration_status, t.admin.roster) })}</span>}
                  </td>
                  <td className={cellCls}>
                    <div className="flex justify-end gap-1">
                      {paymentActions(p.status, p.registration_status).map((a) => (
                        <button key={a} type="button" disabled={mark.isPending} onClick={() => act(p, a)} className={cn(actionCls, a === "failed" ? "text-destructive" : "text-primary")}>{a === "paid" && p.status === "failed" ? tp.markLate : actionLabel[a]}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{tp.note}</p>

      <MarkPaid payment={paying} busy={mark.isPending} texts={paying ? texts(paying) : null} onClose={() => setPaying(null)}
        onPaid={(method) => { if (paying) mark.mutate({ id: paying.id, status: "paid", method }); }} />
    </>
  );
}

/**
 * Sheet to mark a payment as arrived, with how it was paid (a free label, optional); `payment` null keeps it closed.
 * The sheet is the confirmation: a second dialog on top of an open sheet can't be used (the sheet hides what is outside it).
 */
function MarkPaid({ payment, busy, texts, onClose, onPaid }: { payment: Payment | null; busy: boolean; texts: { p: string; u: string; e: string } | null; onClose: () => void; onPaid: (method: string) => void }) {
  const { t } = useAppLang();
  const tp = t.admin.payments;
  const [method, setMethod] = useState("");
  function close() { setMethod(""); onClose(); }
  // A payment marked «non arrivato» that arrives after all: the registration is closed, the money goes to refund (docs/sql/44).
  const late = payment?.status === "failed";
  return (
    <Sheet open={payment !== null} onOpenChange={(o) => { if (!o) close(); }} title={late ? tp.lateTitle : tp.paidTitle}>
      <form className="space-y-4 px-6 pb-2" onSubmit={(e) => {
        e.preventDefault();
        if (!texts || busy) return;
        onPaid(method); setMethod("");
      }}>
        <p className="text-sm text-muted-foreground">{texts ? fmt(late ? tp.lateBody : tp.paidBody, texts) : ""}</p>
        <FormField id="pay-method" label={tp.methodLabel} note={t.admin.events.optional} hint={tp.methodHint}>
          <Input id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)} maxLength={60} autoComplete="off" />
        </FormField>
        <button type="submit" disabled={busy} className={cn(btnPrimary, "w-full")}>{late ? tp.lateCta : tp.paidCta}</button>
      </form>
    </Sheet>
  );
}
