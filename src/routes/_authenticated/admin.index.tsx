import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, PILOT_SPOTS, when } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, EmptyState, PageHead, Spinner } from "@/components/admin/ui";
import { btnOutline, Card, RowLink, Stat } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

// Was a redirect to /admin/users; now the overview from the Figma page «Admin» (Dashboard).
export const Route = createFileRoute("/_authenticated/admin/")({ component: OverviewPage });

function OverviewPage() {
  const { t, lang } = useAppLang();
  const to = t.admin.overview;
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: adminExtra.overview });
  const pilotOpen = useQuery({ queryKey: ["admin", "pilot-open"], queryFn: adminExtra.pilotIsOpen });
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: () => adminService.listEvents() });

  const upcoming = useMemo(() => {
    const now = Date.now();
    return (events.data ?? [])
      .filter((e) => e.status === "published" && new Date(e.starts_at).getTime() > now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 5);
  }, [events.data]);

  const o = overview.data;
  return (
    <>
      <PageHead title={to.title} sub={to.sub} />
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
            <Stat
              to="/admin/pilot"
              label={to.pilot}
              value={o.pilot_confirmed}
              sub={fmt(to.pilotSub, { n: PILOT_SPOTS })}
              badge={pilotOpen.isSuccess && (pilotOpen.data ? <Badge tone="success">{t.admin.pilot.open}</Badge> : <Badge>{t.admin.pilot.closed}</Badge>)}
            />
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
              {upcoming.length === 0 ? (
                <EmptyState>{to.nextEmpty}</EmptyState>
              ) : (
                upcoming.map((e) => (
                  <RowLink
                    key={e.id}
                    to="/admin/events"
                    label={<><span className="font-medium">{e.title}</span><span className="block text-xs text-muted-foreground">{[when(e.starts_at, lang), e.location].filter(Boolean).join(" · ")}</span></>}
                    right={<Badge>{t.disc[e.discipline as "run"] ?? e.discipline}</Badge>}
                  />
                ))
              )}
            </Card>
          </div>

          <Card title={to.quick}>
            <div className="flex flex-wrap gap-3 p-5">
              <Link to="/admin/events" className={btnOutline}>{to.qEvents}</Link>
              <Link to="/admin/pilot" className={btnOutline}>{to.qPilot}</Link>
              <Link to="/admin/documents" className={btnOutline}>{to.qDocs}</Link>
              <Link to="/admin/activity" className={btnOutline}>{to.qLog}</Link>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
