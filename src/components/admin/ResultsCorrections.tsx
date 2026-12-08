import { when } from "@/lib/admin/extra";
import type { ResultsHistory } from "@/lib/admin/results";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { Section } from "./form";

/**
 * Corrections (Figma «Admin» F5c), built around what the database can do today: undo the publication of the whole
 * race, correct, publish again. It says whether the undo is possible (not once an athlete has a later published race:
 * what to do then is an open decision) and shows what was done to the results, from the activity log.
 * No protests and no correction of a single line: neither exists in the data.
 */
export function ResultsCorrections({ log, published }: { log: ResultsHistory; published: boolean }) {
  const { t, lang } = useAppLang();
  const tc = t.admin.corrections;
  const blocked = log.blocked_athletes > 0;
  const last = log.history[0];
  const reopened = !published && last?.action === "results.unpublish";
  // Published: step 1 is next. Undone: the admin is correcting (2) and will publish again (3).
  const current = published ? 1 : reopened ? 2 : 0;
  const steps = [[tc.step1, tc.step1Sub], [tc.step2, tc.step2Sub], [tc.step3, tc.step3Sub]] as const;
  const line = (h: ResultsHistory["history"][number]) =>
    h.action === "results.save" ? fmt(tc.actSave, { n: h.details?.rows ?? "—" }) : h.action === "results.publish" ? fmt(tc.actPublish, { n: h.details?.athletes ?? "—" })
    : h.action === "results.unpublish" ? fmt(tc.actUnpublish, { n: h.details?.athletes ?? "—" }) : h.action;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      {(published || reopened) && (
        <Section title={tc.title} sub={tc.intro}>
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
