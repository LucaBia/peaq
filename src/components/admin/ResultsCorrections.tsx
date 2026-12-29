import { when } from "@/lib/admin/extra";
import { signed, type CorrectionRow, type ResultsHistory } from "@/lib/admin/results";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { cellCls } from "./ui";
import { LeagueChip } from "./extra";
import { Section } from "./form";

/**
 * Corrections (Figma «Admin» F5c). Two ways (docs/sql/29): correct this race only (it is recalculated from the state
 * the athletes had before it; later races stay as they are), or, when nobody has a later published race, undo the
 * publication of the whole race, correct and publish again. Shows what was done to the results, from the activity log.
 * No protests: they arrive by email.
 */
export function ResultsCorrections({ log, published }: { log: ResultsHistory; published: boolean }) {
  const { t, lang } = useAppLang();
  const tc = t.admin.corrections, tf = t.regole4.correct;
  const blocked = log.blocked_athletes > 0;
  const last = log.history[0];
  const reopened = !published && last?.action === "results.unpublish";
  // Published: step 1 is next. Undone: the admin is correcting (2) and will publish again (3).
  const current = published ? 1 : reopened ? 2 : 0;
  const steps = [[tc.step1, tc.step1Sub], [tc.step2, tc.step2Sub], [tc.step3, tc.step3Sub]] as const;
  const line = (h: ResultsHistory["history"][number]) => {
    const d = h.details ?? {};
    switch (h.action) {
      case "results.save": return fmt(tc.actSave, { n: d.rows ?? "—" });
      case "results.publish": return fmt(tc.actPublish, { n: d.athletes ?? "—" });
      case "results.unpublish": return fmt(tc.actUnpublish, { n: d.athletes ?? "—" });
      case "results.correct": return fmt(tf.actCorrect, { n: d.changed ?? "—", m: d.later_unchanged ?? "—" }) + (d.note ? ` · «${d.note}»` : "");
      case "results.correction_save": return fmt(tf.actSave, { n: d.rows ?? "—" });
      case "results.correction_discard": return fmt(tf.actDiscard, { n: d.rows ?? "—" });
      default: return h.action;
    }
  };

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      {(published || reopened) && (
        <Section title={tc.title} sub={tc.intro}>
          {published && <p className="text-sm"><span className="font-semibold">{tf.open}.</span> {tf.how}</p>}
          <ol className="space-y-3">
            {steps.map(([title, sub], i) => (
              <li key={title} aria-current={current === i + 1 ? "step" : undefined} className="flex gap-3">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums", current === i + 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")} aria-hidden>{i + 1}</span>
                <span className="min-w-0"><span className="block text-sm font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{sub}</span></span>
              </li>
            ))}
          </ol>
          {published && (blocked
            ? <Notice tone="error">{fmt(tc.blocked, { n: log.blocked_athletes, races: log.blocking.map((b) => `«${b.title}»`).join(", ") })}</Notice>
            : <Notice tone="success">{tc.canUndo}</Notice>)}
          {reopened && last && <Notice>{fmt(tc.reopened, { d: when(last.at, lang) })}</Notice>}
          <p className="text-xs text-muted-foreground">{tc.protests}</p>
        </Section>
      )}
      <Section title={tc.history} sub={tc.historySub}>
        {log.history.length === 0 ? <p className="text-sm text-muted-foreground">{tc.historyEmpty}</p> : (
          <ul className="divide-y">
            {log.history.map((h, i) => (
              <li key={`${h.at}-${i}`} className="py-2.5 first:pt-0 last:pb-0">
                <span className="block text-xs text-muted-foreground">{when(h.at, lang)} · {h.actor ?? tc.system}</span>
                <span className="block text-sm font-medium">{line(h)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/**
 * The four computed cells of an athlete in a calculated correction (place, rating, league, XP): the new values, with
 * the published ones underneath when they change, and the rating the athlete has now before and after.
 */
export function CorrectionCells({ f }: { f: CorrectionRow }) {
  const { t, lang } = useAppLang();
  const tr = t.admin.results, tf = t.regole4.correct;
  const delta = f.rating_after - f.rating_before, oldDelta = f.old_rating_after != null ? f.old_rating_after - f.rating_before : null;
  const was = (show: boolean, v: string) => show && <span className="block text-xs font-normal text-muted-foreground">{fmt(tf.was, { v })}</span>;
  const nowMoves = f.rating_now != null && f.rating_now_after != null && f.rating_now !== f.rating_now_after;
  return (
    <>
      <td className={`${cellCls} tabular-nums`}>{f.place != null ? ordinal(f.place, lang) : "—"}{was(f.place !== f.old_place, f.old_place != null ? ordinal(f.old_place, lang) : "—")}</td>
      <td className={`${cellCls} whitespace-nowrap tabular-nums`}>
        {f.rated ? <>{f.rating_before} → <span className="font-semibold">{f.rating_after}</span>{delta !== 0 && <span className={cn("ml-1.5 text-xs", delta > 0 ? "text-success" : "text-destructive")}>{signed(delta)}</span>}</>
          : <span title={tr.notRatedWhy}>{f.rating_before} <span className="text-xs text-muted-foreground">{tr.notRated}</span></span>}
        {was(f.old_rating_after !== f.rating_after, oldDelta != null ? `${f.old_rating_after} (${signed(oldDelta)})` : "—")}
        {nowMoves && <span className="block text-xs font-medium text-primary">{fmt(tf.now, { a: f.rating_now!, b: f.rating_now_after! })}</span>}
        {f.later && <span className="block text-xs text-muted-foreground">{tf.later}</span>}
      </td>
      <td className={cellCls}>
        <span className="flex flex-wrap items-center gap-1.5"><LeagueChip league={f.league_after}>{t.leagues[f.league_after]}</LeagueChip>{f.promoted && <span className="text-xs font-semibold text-success">{tr.promoted}</span>}</span>
        {was(f.old_league_after !== f.league_after, f.old_league_after ? t.leagues[f.old_league_after] : "—")}
      </td>
      <td className={`${cellCls} whitespace-nowrap tabular-nums`}>
        +{f.xp}{f.stage_after != null && <span className="ml-1.5 text-xs text-muted-foreground">{fmt(tr.stage, { n: f.stage_after })}</span>}
        {was(f.xp !== f.old_xp, `+${f.old_xp}`)}
      </td>
    </>
  );
}
