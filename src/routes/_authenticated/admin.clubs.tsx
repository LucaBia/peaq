import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { Download, Flag } from "lucide-react";
import { adminClubs, clubsCsv, filterClubs, type ClubFilter } from "@/lib/admin/clubs";
import { day } from "@/lib/admin/extra";
import { thousands } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { AdminSearch, Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { btnOutline, Chips } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/clubs")({ head: () => ({ meta: [{ title: appDict.it.titles.adminClubs }, { name: "robots", content: "noindex" }] }), component: ClubsPage });

/** Clubs (Figma F19): every club with captain, members, score and state; filters by sport, under the minimum, reported, not active. */
function ClubsPage() {
  const { t, lang } = useAppLang();
  const ta = t.club.admin;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ClubFilter>("all");
  const clubs = useQuery({ queryKey: ["admin", "clubs"], queryFn: adminClubs.list });
  const all = useMemo(() => clubs.data ?? [], [clubs.data]);
  const min = 3;
  const rows = useMemo(() => filterClubs(all, filter, q, min), [all, filter, q]);
  const count = (f: ClubFilter) => filterClubs(all, f, "", min).length;

  function download() {
    const csv = clubsCsv(rows, { sport: (s) => ta.sport[s], entry: (e) => t.club.entry[e], status: (s) => ta.st[s] });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "club.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHead title={ta.title} sub={all.length === 1 ? ta.sub1 : fmt(ta.subN, { n: all.length })}
        action={<div className="flex flex-wrap items-center gap-2"><AdminSearch value={q} onChange={setQ} placeholder={ta.search} /><button type="button" onClick={download} disabled={rows.length === 0} className={btnOutline}><Download className="size-4" aria-hidden />{ta.csv}</button></div>} />
      <div className="mb-4">
        <Chips label={ta.filter} value={filter} onChange={setFilter} options={[
          { value: "all", label: ta.fAll }, { value: "run", label: ta.fRun }, { value: "bike", label: ta.fBike },
          { value: "under", label: fmt(ta.fUnder, { n: min, c: count("under") }) }, { value: "reported", label: fmt(ta.fReported, { c: count("reported") }) }, { value: "closed", label: fmt(ta.fClosed, { c: count("closed") }) },
        ]} />
      </div>
      {clubs.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : clubs.isLoading ? <Spinner /> : rows.length === 0 ? (
        <Panel><EmptyState icon={<Flag className="size-8" aria-hidden />}>{all.length === 0 ? ta.empty : ta.emptyFilter}</EmptyState></Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{ta.cClub}</th><th className={headCls}>{ta.cCity}</th><th className={headCls}>{ta.cSport}</th><th className={headCls}>{ta.cCaptain}</th>
                <th className={headCls}>{ta.cMembers}</th><th className={headCls}>{ta.cScore}</th><th className={headCls}>{ta.cEntry}</th><th className={headCls}>{ta.cCreated}</th><th className={headCls}>{ta.cStatus}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.club_id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium`}><Link to="/admin/clubs/$clubId" params={{ clubId: c.club_id }} className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-primary">{c.name}</Link></td>
                  <td className={cellCls}>{c.city ?? "—"}</td>
                  <td className={cellCls}>{ta.sport[c.sport]}</td>
                  <td className={cellCls}>{c.captain_username ?? "—"}</td>
                  <td className={`${cellCls} tabular-nums`}>{c.members}</td>
                  <td className={`${cellCls} tabular-nums`}>{c.score != null ? thousands(c.score, lang) : "—"}</td>
                  <td className={cellCls}>{t.club.entry[c.entry_mode]}</td>
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{day(c.created_at, lang)}</td>
                  <td className={cellCls}>
                    <span className="flex flex-wrap gap-1">
                      {c.status !== "active" ? <Badge tone={c.status === "hidden" ? "warning" : "neutral"}>{ta.st[c.status]}</Badge>
                        : c.members < min ? <Badge tone="warning">{fmt(ta.under, { n: min })}</Badge> : <Badge tone="success">{ta.st.active}</Badge>}
                      {c.open_reports > 0 && <Badge tone="danger">{c.open_reports === 1 ? ta.reports1 : fmt(ta.reportsN, { n: c.open_reports })}</Badge>}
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
