import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tag } from "lucide-react";
import { adminDiscounts, codeState, createError, draftToInput, emptyDraft, NOTE_MAX, type DiscountCode, type DiscountDraft } from "@/lib/admin/discounts";
import { adminExtra, when } from "@/lib/admin/extra";
import { CODE_MAX, euros } from "@/lib/app/registration";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice, Sheet } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnPrimary } from "./extra";
import { Choice, fieldCls, FormField, Input, Section, Textarea } from "./form";
import { Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";

const TONE = { active: "success", off: "neutral", expired: "neutral", used_up: "warning" } as const;

/**
 * «Codici sconto» (Figma C3 «Hai un codice sconto?», docs/sql/27): create a code, see how many times it was used and by
 * whom, switch it off. A code is never edited or deleted: switched off, it stays in the list with its uses.
 */
export function DiscountsPanel() {
  const { t, lang } = useAppLang();
  const ta = t.gara.admin;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["admin", "discounts"], queryFn: adminDiscounts.list, retry: false });
  const [uses, setUses] = useState<DiscountCode | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: (c: DiscountCode) => adminDiscounts.setActive(c.id, !c.active),
    onError: () => setErr(t.admin.saveError),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "discounts"] }),
  });
  function ask(c: DiscountCode) {
    setErr(null);
    void askConfirm(fmt(c.active ? ta.offConfirm : ta.onConfirm, { code: c.code }), { danger: c.active }).then((ok) => { if (ok) toggle.mutate(c); });
  }
  const discount = (c: DiscountCode) => (c.percent_off != null ? `−${c.percent_off}%` : `−${euros(c.amount_off_cents ?? 0, lang)}`);

  // Before docs/sql/27 the function is missing: the page says so instead of an error.
  if (list.isError) return <Notice tone="error">{/function|does not exist|schema cache/i.test((list.error as { message?: string } | null)?.message ?? "") ? ta.missing : t.admin.loadError}</Notice>;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <CreateForm />
      <section aria-labelledby="discounts-list" className="min-w-0 space-y-3">
        <h2 id="discounts-list" className="text-base font-bold">{ta.list}</h2>
        {err && <Notice tone="error">{err}</Notice>}
        {list.isLoading ? <Spinner /> : (list.data ?? []).length === 0 ? <Panel><EmptyState icon={<Tag className="size-8" aria-hidden />}>{ta.empty}</EmptyState></Panel> : (
          <Panel>
            <table className="w-full min-w-[40rem]">
              <thead className="border-b"><tr>{[ta.hCode, ta.hDiscount, ta.hWhere, ta.hExpires, ta.hUses, ta.hState, ta.hActions].map((h) => <th key={h} scope="col" className={headCls}>{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {(list.data ?? []).map((c) => {
                  const st = codeState(c);
                  return (
                    <tr key={c.id}>
                      <td className={cellCls}><span className="font-mono font-semibold">{c.code}</span>{c.note && <span className="mt-0.5 block max-w-[14rem] truncate text-xs text-muted-foreground" title={c.note}>{c.note}</span>}</td>
                      <td className={cn(cellCls, "whitespace-nowrap tabular-nums")}>{discount(c)}</td>
                      <td className={cellCls}>{c.event_title ?? ta.anyEvent}</td>
                      <td className={cn(cellCls, "whitespace-nowrap")}>{c.expires_at ? when(c.expires_at, lang) : ta.never}</td>
                      <td className={cn(cellCls, "tabular-nums")}>{c.max_uses != null ? fmt(ta.usesOf, { n: c.uses, max: c.max_uses }) : c.uses}</td>
                      <td className={cellCls}><Badge tone={TONE[st]}>{ta.state[st]}</Badge></td>
                      <td className={cn(cellCls, "whitespace-nowrap")}>
                        <button type="button" className={actionCls} onClick={() => setUses(c)}>{ta.seeUses}</button>
                        <button type="button" className={cn(actionCls, c.active && "text-destructive")} disabled={toggle.isPending} onClick={() => ask(c)}>{c.active ? ta.off : ta.on}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        )}
        <p className="text-xs text-muted-foreground">{ta.note2}</p>
      </section>
      <UsesSheet code={uses} onClose={() => setUses(null)} />
    </div>
  );
}

function CreateForm() {
  const { t, lang } = useAppLang();
  const ta = t.gara.admin;
  const qc = useQueryClient();
  const [d, setD] = useState<DiscountDraft>(emptyDraft);
  const [done, setDone] = useState<string | null>(null);
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  // Races with full signup that are not over: a code for a past or cancelled race would be useless.
  const options = useMemo(() => (events.data ?? []).filter((e) => e.status !== "cancelled" && (e.date_tbd || Date.parse(e.starts_at) > Date.now())), [events.data]);
  const create = useMutation({
    mutationFn: adminDiscounts.create,
    onSuccess: (_id, v) => { setDone(fmt(ta.created, { code: v.code })); setD(emptyDraft); return qc.invalidateQueries({ queryKey: ["admin", "discounts"] }); },
  });
  const checked = draftToInput(d);
  const problem = "problem" in checked ? ta.problems[checked.problem] : null;
  const set = (patch: Partial<DiscountDraft>) => { setD((x) => ({ ...x, ...patch })); setDone(null); create.reset(); };
  return (
    <Section title={ta.newTitle}>
      <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); if ("input" in checked && !create.isPending) create.mutate(checked.input); }}>
        <FormField id="dc-code" label={ta.code} hint={ta.codeHint}>
          <Input id="dc-code" value={d.code} maxLength={CODE_MAX} autoComplete="off" spellCheck={false} className="font-mono uppercase" onChange={(e) => set({ code: e.target.value })} />
        </FormField>
        <FormField id="dc-kind" label={ta.kind} group>
          <Choice labelledBy="dc-kind" value={d.kind} onChange={(kind) => set({ kind })} options={[{ value: "percent", label: ta.percent }, { value: "amount", label: ta.amount }]} />
        </FormField>
        {d.kind === "percent"
          ? <FormField id="dc-percent" label={ta.percentLabel}><Input id="dc-percent" inputMode="numeric" value={d.percent} maxLength={3} onChange={(e) => set({ percent: e.target.value })} /></FormField>
          : <FormField id="dc-euros" label={ta.amountLabel}><Input id="dc-euros" inputMode="decimal" value={d.euros} maxLength={8} placeholder={lang === "it" ? "5,00" : "5.00"} onChange={(e) => set({ euros: e.target.value })} /></FormField>}
        <FormField id="dc-event" label={ta.event} note={ta.optional}>
          <select id="dc-event" value={d.eventId} onChange={(e) => set({ eventId: e.target.value })} className={fieldCls}>
            <option value="">{ta.anyEvent}</option>
            {options.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date_tbd ? "" : ` · ${when(e.starts_at, lang)}`}</option>)}
          </select>
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="dc-expires" label={ta.expires} note={ta.optional} hint={ta.expiresHint}><Input id="dc-expires" type="datetime-local" value={d.expires} onChange={(e) => set({ expires: e.target.value })} /></FormField>
          <FormField id="dc-uses" label={ta.maxUses} note={ta.optional}><Input id="dc-uses" inputMode="numeric" value={d.maxUses} maxLength={6} onChange={(e) => set({ maxUses: e.target.value })} /></FormField>
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">{ta.maxUsesHint}</p>
        <FormField id="dc-note" label={ta.note} note={`${d.note.trim().length}/${NOTE_MAX}`}><Textarea id="dc-note" value={d.note} rows={2} onChange={(e) => set({ note: e.target.value })} /></FormField>
        {create.isError && <Notice tone="error">{ta.errors[createError(create.error)]}</Notice>}
        {done && <Notice tone="success">{done}</Notice>}
        <button type="submit" disabled={!!problem || create.isPending} className={cn(btnPrimary, "w-full")}>{problem ?? ta.create}</button>
      </form>
    </Section>
  );
}

function UsesSheet({ code, onClose }: { code: DiscountCode | null; onClose: () => void }) {
  const { t, lang } = useAppLang();
  const ta = t.gara.admin;
  const uses = useQuery({ queryKey: ["admin", "discount-uses", code?.id], queryFn: () => adminDiscounts.uses(code!.id), enabled: !!code });
  return (
    <Sheet open={code !== null} onOpenChange={(o) => { if (!o) onClose(); }} title={fmt(ta.usesTitle, { code: code?.code ?? "" })}>
      <div className="space-y-3 pb-2">
        {code?.created_by_username && <p className="text-sm text-muted-foreground">{[fmt(ta.by, { u: code.created_by_username }), when(code.created_at, lang)].join(" · ")}</p>}
        {uses.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : uses.isLoading ? <Spinner /> : (uses.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{ta.usesEmpty}</p> : (
          <ul className="divide-y rounded-xl border">
            {(uses.data ?? []).map((u) => (
              <li key={u.id} className="px-4 py-3 text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{u.username ?? t.admin.payments.deleted}</span><span className="tabular-nums">−{euros(u.discount_cents, lang)}</span></p>
                <p className="text-xs text-muted-foreground">{[u.event_title, when(u.created_at, lang), u.released_at ? ta.released : null].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
