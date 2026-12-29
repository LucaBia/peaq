import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import { adminExtra, day, when } from "@/lib/admin/extra";
import { RACE_TZ } from "@/lib/admin/time";
import { cn } from "@/lib/utils";
import { adminAttention, adminSignups, attentionCount, challengeAttentionCount, quickTargets, type SignupDay } from "@/lib/admin/overview";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";
import { PAYMENTS_PATH } from "@/lib/admin/payments";
import { euros } from "@/lib/app/registration";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, EmptyState, PageHead, Spinner } from "@/components/admin/ui";
import { btnOutline, btnPrimary, Card, RowLink, Stat } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

// Was a redirect to /admin/users; now the overview from the Figma page «Admin» (Dashboard).
export const Route = createFileRoute("/_authenticated/admin/")({ head: () => ({ meta: [{ title: appDict.it.titles.adminOverview }, { name: "robots", content: "noindex" }] }), component: OverviewPage });

function OverviewPage() {
  const { t, lang } = useAppLang();
  const to = t.admin.overview;
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: adminExtra.overview });
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  const counts = useQuery({ queryKey: ["admin", "counts"], queryFn: adminExtra.counts });
  // «Da sistemare» (Figma F0): rules worked out by the database at every opening (docs/sql/25). Until that script is
  // on the database the card falls back to the two counters of the old overview.
  const attention = useQuery({ queryKey: ["admin", "attention"], queryFn: adminAttention.get, retry: false });
  const ta = t.admin.attention;
  // The chart of the last 14 days (docs/sql/40): left out until that script is on the database.
  const signups = useQuery({ queryKey: ["admin", "signups14"], queryFn: adminSignups.last14, retry: false });
  const taken = useMemo(() => new Map((counts.data ?? []).map((c) => [c.event_id, c.confirmed])), [counts.data]);

  const upcoming = useMemo(() => {
    const now = Date.now();
    return (events.data ?? [])
      .filter((e) => e.status === "published" && (e.date_tbd || new Date(e.starts_at).getTime() > now))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 5);
  }, [events.data]);

  const o = overview.data;
  const a = attention.data;
  // Open PEAQ membership requests (docs/sql/31): a key of admin_attention that the older script doesn't give.
  const cards = (a as { membership_requests?: { n: number; oldest: string | null } } | undefined)?.membership_requests;
  // The challenges (docs/sql/55): their lines only while they are open (the database already gives the key).
  const ch = CHALLENGES_OPEN ? a?.challenges : undefined, tch = t.sfide.admin.attention;
  const waiting = a ? attentionCount(a) + (cards && cards.n > 0 ? 1 : 0) + challengeAttentionCount(ch) : 0;
  const eventLine = (l: NonNullable<typeof a>["events"][number]) => {
    const text = { signup_closed: ta.signupClosed, below_min: ta.belowMin, no_start: ta.noStart, results_missing: ta.resultsMissing, results_preview: ta.resultsPreview }[l.kind as "no_start"];
    return text ? fmt(text, { t: l.title, d: day(l.starts_at, lang), n: l.n ?? 0, m: l.of ?? 0 }) : l.title;
  };
  return (
    <>
      {/* Under the title, today's date (in Italy), as in Figma F0. */}
      <PageHead title={to.title} sub={new Date().toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: RACE_TZ })}
        action={<Link to="/admin/events/$eventId" params={{ eventId: "new" }} className={btnPrimary}><Plus className="size-4" aria-hidden />{to.qNew}</Link>} />
      {overview.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : !o ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          {/* In the order of Figma F0: races, athletes signed up, money collected, users; then the unfinished sign-ups. */}
          <div className={a ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-5" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-4"}>
            <Stat to="/admin/events" label={to.events} value={o.events_upcoming} sub={to.eventsSub} />
            <Stat to="/admin/events" label={to.registrations} value={o.registrations_upcoming} sub={to.registrationsSub} />
            {a && <Stat to={PAYMENTS_PATH} label={ta.collected} value={euros(a.collected_month_cents, lang)} sub={ta.collectedSub} />}
            <Stat to="/admin/users" label={to.athletes} value={o.athletes} sub={fmt(to.athletesSub, { n: o.athletes_week })} />
            <Stat to="/admin/users" label={to.incomplete} value={o.signups_incomplete} sub={to.incompleteSub} />
          </div>

          {/* grid-cols-1 (minmax(0, 1fr)): on a phone the column stays as wide as the screen, the long rows get cut instead. */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {a ? (
              <Card title={ta.title} sub={ta.sub}>
                {waiting === 0 ? (
                  <EmptyState icon={<CheckCircle2 className="size-8" aria-hidden />}>{ta.empty}</EmptyState>
                ) : (
                  <>
                    {a.payments_to_refund.n > 0 && <RowLink to={PAYMENTS_PATH} label={fmt(ta.toRefund, { p: euros(a.payments_to_refund.cents, lang) })} right={<Badge tone="danger">{a.payments_to_refund.n}</Badge>} />}
                    {a.events.map((l) => (
                      <Link key={`${l.event_id}-${l.kind}`} to="/admin/events/$eventId" params={{ eventId: l.event_id }} className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-3 text-sm transition-colors last:border-0 hover:bg-muted">
                        <span className="min-w-0">{eventLine(l)}</span>
                        <span className="flex shrink-0 items-center gap-2 text-muted-foreground"><Badge tone={l.kind === "below_min" || l.kind === "no_start" ? "danger" : "warning"}>{t.admin.events.open}</Badge><ArrowRight className="size-4" aria-hidden /></span>
                      </Link>
                    ))}
                    {a.payments_pending.n > 0 && <RowLink to={PAYMENTS_PATH} label={fmt(ta.pending, { p: euros(a.payments_pending.cents, lang) })} right={<Badge tone="warning">{a.payments_pending.n}</Badge>} />}
                    {ch && ch.to_review.n > 0 && <RowLink to="/admin/challenges" label={`${ch.to_review.n === 1 ? tch.toReview1 : fmt(tch.toReviewN, { n: ch.to_review.n })}${ch.to_review.oldest ? ` · ${fmt(tch.oldest, { when: day(ch.to_review.oldest, lang) })}` : ""}`} right={<Badge tone="warning">{ch.to_review.n}</Badge>} />}
                    {ch && ch.disputed > 0 && <RowLink to="/admin/challenges" label={ch.disputed === 1 ? tch.disputed1 : fmt(tch.disputedN, { n: ch.disputed })} right={<Badge tone="danger">{ch.disputed}</Badge>} />}
                    {ch && ch.reports > 0 && <RowLink to="/admin/challenges" label={ch.reports === 1 ? tch.reports1 : fmt(tch.reportsN, { n: ch.reports })} right={<Badge tone="danger">{ch.reports}</Badge>} />}
                    {ch && ch.alerts > 0 && <RowLink to="/admin/challenges" label={ch.alerts === 1 ? tch.alerts1 : fmt(tch.alertsN, { n: ch.alerts })} right={<Badge tone="warning">{ch.alerts}</Badge>} />}
                    {cards && cards.n > 0 && <RowLink to="/admin/documents" label={cards.oldest ? fmt(t.persone31.membershipOldest, { d: day(cards.oldest, lang) }) : t.persone31.membershipOpen} right={<Badge tone="warning">{cards.n}</Badge>} />}
                    {a.documents_pending.n > 0 && <RowLink to="/admin/documents" label={a.documents_pending.oldest ? fmt(ta.docsOldest, { d: day(a.documents_pending.oldest, lang) }) : ta.docs} right={<Badge tone="warning">{a.documents_pending.n}</Badge>} />}
                    {a.reports_athletes > 0 && <RowLink to="/admin/moderation" label={ta.reportsAthletes} right={<Badge tone="danger">{a.reports_athletes}</Badge>} />}
                    {a.reports_lobby > 0 && <RowLink to="/admin/moderation" label={ta.reportsLobby} right={<Badge tone="danger">{a.reports_lobby}</Badge>} />}
                    {a.reports_clubs > 0 && <RowLink to="/admin/clubs" label={ta.reportsClubs} right={<Badge tone="danger">{a.reports_clubs}</Badge>} />}
                    {a.documents_to_delete > 0 && <RowLink to="/admin/documents" label={ta.docsDelete} right={<Badge>{a.documents_to_delete}</Badge>} />}
                  </>
                )}
              </Card>
            ) : (
              <Card title={to.todo}>
                {o.documents_pending === 0 && o.reports_open === 0 ? (
                  <EmptyState icon={<CheckCircle2 className="size-8" aria-hidden />}>{to.todoEmpty}</EmptyState>
                ) : (
                  <>
                    {o.documents_pending > 0 && <RowLink to="/admin/documents" label={to.todoDocs} right={<Badge tone="warning">{o.documents_pending}</Badge>} />}
                    {o.reports_open > 0 && <RowLink to="/admin/moderation" label={to.todoReports} right={<Badge tone="danger">{o.reports_open}</Badge>} />}
                  </>
                )}
              </Card>
            )}

            <Card title={to.next}>
              {/* This card has its own two queries: when one fails it says so instead of showing "no races" or "0 athletes". */}
              {counts.isError && !events.isError && <div className="px-5 pt-4"><Notice tone="error">{t.admin.events.countsError}</Notice></div>}
              {events.isError ? (
                <div className="p-5"><Notice tone="error">{t.admin.loadError}</Notice></div>
              ) : events.isLoading ? (
                <Spinner />
              ) : upcoming.length === 0 ? (
                <EmptyState>{to.nextEmpty}</EmptyState>
              ) : (
                upcoming.map((e) => {
                  // As in Figma F0: places taken out of the places, with a bar (orange once full). The words say it all,
                  // the bar only repeats it: no colour that means something on its own.
                  const n = counts.isSuccess ? taken.get(e.id) ?? 0 : null;
                  const share = n != null && e.capacity ? Math.min(100, Math.round((n / e.capacity) * 100)) : null;
                  return (
                    <Link key={e.id} to="/admin/events/$eventId" params={{ eventId: e.id }} className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-3 text-sm transition-colors last:border-0 hover:bg-muted">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{[e.date_tbd ? t.admin.events.dateTbd : when(e.starts_at, lang), e.location].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
                        <span className="flex flex-col items-end gap-1.5">
                          <span className="whitespace-nowrap tabular-nums text-foreground">{fmt(to.athletesN, { n: `${n ?? "—"}${e.capacity != null ? ` / ${e.capacity}` : ""}` })}</span>
                          {share != null && <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden><span className={cn("block h-full rounded-full", share >= 100 ? "bg-amber-500" : "bg-primary")} style={{ width: `${share}%` }} /></span>}
                        </span>
                        <ArrowRight className="size-4" aria-hidden />
                      </span>
                    </Link>
                  );
                })
              )}
            </Card>
          </div>

          {signups.isSuccess && (
            <Card title={to.chart} sub={to.chartSub}>
              <SignupChart days={signups.data} lang={lang} />
            </Card>
          )}

          <Card title={to.quick}>
            <div className="flex flex-wrap gap-3 p-5">
              {(() => {
                const q = quickTargets(a, events.data ?? []);
                const off = "inline-flex min-h-11 items-center rounded-full border border-input bg-muted px-5 text-base text-muted-foreground";
                return <>
                  {q.results ? <Link to="/admin/events/$eventId" params={{ eventId: q.results }} className={btnOutline}>{to.qResults}</Link> : <span aria-disabled="true" className={off}>{to.qResultsNone}</span>}
                  {q.raceDay ? <Link to="/admin/raceday/$eventId" params={{ eventId: q.raceDay }} className={btnOutline}>{to.qRaceDay}</Link> : <span aria-disabled="true" className={off}>{to.qRaceDayNone}</span>}
                  {a && (q.toRefund > 0 ? <Link to={PAYMENTS_PATH} className={btnOutline}>{fmt(to.qRefundN, { n: q.toRefund })}</Link> : <span aria-disabled="true" className={off}>{to.qRefundNone}</span>)}
                </>;
              })()}
              <Link to="/admin/events" className={btnOutline}>{to.qEvents}</Link>
              <Link to="/admin/users" className={btnOutline}>{to.qUsers}</Link>
              <Link to="/admin/documents" className={btnOutline}>{to.qDocs}</Link>
              <Link to={PAYMENTS_PATH} className={btnOutline}>{ta.qPayments}</Link>
              <Link to="/admin/notifications" className={btnOutline}>{t.admin.notify.title}</Link>
              <Link to="/admin/activity" className={btnOutline}>{to.qLog}</Link>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

/**
 * Signups of the last 14 days as columns (Figma F0): the number sits above each column, so no value is told by height
 * alone; the same numbers are in a table for screen readers.
 */
function SignupChart({ days, lang }: { days: SignupDay[]; lang: string }) {
  const { t } = useAppLang();
  const to = t.admin.overview;
  const total = days.reduce((s, d) => s + d.n, 0);
  const max = Math.max(1, ...days.map((d) => d.n));
  const label = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="p-5">
      <p className="mb-4 text-sm font-medium tabular-nums">{total === 0 ? to.chartEmpty : fmt(to.chartTotal, { n: total })}</p>
      <div aria-hidden className="flex h-32 items-end gap-1.5">
        {days.map((d) => (
          <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <span className="mb-1 text-center text-[11px] tabular-nums text-muted-foreground">{d.n}</span>
            <span className="block w-full rounded-t bg-primary" style={{ height: `${d.n === 0 ? 2 : Math.max(4, Math.round((d.n / max) * 100))}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>{days[0] ? label(days[0].day) : ""}</span><span>{days.length > 0 ? label(days[days.length - 1]!.day) : ""}</span></div>
      <table className="sr-only"><tbody>{days.map((d) => <tr key={d.day}><td>{fmt(to.chartDay, { d: label(d.day), n: d.n })}</td></tr>)}</tbody></table>
    </div>
  );
}
