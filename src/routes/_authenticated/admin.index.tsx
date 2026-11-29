import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import { adminExtra, signupIsOpen, when } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, EmptyState, PageHead, Spinner } from "@/components/admin/ui";
import { btnOutline, btnPrimary, Card, RowLink, Stat } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

// Was a redirect to /admin/users; now the overview from the Figma page «Admin» (Dashboard).
export const Route = createFileRoute("/_authenticated/admin/")({ component: OverviewPage });

function OverviewPage() {
  const { t, lang } = useAppLang();
  const to = t.admin.overview;
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: adminExtra.overview });
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  const counts = useQuery({ queryKey: ["admin", "counts"], queryFn: adminExtra.counts });
  const taken = useMemo(() => new Map((counts.data ?? []).map((c) => [c.event_id, c.confirmed])), [counts.data]);

  const upcoming = useMemo(() => {
    const now = Date.now();
    return (events.data ?? [])
      .filter((e) => e.status === "published" && (e.date_tbd || new Date(e.starts_at).getTime() > now))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 5);
  }, [events.data]);

  const o = overview.data;
  return (
    <>
      <PageHead title={to.title} sub={to.sub} action={<Link to="/admin/events/$eventId" params={{ eventId: "new" }} className={btnPrimary}><Plus className="size-4" aria-hidden />{to.qNew}</Link>} />
      {overview.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : !o ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat to="/admin/users" label={to.athletes} value={o.athletes} sub={fmt(to.athletesSub, { n: o.athletes_week })} />
            <Stat to="/admin/users" label={to.incomplete} value={o.signups_incomplete} sub={to.incompleteSub} />
            <Stat to="/admin/events" label={to.events} value={o.events_upcoming} sub={to.eventsSub} />
            <Stat to="/admin/events" label={to.registrations} value={o.registrations_upcoming} sub={to.registrationsSub} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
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
                upcoming.map((e) => (
                  <Link key={e.id} to="/admin/events/$eventId" params={{ eventId: e.id }} className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-3 text-sm transition-colors last:border-0 hover:bg-muted">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[e.date_tbd ? t.admin.events.dateTbd : when(e.starts_at, lang), e.location].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                      <Badge tone={signupIsOpen(e) ? "success" : "neutral"}>{fmt(to.athletesN, { n: `${counts.isSuccess ? taken.get(e.id) ?? 0 : "—"}${e.capacity != null ? `/${e.capacity}` : ""}` })}</Badge>
                      <ArrowRight className="size-4" aria-hidden />
                    </span>
                  </Link>
                ))
              )}
            </Card>
          </div>

          <Card title={to.quick}>
            <div className="flex flex-wrap gap-3 p-5">
              <Link to="/admin/events" className={btnOutline}>{to.qEvents}</Link>
              <Link to="/admin/users" className={btnOutline}>{to.qUsers}</Link>
              <Link to="/admin/documents" className={btnOutline}>{to.qDocs}</Link>
              <Link to="/admin/activity" className={btnOutline}>{to.qLog}</Link>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
