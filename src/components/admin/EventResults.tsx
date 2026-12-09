import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trophy, Upload } from "lucide-react";
import { adminCorrections, adminResults, correctionChanges, splitResults, takenByDeleted, type CorrectionRow, type DeletedResultRow, type Outcome, type ResultInput, type ResultRow } from "@/lib/admin/results";
import { errorCode, type AdminEvent } from "@/lib/admin/extra";
import { placeIssues } from "@/lib/admin/places";
import { proposedOutcome, withdrawals } from "@/lib/admin/raceday";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";
import { askConfirm } from "./confirm";
import { btnOutline, btnPrimary, LeagueChip } from "./extra";
import { FormField, Input } from "./form";
import { ResultsImport } from "./ResultsImport";
import { CorrectionCells, ResultsCorrections } from "./ResultsCorrections";

/** What the admin is typing for one athlete (strings, as in the inputs). */
type Draft = { status: Outcome | ""; place: string; lap: string };
const fromRow = (r: ResultRow): Draft => ({ status: r.status ?? "", place: r.entered_place != null ? String(r.entered_place) : "", lap: r.eliminated_lap != null ? String(r.eliminated_lap) : "" });
const fromFix = (f: CorrectionRow): Draft => ({ status: f.status, place: f.entered_place != null ? String(f.entered_place) : "", lap: f.eliminated_lap != null ? String(f.eliminated_lap) : "" });
const whole = (s: string) => (/^\d{1,3}$/.test(s.trim()) && Number(s) > 0 ? Number(s) : null);
const control = "h-11 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-foreground disabled:opacity-60";

/**
 * Results of a race: for each athlete in the race the outcome and the place (or, in an elimination race, the lap they
 * went out on or the podium place). «Salva e calcola» shows what would happen to rating, league, XP and Stage;
 * «Pubblica» writes it. The numbers come from the database (docs/sql/11), the same function for preview and publication.
 * Once published, «Correggi solo questa gara» (docs/sql/29) opens the same table again: the correction is calculated
 * next to the published results, shown with the old values, and published (or thrown away) as a whole.
 * The result of a deleted account (docs/sql/48) is a row of its own, read-only: it keeps its place in the calculation,
 * so nobody else of its start can be given that place.
 */
export function EventResults({ event }: { event: AdminEvent }) {
  const { t, lang } = useAppLang();
  const tr = t.admin.results, tf = t.regole4.correct;
  const qc = useQueryClient();
  const elimination = event.format === "elimination";
  const choose = event.signup_mode === "choose_league";
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const [err, setErr] = useState<string | null>(null);
  // Results from a CSV file (ResultsImport): the file only fills `edits`, exactly as if the admin had typed them.
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  // Can the publication be undone, and what was done so far (docs/sql/25). Without it the page works as before.
  const log = useQuery({ queryKey: ["admin", "results", event.id, "history"], queryFn: () => adminResults.history(event.id), retry: false });
  const list = useQuery({ queryKey: ["admin", "results", event.id], queryFn: () => adminResults.list(event.id) });
  // Who the staff marked «Ritirato» on race day (docs/sql/30) comes already as withdrawn; a saved outcome always wins.
  // Same key as «Giorno di gara» (RaceDay), so a withdrawal marked there is seen here too.
  const withdrawn = useQuery({ queryKey: ["admin", "withdrawals", event.id], queryFn: () => withdrawals(event.id), retry: false });
  const draftFrom = (r: ResultRow): Draft => ({ ...fromRow(r), status: proposedOutcome(r.status, r.user_id, withdrawn.data) ?? "" });
  // `rows` are the athletes of the race, the ones the admin edits; `deleted` the results left by deleted accounts.
  const { athletes: rows, deleted } = useMemo(() => splitResults(list.data ?? []), [list.data]);
  const published = rows.some((r) => r.published) || deleted.some((r) => r.published);
  // Correction of a published race (docs/sql/29). Without the script the query fails and the button stays out.
  const correction = useQuery({ queryKey: ["admin", "results", event.id, "correction"], queryFn: () => adminCorrections.preview(event.id), enabled: published, retry: false });
  const fixes = useMemo(() => (published ? correction.data ?? [] : []), [published, correction.data]);
  const hasFix = fixes.length > 0;
  const [correcting, setCorrecting] = useState(false);
  const [note, setNote] = useState("");
  const [fixed, setFixed] = useState<number | null>(null);
  const editing = !published || correcting || hasFix;
  const fixOf = (r: ResultRow) => fixes.find((f) => f.user_id === r.user_id);
  /** What the form starts from: the calculated correction, or what was entered (published or saved). */
  const baseOf = (r: ResultRow) => { const f = fixOf(r); return f ? fromFix(f) : draftFrom(r); };
  const draftOf = (r: ResultRow) => edits[r.user_id] ?? baseOf(r);
  const dirty = rows.some((r) => edits[r.user_id] && JSON.stringify(edits[r.user_id]) !== JSON.stringify(baseOf(r)));
  // In a correction only who has a published result is in it (the database refuses the others).
  const locked = (r: ResultRow) => published && r.status == null;
  const set = (r: ResultRow, patch: Partial<Draft>) => { setErr(null); setImported(null); setEdits((e) => ({ ...e, [r.user_id]: { ...draftOf(r), ...patch } })); };

  const explain = (e: unknown) => {
    const c = errorCode(e);
    setErr(/missing_athletes/.test(c) ? tf.errMissing : /not_in_results/.test(c) ? tf.errNotIn : /no_correction/.test(c) ? tf.errNone : /too_long/.test(c) ? tf.errLong
      : /later_results/.test(c) ? tr.errLater : /incomplete/.test(c) ? tr.errIncomplete : /no_results/.test(c) ? tr.errNone
      : /already_published/.test(c) ? tr.errPublished : /not_registered/.test(c) ? tr.errNotRegistered : /place_taken_by_deleted/.test(c) ? tr.errPlaceDeleted
      : /invalid_places/.test(c) ? tr.errPlaces : /sport_required/.test(c) ? tr.needSport : tr.error);
  };
  const refresh = () => {
    setEdits({}); setImported(null); setFixed(null);
    for (const key of [["admin", "results", event.id], ["admin", "registrations", event.id], ["admin", "overview"], ["admin", "event", event.id], ["athlete"], ["stats"], ["events"]]) qc.invalidateQueries({ queryKey: key });
  };
  const payload = (): ResultInput[] => rows.flatMap((r) => {
    const d = draftOf(r);
    if (!d.status || locked(r)) return [];
    const finished = d.status === "finished";
    return [{ user_id: r.user_id, status: d.status, place: finished ? whole(d.place) : null, eliminated_lap: finished || d.status === "dnf" ? whole(d.lap) : null }];
  });
  const save = useMutation({ mutationFn: () => adminResults.save(event.id, payload()), onSuccess: refresh, onError: explain });
  const publish = useMutation({ mutationFn: () => adminResults.publish(event.id), onSuccess: refresh, onError: explain });
  const unpublish = useMutation({ mutationFn: () => adminResults.unpublish(event.id), onSuccess: refresh, onError: explain });
  const saveFix = useMutation({ mutationFn: () => adminCorrections.save(event.id, payload()), onSuccess: () => { refresh(); setCorrecting(true); }, onError: explain });
  const publishFix = useMutation({
    mutationFn: () => adminCorrections.publish(event.id, note),
    onSuccess: (n) => { refresh(); setCorrecting(false); setNote(""); setFixed(n); },
    onError: explain,
  });
  const discardFix = useMutation({ mutationFn: () => adminCorrections.discard(event.id), onSuccess: () => { refresh(); setCorrecting(false); }, onError: explain });
  const busy = save.isPending || publish.isPending || unpublish.isPending || saveFix.isPending || publishFix.isPending || discardFix.isPending;

  // A finished athlete needs a place, or (elimination) the lap they went out on.
  const incomplete = rows.filter((r) => { const d = draftOf(r); return d.status === "finished" && whole(d.place) === null && (!elimination || whole(d.lap) === null); }).length;
  const entered = rows.filter((r) => draftOf(r).status).length;
  const saved = rows.filter((r) => r.status).length;
  // Places typed twice or left out in a start: shown above the table and asked about before saving and publishing.
  // The place of a deleted account counts too: it is taken (so it is not «missing»), and giving it again is refused.
  const typed = rows.map((r) => { const d = draftOf(r); return { group: r.wave_number, name: r.username ?? "—", place: d.status === "finished" ? whole(d.place) : null }; });
  const issues = placeIssues([...typed, ...deleted.map((r) => ({ group: r.wave_number, name: tr.deleted, place: r.status === "finished" ? r.entered_place : null }))]);
  const groups = [...new Set([...rows, ...deleted].map((r) => r.wave_number))];
  const issueLines = issues.map((i) => {
    const what = i.kind === "repeated" ? fmt(tr.placeRepeated, { p: i.place, u: i.names.join(", ") }) : fmt(tr.placeMissing, { p: i.place });
    return groups.length > 1 ? `${i.group == null ? tr.noStart : fmt(tr.start, { n: i.group })} · ${what}` : what;
  });
  const issueList = issueLines.map((l) => `• ${l}`).join("\n");
  const run = () => (published ? saveFix.mutate() : save.mutate());
  function trySave() {
    setErr(null);
    // The database would refuse it (docs/sql/48): said here, before asking anything else.
    if (takenByDeleted(typed, deleted)) return setErr(tr.errPlaceDeleted);
    if (issues.length === 0) return run();
    void askConfirm(fmt(tr.placesConfirm, { list: issueList })).then((ok) => { if (ok) run(); });
  }
  // In a correction: something must differ from the published results, and every athlete in them needs an outcome.
  const changedFromPublished = rows.some((r) => !locked(r) && JSON.stringify(draftOf(r)) !== JSON.stringify(fromRow(r)));
  const noOutcome = published ? rows.filter((r) => !locked(r) && !draftOf(r).status).length : 0;
  const fixChanged = fixes.filter(correctionChanges).length;
  function cancelFix() { setErr(null); setEdits({}); setCorrecting(false); }

  function allFinished() {
    setErr(null);
    setEdits((e) => Object.fromEntries(rows.map((r) => { const d = e[r.user_id] ?? draftFrom(r); return [r.user_id, d.status || r.registration_status !== "checked_in" ? d : { ...d, status: "finished" as const }]; })));
  }

  if (event.discipline !== "run" && event.discipline !== "bike") return <Notice tone="muted">{tr.needSport}</Notice>;
  if (list.isError) return <Notice tone="error">{t.admin.loadError}</Notice>;
  if (list.isLoading) return <Spinner />;
  if (rows.length === 0 && deleted.length === 0) return <Panel><EmptyState icon={<Trophy className="size-8" aria-hidden />}>{tr.empty}</EmptyState></Panel>;

  // Once an athlete has a later published race the database refuses to undo this one: the button says so beforehand.
  const undoBlocked = (log.data?.blocked_athletes ?? 0) > 0;
  // Said again in the question before publishing: where the first rating comes from (the profile, in every race), and
  // who stays without a result (no outcome saved).
  const noResult = rows.filter((r) => !r.status).length;
  const publishText = [
    fmt(tr.publishConfirm, { n: saved }),
    choose ? tr.publishFromProfile : null,
    noResult === 1 ? tr.publishNoResult1 : noResult > 1 ? fmt(tr.publishNoResultN, { n: noResult }) : null,
    issues.length ? fmt(tr.placesCheck, { list: issueList }) : null,
  ].filter(Boolean).join("\n\n");
  const slug = event.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const outcome = { finished: tr.stFinished, dnf: tr.stDnf, dns: tr.stDns, dsq: tr.stDsq };
  const xpTitle = (r: ResultRow | DeletedResultRow) => (r.xp_lines ?? []).map((l) => `${tr.xp[l.k]} ${l.xp}`).join(" · ");
  /** What was entered, when it can't be typed: the lap the athlete went out on, or the place. */
  const enteredText = (r: ResultRow | DeletedResultRow) => (r.eliminated_lap != null ? fmt(tr.lapN, { n: r.eliminated_lap }) : r.entered_place != null ? ordinal(r.entered_place, lang) : "—");
  /** The calculation of one row: place in the group, rating, league, XP and Stage. The same for athletes and deleted accounts. */
  const calcCells = (r: ResultRow | DeletedResultRow) => {
    const delta = r.rating_before != null && r.rating_after != null ? r.rating_after - r.rating_before : null;
    return (
      <>
        <td className={`${cellCls} tabular-nums`}>{r.place != null ? ordinal(r.place, lang) : "—"}</td>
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
      </>
    );
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-[14px] border bg-background p-5">
        <div className="min-w-0 max-w-xl space-y-3">
          <div>
            <span className="flex flex-wrap gap-2">
              <Badge tone={published ? "success" : "neutral"}>{published ? tr.published : saved > 0 ? tr.preview : tr.none}</Badge>
              {hasFix && <Badge tone="warning">{tf.preview}</Badge>}
            </span>
            <p className="mt-2 text-sm text-muted-foreground">{published ? (editing ? tf.intro : tr.publishedSub) : elimination ? tr.howElimination : tr.howClassic}</p>
            {hasFix && <p className="mt-2 text-sm font-medium">{fixChanged > 0 ? fmt(tf.changedN, { n: fixChanged }) : tf.noneChanged}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {published && editing ? (
            <>
              {hasFix
                ? <button type="button" disabled={busy} onClick={() => { setErr(null); void askConfirm(tf.discardConfirm, { danger: true }).then((ok) => { if (ok) discardFix.mutate(); }); }} className={btnOutline}>{tf.discard}</button>
                : <button type="button" disabled={busy} onClick={cancelFix} className={btnOutline}>{tf.cancel}</button>}
              <button type="button" disabled={busy || (hasFix && !dirty) || !changedFromPublished || noOutcome > 0 || incomplete > 0} onClick={trySave} className={hasFix ? btnOutline : btnPrimary}>
                {saveFix.isPending ? tf.saving : noOutcome > 0 ? fmt(tf.needAll, { n: noOutcome }) : incomplete > 0 ? fmt(tr.needPlaces, { n: incomplete }) : !changedFromPublished ? tf.needChange : tf.save}
              </button>
              {hasFix && (
                <button type="button" disabled={busy || dirty} onClick={() => { setErr(null); void askConfirm(fmt(tf.publishConfirm, { n: fixChanged })).then((ok) => { if (ok) publishFix.mutate(); }); }} className={btnPrimary}>
                  {dirty ? tr.saveFirst : tf.publish}
                </button>
              )}
            </>
          ) : published ? (
            <>
              {correction.isSuccess && <button type="button" disabled={busy} onClick={() => { setErr(null); setFixed(null); setCorrecting(true); }} className={btnOutline}>{tf.open}</button>}
              <button type="button" disabled={busy || undoBlocked} onClick={() => { setErr(null); void askConfirm(tr.unpublishConfirm, { danger: true }).then((ok) => { if (ok) unpublish.mutate(); }); }} className={btnOutline}>{undoBlocked ? t.admin.corrections.blockedShort : tr.unpublish}</button>
            </>
          ) : (
            <>
              <button type="button" disabled={busy || importOpen} onClick={() => { setErr(null); setImported(null); setImportOpen(true); }} className={btnOutline}><Upload className="size-4" aria-hidden />{t.admin.import.open}</button>
              <button type="button" disabled={busy} onClick={allFinished} className={btnOutline}>{tr.allFinished}</button>
              <button type="button" disabled={busy || !dirty} onClick={trySave} className={btnOutline}>{save.isPending ? tr.saving : dirty ? tr.save : tr.saved}</button>
              <button type="button" disabled={busy || dirty || saved === 0 || incomplete > 0}
                onClick={() => { setErr(null); void askConfirm(publishText).then((ok) => { if (ok) publish.mutate(); }); }} className={btnPrimary}>
                {entered === 0 ? tr.needResults : incomplete > 0 ? fmt(tr.needPlaces, { n: incomplete }) : dirty ? tr.saveFirst : tr.publish}
              </button>
            </>
          )}
        </div>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {fixed != null && <div className="mb-4"><Notice tone="success">{fmt(tf.done, { n: fixed })}</Notice></div>}
      {hasFix && (
        <div className="mb-4 max-w-xl">
          <FormField id="fix-note" label={tf.noteLabel}>
            <Input id="fix-note" value={note} maxLength={500} disabled={busy} placeholder={tf.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        </div>
      )}
      {importOpen && !published && (
        <ResultsImport athletes={rows} elimination={elimination} fileSlug={slug} withdrawn={withdrawn.data} onClose={() => setImportOpen(false)}
          onApply={(drafts, n) => { setErr(null); setEdits((e) => ({ ...e, ...drafts })); setImported(n); setImportOpen(false); }} />
      )}
      {imported != null && !published && <div className="mb-4"><Notice tone="success">{imported === 1 ? t.admin.import.applied1 : fmt(t.admin.import.applied, { n: imported })}</Notice></div>}
      {editing && issues.length > 0 && (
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
                  const d = draftOf(r), name = r.username ?? "—", f = fixOf(r), edit = editing && !locked(r);
                  const finished = d.status === "finished";
                  return (
                    <tr key={r.user_id} className="border-b last:border-0">
                      <td className={`${cellCls} font-medium tabular-nums`}>{r.bib_number ?? "—"}</td>
                      <td className={cellCls}>
                        <span className="font-medium">{name}</span>
                        {r.registration_status === "confirmed" && !published && <span className="block text-xs text-muted-foreground">{tr.notCheckedIn}</span>}
                      </td>
                      <td className={cellCls}>
                        {!edit ? (r.status ? outcome[r.status] : "—") : (
                          <select value={d.status} disabled={busy} onChange={(e) => set(r, { status: e.target.value as Draft["status"] })} aria-label={fmt(tr.outcomeOf, { u: name })} className={cn(control, "w-36")}>
                            <option value="">—</option>
                            {(["finished", "dnf", "dns", "dsq"] as const).map((s) => <option key={s} value={s}>{outcome[s]}</option>)}
                          </select>
                        )}
                      </td>
                      <td className={cellCls}>
                        {!edit ? enteredText(r) : (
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
                      {f ? <CorrectionCells f={f} /> : calcCells(r)}
                    </tr>
                  );
                })}
                {/* Deleted accounts of this start (docs/sql/48): read-only, with the place, rating and XP they had. */}
                {deleted.filter((r) => r.wave_number === g).map((r, i) => (
                  <tr key={`deleted-${g ?? "all"}-${i}`} className="border-b bg-muted/40 last:border-0">
                    <td className={`${cellCls} font-medium tabular-nums`}>—</td>
                    <td className={cellCls}>
                      <span className="font-medium">{tr.deleted}</span>
                      <span className="block text-xs text-muted-foreground">{tr.deletedNote}</span>
                    </td>
                    <td className={cellCls}>{r.status ? outcome[r.status] : "—"}</td>
                    <td className={cellCls}>{enteredText(r)}</td>
                    {calcCells(r)}
                  </tr>
                ))}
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
