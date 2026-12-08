import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search } from "lucide-react";
import { z } from "zod";
import { day, when } from "@/lib/admin/extra";
import { PAYMENTS_PATH } from "@/lib/admin/payments";
import { adminPeople, searchable, SEARCH_LIMIT, type SearchAthlete } from "@/lib/admin/people";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { euros } from "@/lib/app/registration";
import { Badge, EmptyState, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { AthleteSheet } from "@/components/admin/AthleteSheet";
import { BibSheet, btnPrimary, Card, EventStatusBadge } from "@/components/admin/extra";
import { fieldCls } from "@/components/admin/form";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/search")({ head: () => ({ meta: [{ title: appDict.it.titles.adminSearch }, { name: "robots", content: "noindex" }] }), validateSearch: z.object({ q: z.string().max(80).optional() }), component: SearchPage });

const rowCls = "flex min-h-13 w-full items-center justify-between gap-3 border-b px-5 py-3 text-left text-sm transition-colors last:border-0 hover:bg-muted";

/**
 * One search over athletes, races and payments (Figma «Admin» F17), answered by `admin_search` (docs/sql/25).
 * The text searched lives in the address, so a search can be reloaded or sent to a colleague. Saved views,
 * registrations and lobby messages of the Figma screen are not here.
 */
function SearchPage() {
  const { t, lang } = useAppLang();
  const ts = t.admin.search, tp = t.admin.payments;
  const navigate = useNavigate();
  const q = (Route.useSearch().q ?? "").trim();
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const [cardOf, setCardOf] = useState<string | null>(null);
  const [bibOf, setBibOf] = useState<SearchAthlete | null>(null);
  const ok = searchable(q);
  const res = useQuery({ queryKey: ["admin", "search", q], queryFn: () => adminPeople.search(q), enabled: ok });
  const r = res.data;
  const total = r ? r.athletes.length + r.events.length + r.payments.length : 0;
  const payStatus: Record<string, string> = { pending: tp.stPending, paid: tp.stPaid, to_refund: tp.stToRefund, refunded: tp.stRefunded, failed: tp.stFailed };
  const group = (title: string, n: number, children: ReactNode) => <Card title={`${title} · ${n}`}>{n === 0 ? <p className="px-5 py-4 text-sm text-muted-foreground">{ts.noneIn}</p> : children}</Card>;

  return (
    <>
      <PageHead title={ts.title} />
      <form role="search" className="mb-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void navigate({ to: "/admin/search", search: text.trim() ? { q: text.trim() } : {} }); }}>
        <input value={text} onChange={(e) => setText(e.target.value.slice(0, 80))} placeholder={ts.placeholder} aria-label={ts.placeholder} autoFocus type="search" className={`${fieldCls} h-12 max-w-xl flex-1 rounded-full px-5 text-base`} />
        <button type="submit" className={btnPrimary}><Search className="size-4" aria-hidden />{ts.submit}</button>
      </form>
      <p className="mb-6 max-w-3xl text-xs text-muted-foreground">{ts.hint}</p>

      {!q ? null : !ok ? <Notice>{ts.short}</Notice> : res.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : !r ? <Spinner /> : total === 0 ? (
        <Panel><EmptyState icon={<Search className="size-8" aria-hidden />}>{fmt(ts.none, { q })}</EmptyState></Panel>
      ) : (
        <div className="space-y-6">
          {group(ts.athletes, r.athletes.length, r.athletes.map((a) => (
            <button key={a.user_id} type="button" onClick={() => setCardOf(a.user_id)} className={rowCls}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{a.username ?? "—"}{a.bib_number != null && <span className="ml-2 font-normal tabular-nums text-muted-foreground">#{a.bib_number}</span>}</span>
                <span className="block truncate text-xs text-muted-foreground">{[[a.first_name, a.last_name].filter(Boolean).join(" "), a.email, a.city, a.onboarded ? null : ts.notOnboarded].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-primary">{ts.open}<ArrowRight className="size-4" aria-hidden /></span>
            </button>
          )))}
          {group(ts.events, r.events.length, r.events.map((e) => (
            <Link key={e.event_id} to="/admin/events/$eventId" params={{ eventId: e.event_id }} className={rowCls}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{e.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{[e.date_tbd ? t.admin.events.dateTbd : when(e.starts_at, lang), e.location].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-primary"><EventStatusBadge status={e.status} /><ArrowRight className="size-4" aria-hidden /></span>
            </Link>
          )))}
          {group(ts.payments, r.payments.length, r.payments.map((p) => (
            <Link key={p.id} to={PAYMENTS_PATH} search={p.username ? { q: p.username } : {}} className={rowCls}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.username ?? ts.deleted} · {p.event_title ?? ts.noEvent}</span>
                <span className="block truncate text-xs text-muted-foreground">{[euros(p.amount_cents, lang), day(p.created_at, lang), p.method_label].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-primary"><Badge tone={p.status === "to_refund" ? "danger" : p.status === "pending" ? "warning" : p.status === "paid" ? "success" : "neutral"}>{payStatus[p.status] ?? p.status}</Badge><ArrowRight className="size-4" aria-hidden /></span>
            </Link>
          )))}
          <p className="text-xs text-muted-foreground">{fmt(ts.limit, { n: SEARCH_LIMIT })}</p>
        </div>
      )}
      <AthleteSheet userId={cardOf} onClose={() => setCardOf(null)} onChangeBib={() => { const a = r?.athletes.find((x) => x.user_id === cardOf); setCardOf(null); if (a) setBibOf(a); }} />
      <BibSheet athlete={bibOf} onClose={() => setBibOf(null)} />
    </>
  );
}
