import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminPeople, NOTE_MAX, NUMBER_BANDS, numberBand, numberState, type NumberFilter, type ReservedNumber } from "@/lib/admin/people";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { EmptyState, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { actionCls, btnPrimary, Chips } from "@/components/admin/extra";
import { FormField, Textarea } from "@/components/admin/form";
import { Notice, Sheet } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/numbers")({ head: () => ({ meta: [{ title: appDict.it.titles.adminNumbers }, { name: "robots", content: "noindex" }] }), component: NumbersPage });

/**
 * The bibs from 1 to 100 (Figma «Admin» F8c): who has each one and a note of the team («tenuto per…»), in two bands
 * (Giovanni, 8 Dec 2026): 1–50 for friends, 51–100 the prize of Stage 20. The number itself is given from Utenti ›
 * «Cambia pettorale» (`admin_set_bib`); the note is a reminder and blocks nothing.
 */
function NumbersPage() {
  const { t } = useAppLang();
  const tn = t.admin.numbers;
  const [filter, setFilter] = useState<NumberFilter>("all");
  const [open, setOpen] = useState<ReservedNumber | null>(null);
  const list = useQuery({ queryKey: ["admin", "numbers"], queryFn: adminPeople.numbers });
  const all = useMemo(() => list.data ?? [], [list.data]);
  const count = (s: NumberFilter) => all.filter((n) => numberState(n) === s).length;
  const shown = all.filter((n) => filter === "all" || numberState(n) === filter);
  const label = { given: tn.given, held: tn.held, free: tn.free };

  return (
    <>
      <PageHead title={tn.title} sub={tn.sub} />
      {list.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : list.isLoading ? <Spinner /> : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Chips label={tn.filter} value={filter} onChange={setFilter} options={[{ value: "all", label: tn.fAll }, { value: "given", label: tn.fGiven }, { value: "held", label: tn.fHeld }, { value: "free", label: tn.fFree }]} />
            <p className="text-sm text-muted-foreground">{fmt(tn.counts, { a: count("given"), b: count("held"), c: count("free") })}</p>
          </div>
          {shown.length === 0 ? <Panel><EmptyState>{tn.empty}</EmptyState></Panel> : NUMBER_BANDS.map((band) => {
            // The two bands (Giovanni, 8 Dec 2026): 1–50 for friends, 51–100 the prize of Stage 20.
            const inBand = all.filter((n) => numberBand(n.num) === band.key), seen = shown.filter((n) => numberBand(n.num) === band.key);
            const tb = t.persone31.numbers;
            return (
            <section key={band.key} className="mb-6" aria-labelledby={`band-${band.key}`}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 id={`band-${band.key}`} className="text-lg font-normal">{band.key === "friends" ? tb.friends : tb.prize}</h2>
                <p className="text-xs text-muted-foreground">{fmt(tb.band, { a: inBand.filter((n) => numberState(n) === "given").length, b: inBand.filter((n) => numberState(n) === "held").length, c: inBand.filter((n) => numberState(n) === "free").length })}</p>
              </div>
              <p className="mb-3 text-sm text-muted-foreground">{band.key === "friends" ? tb.friendsSub : tb.prizeSub}</p>
              {seen.length === 0 ? <Panel><EmptyState>{tn.empty}</EmptyState></Panel> : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {seen.map((n) => {
                const state = numberState(n);
                return (
                  <li key={n.num}>
                    <button type="button" onClick={() => setOpen(n)} aria-label={fmt(tn.openOf, { n: n.num, s: [label[state], n.username, n.reason].filter(Boolean).join(", ") })}
                      className={cn("flex min-h-16 w-full flex-col justify-center rounded-xl border bg-background px-3 py-2 text-left transition-colors hover:border-foreground", state === "given" && "border-primary bg-primary-soft", state === "held" && "border-amber-500 bg-amber-500/10")}>
                      {/* On the pale blue of a given number the usual grey stops at 4.3:1: a darker grey there. */}
                      <span className="flex items-baseline justify-between gap-2"><span className="text-lg font-bold tabular-nums leading-none">{n.num}</span><span className={cn("text-xs", state === "given" ? "text-muted-strong" : "text-muted-foreground")}>{label[state]}</span></span>
                      <span className="mt-1 block truncate text-xs">{n.username ?? n.reason ?? " "}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
              )}
            </section>
            );
          })}
          <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{tn.note}</p>
        </>
      )}
      <NoteSheet key={open?.num ?? "none"} number={open} onClose={() => setOpen(null)} />
    </>
  );
}

function NoteSheet({ number, onClose }: { number: ReservedNumber | null; onClose: () => void }) {
  const { t } = useAppLang();
  const tn = t.admin.numbers;
  const qc = useQueryClient();
  const [text, setText] = useState(number?.reason ?? "");
  const save = useMutation({
    mutationFn: () => adminPeople.noteNumber(number!.num, text),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "numbers"] }); onClose(); },
  });
  const same = text.trim() === (number?.reason ?? ""), long = text.trim().length > NOTE_MAX;

  return (
    <Sheet open={number !== null} onOpenChange={(o) => { if (!o) onClose(); }} title={fmt(tn.sheetTitle, { n: number?.num ?? "" })}>
      <form className="space-y-4 pb-2" onSubmit={(e) => { e.preventDefault(); if (!same && !long && !save.isPending) save.mutate(); }}>
        <p className="text-sm text-muted-foreground">{number?.username ? fmt(tn.holder, { u: number.username }) : tn.noHolder}</p>
        <FormField id="number-note" label={tn.noteLabel} note={`${text.trim().length}/${NOTE_MAX}`} hint={tn.noteHint}>
          <Textarea id="number-note" value={text} onChange={(e) => { setText(e.target.value); save.reset(); }} aria-invalid={long} />
        </FormField>
        {save.isError && <Notice tone="error">{t.admin.saveError}</Notice>}
        <button type="submit" disabled={same || long || save.isPending} className={cn(btnPrimary, "w-full")}>{long ? tn.tooLong : same ? tn.same : tn.save}</button>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">{tn.give}<Link to="/admin/users" className={cn(actionCls, "text-primary")}>{tn.openUsers}</Link></p>
      </form>
    </Sheet>
  );
}
