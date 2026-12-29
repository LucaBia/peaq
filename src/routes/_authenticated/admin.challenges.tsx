import { useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Swords } from "lucide-react";
import { ADMIN_CHALLENGE_FILTERS, adminChallenges, type AdminChallengeFilter } from "@/lib/admin/challenges";
import { day, when } from "@/lib/admin/extra";
import { CHALLENGES_OPEN, RULES_V5 } from "@/lib/app/challenges";
import { appDict, fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { Card, Chips } from "@/components/admin/extra";
import { adminStateTone, AlertLines, alertsSub } from "@/components/admin/Challenges";
import { Notice } from "@/components/app/ui";

/**
 * Sfide in the admin panel (docs/01 «Sfide tra atleti», docs/sql/55): the challenges to approve first (also in «Da
 * sistemare»), then those coming up, the results (order to confirm, «Non è giusto»), the refused, the past ones. On top,
 * the alerts when the same people always let the same person win. Only while the challenges are open.
 */
export const Route = createFileRoute("/_authenticated/admin/challenges")({
  beforeLoad: () => { if (!CHALLENGES_OPEN) throw redirect({ to: "/admin" }); },
  head: () => ({ meta: [{ title: appDict.it.sfide.titles.admin }, { name: "robots", content: "noindex" }] }),
  component: ChallengesPage,
});

function ChallengesPage() {
  const { t, lang } = useAppLang();
  const ta = t.sfide.admin;
  const [filter, setFilter] = useState<AdminChallengeFilter>("to_review");
  const list = useQuery({ queryKey: ["admin", "challenges", filter], queryFn: () => adminChallenges.list(filter) });
  const alerts = useQuery({ queryKey: ["admin", "challenges", "alerts"], queryFn: adminChallenges.alerts, retry: false });
  const rows = list.data ?? [];

  return (
    <>
      <PageHead title={ta.title} {...(list.data ? { sub: rows.length === 1 ? ta.sub1 : fmt(ta.subN, { n: rows.length }) } : {})} />
      {(alerts.data ?? []).length > 0 && (
        <div className="mb-4"><Card title={ta.alerts} sub={alertsSub(ta.alertsSub)}><AlertLines alerts={alerts.data!} /></Card></div>
      )}
      <div className="mb-4">
        <Chips label={ta.filter} value={filter} onChange={setFilter} options={ADMIN_CHALLENGE_FILTERS.map((f) => ({ value: f, label: ta.f[f] }))} />
      </div>
      {list.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : list.isLoading ? <Spinner /> : rows.length === 0 ? (
        <Panel><EmptyState icon={<Swords className="size-8" aria-hidden />}>{ta.empty}</EmptyState></Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{ta.c.challenge}</th><th className={headCls}>{ta.c.kind}</th><th className={headCls}>{ta.c.when}</th><th className={headCls}>{ta.c.creator}</th>
                <th className={headCls}>{ta.c.places}</th><th className={headCls}>{ta.c.sent}</th><th className={headCls}>{ta.c.status}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium`}>
                    <Link to="/admin/challenges/$challengeId" params={{ challengeId: c.id }} className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-primary">{c.title}</Link>
                    <span className="block text-xs font-normal text-muted-foreground">{[c.city, c.meeting_place].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className={cellCls}>{t.sfide.kind[c.kind]}</td>
                  <td className={`${cellCls} whitespace-nowrap`}>{when(c.starts_at, lang)}</td>
                  <td className={cellCls}>
                    {c.creator.username ?? "—"}{c.creator.bib_number != null && <span className="text-muted-foreground"> #{c.creator.bib_number}</span>}
                    {c.creator.suspended && <span className="ml-1"><Badge tone="danger">{ta.suspended}</Badge></span>}
                  </td>
                  <td className={`${cellCls} tabular-nums`}>{c.accepted}/{c.places}</td>
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{day(c.sent_at, lang)}</td>
                  <td className={cellCls}>
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={adminStateTone(c.status)}>{t.sfide.state[c.status]}</Badge>
                      {c.revision > 1 && <Badge>{fmt(ta.version, { n: c.revision })}</Badge>}
                      {c.rejections > 0 && <Badge tone="warning">{fmt(ta.rejections, { n: c.rejections, max: RULES_V5.max_rejections })}</Badge>}
                      {c.reports > 0 && <Badge tone="danger">{c.reports === 1 ? ta.reports1 : fmt(ta.reportsN, { n: c.reports })}</Badge>}
                      {c.disputes > 0 && <Badge tone="danger">{ta.disputes}</Badge>}
                    </span>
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
