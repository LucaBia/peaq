import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { adminExtra, type Activity, when } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { AdminSearch, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/activity")({ head: () => ({ meta: [{ title: appDict.it.titles.adminActivity }, { name: "robots", content: "noindex" }] }), component: ActivityPage });

const LIMIT = 200;
const details = (d: Activity["details"]) =>
  Object.entries(d ?? {}).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ");

/** What the database functions wrote in `activity_log` (docs/sql/01): read-only, newest first. */
function ActivityPage() {
  const { t, lang } = useAppLang();
  const ta = t.admin.activity;
  const [q, setQ] = useState("");
  const log = useQuery({ queryKey: ["admin", "activity"], queryFn: () => adminExtra.activity(LIMIT) });
  const names: Record<string, string> = ta.actions;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = log.data ?? [];
    if (!s) return list;
    return list.filter((r) => [r.actor_username, r.target_username, r.action, names[r.action]].some((v) => (v ?? "").toLowerCase().includes(s)));
  }, [log.data, q, names]);

  return (
    <>
      <PageHead title={ta.title} sub={fmt(ta.sub, { n: LIMIT })} action={<AdminSearch value={q} onChange={setQ} placeholder={ta.search} />} />
      {log.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : log.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={<ScrollText className="size-8" aria-hidden />}>{q.trim() ? ta.noMatch : ta.empty}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{ta.when}</th>
                <th className={headCls}>{ta.who}</th>
                <th className={headCls}>{ta.action}</th>
                <th className={headCls}>{ta.target}</th>
                <th className={headCls}>{ta.details}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{when(r.created_at, lang)}</td>
                  <td className={`${cellCls} font-medium`}>{r.actor_username ?? <span className="font-normal text-muted-foreground">{ta.system}</span>}</td>
                  <td className={cellCls}>{names[r.action] ?? r.action}</td>
                  <td className={cellCls}>{r.target_username ?? "—"}</td>
                  <td className={`${cellCls} text-xs text-muted-foreground`}>{details(r.details) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
