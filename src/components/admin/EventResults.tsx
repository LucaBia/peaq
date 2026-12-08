import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trophy, Upload } from "lucide-react";
import { adminResults, type Outcome, type ResultInput, type ResultRow } from "@/lib/admin/results";
import { errorCode, type AdminEvent } from "@/lib/admin/extra";
import { placeIssues } from "@/lib/admin/places";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";
import { askConfirm } from "./confirm";
import { btnOutline, btnPrimary, LeagueChip } from "./extra";
import { Toggle } from "./form";
import { ResultsImport } from "./ResultsImport";
import { ResultsCorrections } from "./ResultsCorrections";

/** What the admin is typing for one athlete (strings, as in the inputs). */
type Draft = { status: Outcome | ""; place: string; lap: string };
const fromRow = (r: ResultRow): Draft => ({ status: r.status ?? "", place: r.entered_place != null ? String(r.entered_place) : "", lap: r.eliminated_lap != null ? String(r.eliminated_lap) : "" });
const whole = (s: string) => (/^\d{1,3}$/.test(s.trim()) && Number(s) > 0 ? Number(s) : null);
const control = "h-11 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-foreground disabled:opacity-60";

/**
 * Results of a race: for each athlete in the race the outcome and the place (or, in an elimination race, the lap they
 * went out on or the podium place). «Salva e calcola» shows what would happen to rating, league, XP and Stage;
 * «Pubblica» writes it. The numbers come from the database (docs/sql/11), the same function for preview and publication.
 */
export function EventResults({ event }: { event: AdminEvent }) {
  const { t } = useAppLang();
  const tr = t.admin.results;
  const qc = useQueryClient();
  const elimination = event.format === "elimination";
  const choose = event.signup_mode === "choose_league";
  // For a race where athletes picked their league, the first rating follows that choice unless the admin turns it off.
  const [fromLeague, setFromLeague] = useState(choose);
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const [err, setErr] = useState<string | null>(null);
  // Results from a CSV file (ResultsImport): the file only fills `edits`, exactly as if the admin had typed them.
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  // Can the publication be undone, and what was done so far (docs/sql/25). Without it the page works as before.
  const log = useQuery({ queryKey: ["admin", "results", event.id, "history"], queryFn: () => adminResults.history(event.id), retry: false });
  const list = useQuery({ queryKey: ["admin", "results", event.id, fromLeague], queryFn: () => adminResults.list(event.id, fromLeague) });
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const published = rows.some((r) => r.published);
  const draftOf = (r: ResultRow) => edits[r.user_id] ?? fromRow(r);
  const dirty = rows.some((r) => edits[r.user_id] && JSON.stringify(edits[r.user_id]) !== JSON.stringify(fromRow(r)));
  const set = (r: ResultRow, patch: Partial<Draft>) => { setErr(null); setImported(null); setEdits((e) => ({ ...e, [r.user_id]: { ...draftOf(r), ...patch } })); };

  const explain = (e: unknown) => {
    const c = errorCode(e);
    setErr(/later_results/.test(c) ? tr.errLater : /incomplete/.test(c) ? tr.errIncomplete : /no_results/.test(c) ? tr.errNone
      : /already_published/.test(c) ? tr.errPublished : /not_registered/.test(c) ? tr.errNotRegistered : /invalid_places/.test(c) ? tr.errPlaces : /sport_required/.test(c) ? tr.needSport : tr.error);
  };
  const refresh = () => {
    setEdits({}); setImported(null);
    for (const key of [["admin", "results", event.id], ["admin", "registrations", event.id], ["admin", "overview"], ["admin", "event", event.id], ["athlete"], ["stats"], ["events"]]) qc.invalidateQueries({ queryKey: key });
  };
  const payload = (): ResultInput[] => rows.flatMap((r) => {
    const d = draftOf(r);
    if (!d.status) return [];
    const finished = d.status === "finished";
    return [{ user_id: r.user_id, status: d.status, place: finished ? whole(d.place) : null, eliminated_lap: finished || d.status === "dnf" ? whole(d.lap) : null }];
  });
  const save = useMutation({ mutationFn: () => adminResults.save(event.id, payload()), onSuccess: refresh, onError: explain });
  const publish = useMutation({ mutationFn: () => adminResults.publish(event.id, fromLeague), onSuccess: refresh, onError: explain });
  const unpublish = useMutation({ mutationFn: () => adminResults.unpublish(event.id), onSuccess: refresh, onError: explain });
  const busy = save.isPending || publish.isPending || unpublish.isPending;

  // A finished athlete needs a place, or (elimination) the lap they went out on.
  const incomplete = rows.filter((r) => { const d = draftOf(r); return d.status === "finished" && whole(d.place) === null && (!elimination || whole(d.lap) === null); }).length;
  const entered = rows.filter((r) => draftOf(r).status).length;
  const saved = rows.filter((r) => r.status).length;
  // Places typed twice or left out in a start: shown above the table and asked about before saving and publishing.
  const issues = placeIssues(rows.map((r) => { const d = draftOf(r); return { group: r.wave_number, name: r.username ?? "—", place: d.status === "finished" ? whole(d.place) : null }; }));
  const issueLines = issues.map((i) => {
    const what = i.kind === "repeated" ? fmt(tr.placeRepeated, { p: i.place, u: i.names.join(", ") }) : fmt(tr.placeMissing, { p: i.place });
    return new Set(rows.map((r) => r.wave_number)).size > 1 ? `${i.group == null ? tr.noStart : fmt(tr.start, { n: i.group })} · ${what}` : what;
  });
  const issueList = issueLines.map((l) => `• ${l}`).join("\n");
  function trySave() {
    setErr(null);
    if (issues.length === 0) return save.mutate();
    void askConfirm(fmt(tr.placesConfirm, { list: issueList })).then((ok) => { if (ok) save.mutate(); });
  }

  function allFinished() {
    setErr(null);
    setEdits((e) => Object.fromEntries(rows.map((r) => { const d = e[r.user_id] ?? fromRow(r); return [r.user_id, d.status || r.registration_status !== "checked_in" ? d : { ...d, status: "finished" as const }]; })));
  }

  if (event.discipline !== "run" && event.discipline !== "bike") return <Notice tone="muted">{tr.needSport}</Notice>;
  if (list.isError) return <Notice tone="error">{t.admin.loadError}</Notice>;
  if (list.isLoading) return <Spinner />;
  if (rows.length === 0) return <Panel><EmptyState icon={<Trophy className="size-8" aria-hidden />}>{tr.empty}</EmptyState></Panel>;

  // Once an athlete has a later published race the database refuses to undo this one: the button says so beforehand.
  const undoBlocked = (log.data?.blocked_athletes ?? 0) > 0;
  const slug = event.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const outcome = { finished: tr.stFinished, dnf: tr.stDnf, dns: tr.stDns, dsq: tr.stDsq };
  const groups = [...new Set(rows.map((r) => r.wave_number))];
  const xpTitle = (r: ResultRow) => (r.xp_lines ?? []).map((l) => `${tr.xp[l.k]} ${l.xp}`).join(" · ");

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-[14px] border bg-background p-5">
        <div className="min-w-0 max-w-xl space-y-3">
          <div>
            <Badge tone={published ? "success" : "neutral"}>{published ? tr.published : saved > 0 ? tr.preview : tr.none}</Badge>
            <p className="mt-2 text-sm text-muted-foreground">{published ? tr.publishedSub : elimination ? tr.howElimination : tr.howClassic}</p>
          </div>
          {choose && !published && <Toggle id="res-from-league" checked={fromLeague} onChange={(v) => { setErr(null); setFromLeague(v); }} label={tr.fromLeague} sub={tr.fromLeagueSub} disabled={busy} />}
        </div>
        <div className="flex flex-wrap gap-2">
          {published ? (
            <button type="button" disabled={busy || undoBlocked} onClick={() => { setErr(null); void askConfirm(tr.unpublishConfirm, { danger: true }).then((ok) => { if (ok) unpublish.mutate(); }); }} className={btnOutline}>{undoBlocked ? t.admin.corrections.blockedShort : tr.unpublish}</button>
          ) : (
            <>
              <button type="button" disabled={busy || importOpen} onClick={() => { setErr(null); setImported(null); setImportOpen(true); }} className={btnOutline}><Upload className="size-4" aria-hidden />{t.admin.import.open}</button>
              <button type="button" disabled={busy} onClick={allFinished} className={btnOutline}>{tr.allFinished}</button>
              <button type="button" disabled={busy || !dirty} onClick={trySave} className={btnOutline}>{save.isPending ? tr.saving : dirty ? tr.save : tr.saved}</button>
              <button type="button" disabled={busy || dirty || saved === 0 || incomplete > 0}
                onClick={() => { setErr(null); void askConfirm(fmt(tr.publishConfirm, { n: saved }) + (issues.length ? `\n\n${fmt(tr.placesCheck, { list: issueList })}` : "")).then((ok) => { if (ok) publish.mutate(); }); }} className={btnPrimary}>
                {entered === 0 ? tr.needResults : incomplete > 0 ? fmt(tr.needPlaces, { n: incomplete }) : dirty ? tr.saveFirst : tr.publish}
              </button>
            </>
          )}
        </div>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {importOpen && !published && (
        <ResultsImport athletes={rows} elimination={elimination} fileSlug={slug} onClose={() => setImportOpen(false)}
          onApply={(drafts, n) => { setErr(null); setEdits((e) => ({ ...e, ...drafts })); setImported(n); setImportOpen(false); }} />
      )}
      {imported != null && !published && <div className="mb-4"><Notice tone="success">{imported === 1 ? t.admin.import.applied1 : fmt(t.admin.import.applied, { n: imported })}</Notice></div>}
      {!published && issues.length > 0 && (
        <div role="status" className="mb-4 rounded-2xl bg-amber-500/15 p-4 text-sm text-amber-900">
          <p>{tr.placesWarn}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 font-medium">{issueLines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}

      <Panel>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b">
              <th className={headCls}>{tr.bib}</th>
              <th className={headCls}>{tr.athlete}</th>
              <th className={headCls}>{tr.outcome}</th>
              <th className={headCls}>{elimination ? tr.podiumOrLap : tr.place}</th>
              <th className={headCls}>{tr.placeOut}</th>
              <th className={headCls}>{tr.rating}</th>
              <th className={headCls}>{tr.league}</th>
              <th className={headCls}>{tr.xpHead}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g ?? "all"}>
                {groups.length > 1 && (
                  <tr className="border-b bg-muted/60"><th colSpan={8} scope="colgroup" className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {g == null ? tr.noStart : fmt(tr.start, { n: g })} · {[...new Set(rows.filter((r) => r.wave_number === g).map((r) => r.start_league).filter(Boolean))].map((l) => t.leagues[l!]).join(", ")}
                  </th></tr>
                )}
                {rows.filter((r) => r.wave_number === g).map((r) => {
                  const d = draftOf(r), name = r.username ?? "—";
                  const delta = r.rating_before != null && r.rating_after != null ? r.rating_after - r.rating_before : null;
                  const finished = d.status === "finished";
                  return (
                    <tr key={r.user_id} className="border-b last:border-0">
                      <td className={`${cellCls} font-medium tabular-nums`}>{r.bib_number ?? "—"}</td>
                      <td className={cellCls}>
                        <span className="font-medium">{name}</span>
                        {r.registration_status === "confirmed" && !published && <span className="block text-xs text-muted-foreground">{tr.notCheckedIn}</span>}
                      </td>
                      <td className={cellCls}>
                        {published ? (r.status ? outcome[r.status] : "—") : (
                          <select value={d.status} disabled={busy} onChange={(e) => set(r, { status: e.target.value as Draft["status"] })} aria-label={fmt(tr.outcomeOf, { u: name })} className={cn(control, "w-36")}>
                            <option value="">—</option>
                            {(["finished", "dnf", "dns", "dsq"] as const).map((s) => <option key={s} value={s}>{outcome[s]}</option>)}
                          </select>
                        )}
                      </td>
                      <td className={cellCls}>
                        {published ? (r.eliminated_lap != null ? fmt(tr.lapN, { n: r.eliminated_lap }) : r.entered_place != null ? `${r.entered_place}°` : "—") : (
                          <div className="flex items-center gap-2">
                            {(finished || !elimination) && (
                              <input value={d.place} disabled={busy || !finished} onChange={(e) => set(r, { place: e.target.value.replace(/\D/g, "").slice(0, 3), ...(elimination ? { lap: "" } : {}) })}
                                inputMode="numeric" placeholder={elimination ? tr.podium : tr.place} aria-label={fmt(elimination ? tr.podiumOf : tr.placeOf, { u: name })} className={cn(control, "w-20 tabular-nums")} />
                            )}
                            {elimination && (finished || d.status === "dnf") && (
                              <input value={d.lap} disabled={busy} onChange={(e) => set(r, { lap: e.target.value.replace(/\D/g, "").slice(0, 3), ...(finished ? { place: "" } : {}) })}
                                inputMode="numeric" placeholder={finished ? tr.lap : tr.lapsDone} aria-label={fmt(finished ? tr.lapOf : tr.lapsDoneOf, { u: name })} className={cn(control, "w-24 tabular-nums")} />
                            )}
                          </div>
                        )}
                      </td>
                      <td className={`${cellCls} tabular-nums`}>{r.place != null ? `${r.place}°` : "—"}</td>
                      <td className={`${cellCls} whitespace-nowrap tabular-nums`}>
                        {r.rating_before == null ? "—" : r.rated ? (
                          <>{r.rating_before} → <span className="font-semibold">{r.rating_after}</span>{delta != null && delta !== 0 && <span className={cn("ml-1.5 text-xs", delta > 0 ? "text-success" : "text-destructive")}>{delta > 0 ? `+${delta}` : delta}</span>}</>
                        ) : <span title={tr.notRatedWhy}>{r.rating_before} <span className="text-xs text-muted-foreground">{tr.notRated}</span></span>}
                      </td>
                      <td className={cellCls}>
                        {r.league_after ? <span className="flex flex-wrap items-center gap-1.5"><LeagueChip league={r.league_after}>{t.leagues[r.league_after]}</LeagueChip>{r.promoted && <span className="text-xs font-semibold text-success">{tr.promoted}</span>}</span> : "—"}
                      </td>
                      <td className={`${cellCls} whitespace-nowrap tabular-nums`}>
                        {r.xp == null ? "—" : <span title={xpTitle(r)}>+{r.xp}{r.stage_after != null && <span className="ml-1.5 text-xs text-muted-foreground">{fmt(tr.stage, { n: r.stage_after })}</span>}</span>}
                      </td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Panel>
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{tr.note}</p>
      {log.data && <ResultsCorrections log={log.data} published={published} />}
    </>
  );
}
