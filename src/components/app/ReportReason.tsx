import { useState, type KeyboardEvent } from "react";
import { REPORT_REASONS, type ReportReason } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice, PrimaryButton } from "./ui";

/** What the database says when a report can't go (docs/sql/31): the daily limit, or anything else. */
export const reportErrorText = (e: unknown, t: ReturnType<typeof useAppLang>["t"]) =>
  /too_many_reports/.test(String((e as { message?: unknown } | null)?.message ?? "")) ? t.persone31.tooManyReports : t.soc.actionError;

/**
 * The reason of a report (Giovanni, 8 Dec 2026): offese, spam, profilo falso, altro, with optional details. Made to sit
 * inside a Sheet: the profile of another athlete uses it, and the lobby can use it for a message (`lobby_report` takes
 * `_reason` and `_details` from docs/sql/31). The button stays off until a reason is chosen, and says so.
 */
export function ReportReasonForm({ name, busy, error, onSend, onCancel }: {
  name: string; busy?: boolean; error?: string | null; onSend: (reason: ReportReason, details: string) => void; onCancel?: () => void;
}) {
  const { t } = useAppLang();
  const tp = t.persone31;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  // As a group of radio buttons: one stop for Tab (the chosen reason, else the first), the arrows choose the next one.
  const tabStop = reason ? Math.max(0, (REPORT_REASONS as readonly ReportReason[]).indexOf(reason)) : 0;
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")];
    const i = (Math.max(0, items.indexOf(document.activeElement as HTMLButtonElement)) + step + items.length) % items.length;
    setReason(REPORT_REASONS[i]!);
    items[i]?.focus();
  };
  return (
    <div className="space-y-3 px-sheet pb-2">
      <div><h3 id="report-reason" className="text-card-title font-medium">{tp.reportWhat}</h3><p className="mt-1 text-note text-muted-foreground">{fmt(tp.reportAnon, { name })}</p></div>
      <div role="radiogroup" aria-labelledby="report-reason" onKeyDown={move} className="divide-y rounded-card border px-5">
        {REPORT_REASONS.map((r, i) => (
          <button key={r} type="button" role="radio" aria-checked={reason === r} tabIndex={i === tabStop ? 0 : -1} onClick={() => setReason(r)} className="flex min-h-row w-full items-center gap-4 text-left text-card-title focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border-2", reason === r ? "border-primary" : "border-border")} aria-hidden>{reason === r && <span className="size-3 rounded-full bg-primary" />}</span>{tp.reasons[r as keyof typeof tp.reasons]}
          </button>
        ))}
      </div>
      <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} maxLength={500} placeholder={tp.reportDetails} aria-label={tp.reportDetails}
        className="block w-full resize-none rounded-card border-[1.5px] bg-background p-4 text-card-title outline-none placeholder:text-muted-foreground focus:border-foreground" />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton type="button" className={reason ? "bg-destructive text-white" : undefined} disabled={!reason} loading={!!busy} onClick={() => reason && onSend(reason, details)}>{reason ? tp.reportSend : tp.reportNeed}</PrimaryButton>
      {onCancel && <PrimaryButton type="button" variant="ghost" onClick={onCancel} disabled={!!busy}>{t.common.back}</PrimaryButton>}
    </div>
  );
}
