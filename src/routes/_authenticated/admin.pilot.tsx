import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Flag } from "lucide-react";
import { adminExtra, PILOT_SPOTS, pilotCsv, when } from "@/lib/admin/extra";
import { PILOT_STARTS } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { btnOutline, btnPrimary, LeagueChip } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/pilot")({ component: PilotPage });

/** The pilot race: who confirmed, with which start, and the switch that opens confirmations in the app. */
function PilotPage() {
  const { t, lang } = useAppLang();
  const tp = t.admin.pilot;
  const qc = useQueryClient();
  const [err, setErr] = useState(false);
  const list = useQuery({ queryKey: ["admin", "pilot"], queryFn: adminExtra.pilotConfirmations });
  const open = useQuery({ queryKey: ["admin", "pilot-open"], queryFn: adminExtra.pilotIsOpen });
  const toggle = useMutation({
    mutationFn: (next: boolean) => adminExtra.setPilotOpen(next),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "pilot-open"] }); qc.invalidateQueries({ queryKey: ["pilot-open"] }); },
    onError: () => setErr(true),
  });

  const rows = list.data ?? [];
  function download() {
    const url = URL.createObjectURL(new Blob([pilotCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "gara-pilota-conferme.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHead
        title={tp.title}
        sub={tp.sub}
        action={rows.length > 0 && <button type="button" onClick={download} className={btnOutline}><Download className="size-4" aria-hidden />{tp.csv}</button>}
      />
      {err && <div className="mb-4"><Notice tone="error">{t.admin.loadError}</Notice></div>}

      <div className="mb-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border bg-background p-5">
          {open.isError ? (
            <Notice tone="error">{t.admin.loadError}</Notice>
          ) : !open.isSuccess ? (
            <span className="text-sm text-muted-foreground">…</span>
          ) : (
            <>
              <div className="min-w-0">
                <Badge tone={open.data ? "success" : "neutral"}>{open.data ? tp.open : tp.closed}</Badge>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">{open.data ? tp.openSub : tp.closedSub}</p>
              </div>
              <button
                type="button"
                disabled={toggle.isPending}
                onClick={() => { setErr(false); if (confirm(open.data ? tp.closeConfirm : tp.openConfirm)) toggle.mutate(!open.data); }}
                className={open.data ? btnOutline : btnPrimary}
              >
                {open.data ? tp.doClose : tp.doOpen}
              </button>
            </>
          )}
        </div>
        <div className="rounded-[14px] border bg-background p-5">
          <p className="text-4xl font-bold tabular-nums leading-none">{rows.length}<span className="text-lg text-muted-foreground"> / {PILOT_SPOTS}</span></p>
          <p className="mt-2 text-xs text-muted-foreground">{fmt(tp.spots, { n: rows.length, t: PILOT_SPOTS })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PILOT_STARTS.map((s) => (
              <LeagueChip key={s} league={s}>{t.leagues[s]} · {rows.filter((r) => r.start_league === s).length}</LeagueChip>
            ))}
          </div>
        </div>
      </div>

      {list.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : list.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={<Flag className="size-8" aria-hidden />}>{tp.empty}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{tp.bib}</th>
                <th className={headCls}>{tp.user}</th>
                <th className={headCls}>{tp.email}</th>
                <th className={headCls}>{tp.start}</th>
                <th className={headCls}>{tp.when}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.user_id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium tabular-nums`}>{c.bib_number ?? "—"}</td>
                  <td className={`${cellCls} font-medium`}>{c.username ?? "—"}</td>
                  <td className={cellCls}>{c.email}</td>
                  <td className={cellCls}><LeagueChip league={c.start_league}>{t.leagues[c.start_league]}</LeagueChip></td>
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{when(c.confirmed_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
