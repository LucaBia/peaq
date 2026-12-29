import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { decodeCsv, importDrafts, importTemplateCsv, matchImport, missingOutcome, parseCsv, timeLabel, type ImportAthlete, type ImportDraft, type ImportResult } from "@/lib/admin/importResults";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { Notice } from "@/components/app/ui";
import { Badge, cellCls, headCls, Panel } from "./ui";
import { btnOutline, btnPrimary } from "./extra";
import { Section, Toggle } from "./form";

const MAX_BYTES = 1_000_000;
const SHOWN = 12;

/**
 * Results from a CSV file (Figma «Admin» F5b): choose the file, see which lines match the athletes of the race and
 * which are left out, then fill the results form. Nothing is saved from here: the admin still checks the table and
 * presses «Salva e calcola», so the calculation and the checks stay the ones of the form.
 */
export function ResultsImport({ athletes, elimination, fileSlug, withdrawn, onApply, onClose }: {
  athletes: ImportAthlete[]; elimination: boolean; fileSlug: string;
  /** Who the staff marked «Ritirato» on race day: missing from the file, they are proposed as withdrawn, not «Non partito». */
  withdrawn?: ReadonlySet<string> | null | undefined;
  onApply: (drafts: Record<string, ImportDraft>, count: number) => void; onClose: () => void;
}) {
  const { t, lang } = useAppLang();
  const ti = t.admin.import, tr = t.admin.results;
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [readErr, setReadErr] = useState<string | null>(null);
  const [missingAsDns, setMissingAsDns] = useState(false);

  async function read(f: File | undefined) {
    if (!f) return;
    setReadErr(null); setResult(null); setFile(f.name); setMissingAsDns(false);
    if (f.size > MAX_BYTES) return setReadErr(ti.errTooBig);
    try {
      setResult(matchImport(parseCsv(decodeCsv(await f.arrayBuffer())), athletes, { elimination }));
    } catch {
      setReadErr(ti.errRead);
    }
  }
  function template() {
    const url = URL.createObjectURL(new Blob([importTemplateCsv(athletes, { elimination })], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `risultati-${fileSlug || "gara"}.csv` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Not right away: some browsers (Safari) start reading the file only after the click has returned.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const outcome = { finished: tr.stFinished, dnf: tr.stDnf, dns: tr.stDns, dsq: tr.stDsq };
  const fileErr = result?.error === "empty" ? ti.errEmpty : result?.error === "noWho" ? ti.errNoWho : result?.error === "noResult" ? ti.errNoResult : null;
  const good = result && !result.error ? result : null;
  const left = good ? good.rows.filter((r) => r.issue !== null) : [];
  // Who is missing from the file but checked in on race day (and isn't marked «Ritirato») keeps no outcome: the admin chooses.
  const present = good ? good.missing.filter((a) => missingOutcome(a, withdrawn) === null) : [];
  const count = good ? good.ok.length + (missingAsDns ? good.missing.length - present.length : 0) : 0;
  const who = (a: ImportAthlete) => `${a.bib_number != null ? `#${a.bib_number} ` : ""}${a.username ?? "—"}`;
  // The time as it was read, next to the place it gives: a time read the wrong way (9:41 as hours) shows at once.
  const times = !!good?.ok.some((r) => r.timeMs !== null);

  return (
    <Section title={ti.title} sub={ti.sub} className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept=".csv,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => input.current?.click()} className={btnPrimary}><Upload className="size-4" aria-hidden />{file ? ti.change : ti.choose}</button>
        <button type="button" onClick={template} className={btnOutline}><Download className="size-4" aria-hidden />{ti.template}</button>
        <button type="button" onClick={onClose} className="ml-auto inline-flex min-h-11 items-center rounded-full px-4 text-base font-medium text-muted-foreground hover:bg-muted">{ti.close}</button>
      </div>
      <p className="max-w-3xl text-xs text-muted-foreground">{ti.formats}</p>
      {(readErr || fileErr) && <Notice tone="error">{readErr ?? fileErr}</Notice>}

      {good && file && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{fmt(ti.file, { f: file, n: good.rows.length })}</span>
            <Badge tone="success">{ti.matched}: {good.ok.length}</Badge>
            {left.length > 0 && <Badge tone="danger">{ti.problems}: {left.length}</Badge>}
            {good.missing.length > 0 && <Badge tone="warning">{ti.missing}: {good.missing.length}</Badge>}
          </div>
          {good.placesFromTime && <Notice>{ti.fromTime}</Notice>}

          {left.length > 0 && (
            // On the pale red the usual grey stops at 4.2:1: the secondary text is a darker grey here.
            <div role="status" className="rounded-2xl bg-destructive/10 p-4 text-sm">
              <p className="font-semibold text-destructive">{ti.problemsTitle}</p>
              <p className="mt-0.5 text-xs text-muted-strong">{ti.problemsSub}</p>
              <ul className="mt-2 space-y-1">
                {left.map((r) => (
                  <li key={r.line}><span className="font-medium tabular-nums">{fmt(ti.line, { n: r.line })}</span>{(r.bib || r.username) && <span className="text-muted-strong"> · {[r.bib && `#${r.bib}`, r.username].filter(Boolean).join(" ")}</span>} · {ti.issue[r.issue!]}</li>
                ))}
              </ul>
            </div>
          )}

          {good.missing.length > 0 && (
            <div className="rounded-2xl bg-amber-500/15 p-4 text-sm">
              <p className="font-semibold text-amber-900">{ti.missingTitle}</p>
              <p className="mt-1 text-amber-900">{good.missing.map(who).join(", ")}</p>
              <div className="mt-2"><Toggle id="imp-missing-dns" checked={missingAsDns} onChange={setMissingAsDns} label={ti.missingDns} sub={ti.missingDnsSub} /></div>
              {missingAsDns && present.length > 0 && <p className="mt-2 text-amber-900">{fmt(ti.missingPresent, { list: present.map(who).join(", ") })}</p>}
            </div>
          )}

          {good.ok.length > 0 && (
            <Panel>
              <table className="w-full border-collapse">
                <caption className="border-b px-4 py-3 text-left text-sm font-semibold">{ti.previewTitle}</caption>
                <thead>
                  <tr className="border-b">
                    <th className={headCls}>{ti.colLine}</th>
                    <th className={headCls}>{tr.bib}</th>
                    <th className={headCls}>{tr.athlete}</th>
                    <th className={headCls}>{tr.outcome}</th>
                    <th className={headCls}>{tr.place}</th>
                    {times && <th className={headCls}>{ti.colTime}</th>}
                    {elimination && <th className={headCls}>{ti.colLap}</th>}
                  </tr>
                </thead>
                <tbody>
                  {good.ok.slice(0, SHOWN).map((r) => (
                    <tr key={r.line} className="border-b last:border-0">
                      <td className={`${cellCls} tabular-nums text-muted-foreground`}>{r.line}</td>
                      <td className={`${cellCls} tabular-nums`}>{r.athlete!.bib_number ?? "—"}</td>
                      <td className={`${cellCls} font-medium`}>{r.athlete!.username ?? "—"}</td>
                      <td className={cellCls}>{outcome[r.status!]}</td>
                      <td className={`${cellCls} tabular-nums`}>{r.place != null ? ordinal(r.place, lang) : "—"}</td>
                      {times && <td className={`${cellCls} tabular-nums`}>{r.timeMs != null ? timeLabel(r.timeMs) : "—"}</td>}
                      {elimination && <td className={`${cellCls} tabular-nums`}>{r.lap ?? "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {good.ok.length > SHOWN && <p className="border-t px-4 py-3 text-xs text-muted-foreground">{fmt(ti.more, { n: good.ok.length - SHOWN })}</p>}
            </Panel>
          )}

          <div className="flex justify-end">
            <button type="button" disabled={count === 0} onClick={() => onApply(importDrafts(good, { elimination, missingAsDns, withdrawn }), count)} className={btnPrimary}>
              {count === 0 ? ti.applyNone : count === 1 ? ti.apply1 : fmt(ti.apply, { n: count })}
            </button>
          </div>
        </>
      )}
    </Section>
  );
}
