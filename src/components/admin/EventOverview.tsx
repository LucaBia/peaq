import type { ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { adminExtra, day, when, type AdminEvent } from "@/lib/admin/extra";
import { adminAttention, duplicateEvent, eventChecklist, eventDates, eventSteps, publishMissing, waitingList } from "@/lib/admin/overview";
import { adminPayments, paymentTotals, rosterCounts } from "@/lib/admin/payments";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { euros } from "@/lib/app/registration";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnOutline, Card, Stat } from "./extra";
import { Badge, EmptyState, Spinner } from "./ui";

export type OverviewTab = "details" | "athletes" | "starts" | "results";

/**
 * The overview of one race (Figma «Admin» F1b) with what the data really holds: where the race stands, the numbers,
 * what needs a look, a checklist read from its fields (date, places and starts are required to publish, the rest is
 * advice: docs/sql/29), the dates that happen by the clock and the waiting list.
 * Not here because they don't exist: scheduled jobs to pause, offering a spot by hand, «Cancel & refund».
 */
export function EventOverview({ event, hasResults, onTab, onDuplicated, extra }: {
  event: AdminEvent; hasResults: boolean; onTab: (tab: OverviewTab) => void; onDuplicated: (id: string) => void; extra?: ReactNode;
}) {
  const { t, lang } = useAppLang();
  const to = t.admin.evo, tr = t.admin.roster;
  const register = event.signup_mode === "register";
  const regs = useQuery({ queryKey: ["admin", "registrations", event.id], queryFn: () => adminExtra.registrations(event.id) });
  const payments = useQuery({ queryKey: ["admin", "payments", event.id], queryFn: () => adminPayments.list(event.id), enabled: register });
  // The same rules as the dashboard, of this race alone. Without docs/sql/25 the card just stays out.
  const attention = useQuery({ queryKey: ["admin", "attention"], queryFn: adminAttention.get, retry: false });
  const copy = useMutation({
    mutationFn: async () => {
      const { input, waves } = duplicateEvent(event, to.copySuffix);
      const id = await adminExtra.saveEvent(null, input);
      if (waves.length > 0) await adminExtra.setWaves(id, waves);
      return id;
    },
    onSuccess: onDuplicated,
  });

  const steps = eventSteps(event, { hasResults });
  const checks = eventChecklist(event);
  // Without these the database refuses to publish (docs/sql/29, "publish_incomplete").
  const missing = publishMissing(event);
  const dates = eventDates(event);
  const counts = rosterCounts(regs.data ?? []);
  const present = (regs.data ?? []).filter((r) => r.status === "checked_in").length;
  const waiting = waitingList(regs.data ?? []);
  const money = paymentTotals(payments.data ?? []);
  const lines = (attention.data?.events ?? []).filter((l) => l.event_id === event.id);
  const lineText = (l: (typeof lines)[number]) => { const text = (to.todoLine as Record<string, string>)[l.kind]; return text ? fmt(text, { n: l.n ?? 0, m: l.of ?? 0 }) : l.kind; };
  const lineTab = (kind: string): OverviewTab => (kind === "results_missing" || kind === "results_preview" ? "results" : "athletes");
  const n = (v: number) => (regs.isSuccess ? v : "—");

  return (
    <div className="space-y-6">
      {event.status === "cancelled" && <Notice tone="error">{to.cancelled}</Notice>}

      <ol aria-label={to.stepsLabel} className="flex gap-0 overflow-x-auto rounded-[14px] border bg-background p-5">
        {steps.map((s, i) => (
          <li key={s.key} aria-current={s.state === "current" ? "step" : undefined} className="min-w-28 flex-1">
            <div className="flex items-center">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", s.state === "done" ? "border-primary bg-primary text-primary-foreground" : s.state === "current" ? "border-primary bg-background" : "border-input bg-background")} aria-hidden>
                {s.state === "done" && <Check className="size-3.5" />}
              </span>
              {i < steps.length - 1 && <span className={cn("h-0.5 flex-1", s.state === "done" ? "bg-primary" : "bg-input")} aria-hidden />}
            </div>
            {/* The tick says a step is done only to the eye: a screen reader hears it after the name (the current one has aria-current). */}
            <p className={cn("mt-2 pr-3 text-sm", s.state === "current" ? "font-bold" : s.state === "todo" ? "text-muted-foreground" : "font-medium")}>{to.steps[s.key]}{s.state === "done" && <span className="sr-only">: {to.checkDone}</span>}</p>
            <p className="pr-3 text-xs text-muted-foreground">{s.at ? when(s.at, lang) : " "}</p>
          </li>
        ))}
      </ol>

      {regs.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={to.stIn} value={n(counts.confirmed)} sub={event.capacity != null ? fmt(tr.spots, { n: event.capacity }) : tr.noLimit} />
          <Stat label={to.stPresent} value={n(present)} />
          {register && <Stat label={to.stWaiting} value={n(counts.waiting + counts.offered)} {...(counts.offered > 0 ? { sub: fmt(tr.offeredN, { n: counts.offered }) } : {})} />}
          {register && <Stat label={to.stCollected} value={payments.isSuccess ? euros(money.collected.cents, lang) : "—"} sub={fmt(to.stPaidN, { n: payments.isSuccess ? money.collected.n : "—" })}
            {...(counts.toPay > 0 ? { badge: <Badge tone="warning">{to.stToPay}: {counts.toPay}</Badge> } : {})} />}
        </div>
      )}

      {lines.length > 0 && (
        <Card title={to.todo}>
          {lines.map((l) => (
            <div key={l.kind} className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-sm last:border-0">
              <span className="min-w-0">{lineText(l)}</span>
              <button type="button" onClick={() => onTab(lineTab(l.kind))} className={cn(actionCls, "text-primary")}>{lineTab(l.kind) === "results" ? to.goResults : to.goRoster}</button>
            </div>
          ))}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`${to.checklist} · ${fmt(to.checklistN, { a: checks.filter((c) => c.done).length, b: checks.length })}`}>
          {event.status !== "published" && missing.length > 0 && (
            <div className="px-5 pt-4"><Notice tone="error">{fmt(t.regole4.publish.missing, { list: missing.map((k) => to.check[k].toLowerCase()).join(", ") })}</Notice></div>
          )}
          {([[true, t.regole4.publish.required], [false, t.regole4.publish.advice]] as const).map(([required, label]) => (
            <div key={label} className="px-5 pt-3 last:pb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</h3>
              <ul className="mt-1">
                {checks.filter((c) => c.required === required).map((c) => (
                  <li key={c.key} className="flex min-h-10 items-center gap-3 text-sm">
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", c.done ? "bg-success text-white" : required ? "border-2 border-destructive" : "border-2 border-input")} aria-hidden>{c.done && <Check className="size-3.5" />}</span>
                    <span className={cn("min-w-0 flex-1", !c.done && (required ? "font-medium" : "text-muted-foreground"))}>{to.check[c.key]}</span>
                    <span className="sr-only">{c.done ? to.checkDone : to.checkTodo}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">{to.checklistNote}</p>
            <button type="button" onClick={() => onTab("details")} className={cn(actionCls, "text-primary")}>{to.goDetails}</button>
          </div>
        </Card>

        <Card title={to.dates}>
          {dates.length === 0 ? <p className="px-5 py-4 text-sm text-muted-foreground">{to.datesTbd}</p> : (
            <ul className="px-5 py-3">
              {dates.map((d) => (
                <li key={d.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-1.5 text-sm">
                  <span className="min-w-0">{to.date[d.key]}</span>
                  <span className={cn("shrink-0 tabular-nums", Date.parse(d.at) < Date.now() ? "text-muted-foreground" : "font-medium")}>{when(d.at, lang)}</span>
                </li>
              ))}
            </ul>
          )}
          {/* What happens by itself without a time of its own (docs/sql/30 and 37), then what never does. */}
          <div className="space-y-1.5 border-t px-5 py-3 text-xs text-muted-foreground">
            {dates.length > 0 && <p>{to.datesSub}</p>}
            <p>{to.alsoAuto}</p>
            <p>{to.notAuto}</p>
          </div>
        </Card>

        {register && (
          <Card title={`${to.waiting}${waiting.length > 0 ? ` · ${waiting.length}` : ""}`} className="lg:col-span-2">
            {regs.isLoading ? <Spinner /> : waiting.length === 0 ? <EmptyState>{to.waitingEmpty}</EmptyState> : (
              <ol className="px-5 py-2">
                {waiting.map((r, i) => (
                  <li key={r.user_id} className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b py-1.5 text-sm last:border-0">
                    <span className="min-w-0"><span className="mr-2 tabular-nums text-muted-foreground">{i + 1}.</span><span className="font-medium">{r.username ?? "—"}</span>{r.bib_number != null && <span className="ml-2 tabular-nums text-muted-foreground">#{r.bib_number}</span>}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">{r.status === "offered" && <Badge tone="warning">{to.offered}</Badge>}{fmt(to.since, { d: day(r.created_at, lang) })}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="border-t px-5 py-3 text-xs text-muted-foreground">{to.waitingNote}</p>
          </Card>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={copy.isPending} onClick={() => { copy.reset(); void askConfirm(to.duplicateConfirm).then((ok) => { if (ok) copy.mutate(); }); }} className={btnOutline}><Copy className="size-4" aria-hidden />{to.duplicate}</button>
        {extra}
      </div>
      {copy.isError && <Notice tone="error">{to.duplicateError}</Notice>}
    </div>
  );
}
