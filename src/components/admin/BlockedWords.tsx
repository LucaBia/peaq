import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminBlockedWords, cleanWord, isInvalidWord, WORD_MAX, wordProblem } from "@/lib/admin/blockedWords";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { Notice } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnPrimary } from "./extra";
import { Input, labelAbove } from "./form";
import { EmptyState, Panel } from "./ui";

/**
 * «Parole vietate» (docs/sql/49), in Admin › Segnalazioni: the list the database checks before an athlete's text is
 * published, a field to add a word and «Togli» next to each one (with a confirmation). Hidden until that script is on
 * the database, like the other sections of the page that came later.
 */
export function BlockedWords() {
  const { t } = useAppLang();
  const tw = t.admin.moderation.words;
  const qc = useQueryClient();
  const [word, setWord] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "muted"; text: string } | null>(null);
  const list = useQuery({ queryKey: ["admin", "blocked-words"], queryFn: adminBlockedWords.list, retry: false });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "blocked-words"] });
  const add = useMutation({
    mutationFn: (w: string) => adminBlockedWords.add(w),
    onSuccess: (added, w) => { setMsg(added ? { tone: "success", text: fmt(tw.added, { word: w }) } : { tone: "muted", text: fmt(tw.already, { word: w }) }); setWord(""); refresh(); },
    onError: (e) => setMsg({ tone: "error", text: isInvalidWord(e) ? tw.invalid : t.admin.saveError }),
  });
  const remove = useMutation({
    mutationFn: (w: string) => adminBlockedWords.remove(w),
    onSuccess: (_removed, w) => { setMsg({ tone: "success", text: fmt(tw.removed, { word: w }) }); refresh(); },
    onError: () => { setMsg({ tone: "error", text: t.admin.saveError }); refresh(); },
  });
  if (!list.data) return null;

  const problem = wordProblem(word);
  const busy = add.isPending || remove.isPending;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (problem || busy) return;
    setMsg(null);
    add.mutate(cleanWord(word));
  };
  const askRemove = async (w: string) => {
    if (!(await askConfirm(fmt(tw.confirmRemove, { word: w }), { danger: true, yes: tw.remove }))) return;
    setMsg(null);
    remove.mutate(w);
  };

  return (
    <section className="mt-8" aria-labelledby="blocked-words-title">
      <h2 id="blocked-words-title" className="text-lg font-normal">{tw.title}</h2>
      <p className="mb-3 mt-1 max-w-2xl text-sm text-muted-foreground">{tw.sub}</p>
      <form onSubmit={submit} className="mb-4 flex max-w-xl flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label htmlFor="blocked-word" className={labelAbove}>{tw.label}</label>
          <Input id="blocked-word" value={word} onChange={(e) => setWord(e.target.value)} maxLength={WORD_MAX + 10} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </div>
        <button type="submit" disabled={!!problem || busy} className={btnPrimary}>{problem ? tw[problem] : tw.add}</button>
      </form>
      {msg && <div className="mb-4 max-w-xl"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <Panel>
        {list.data.length === 0 ? <EmptyState>{tw.empty}</EmptyState> : (
          <>
            <p className="border-b px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{list.data.length === 1 ? tw.count1 : fmt(tw.count, { n: list.data.length })}</p>
            <ul aria-label={tw.list} className="grid gap-x-6 px-4 py-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.data.map((w) => (
                <li key={w.word} className="flex min-w-0 items-center justify-between gap-2 border-b py-1 last:border-0">
                  <span className="min-w-0 break-words text-sm font-medium">{w.word}</span>
                  <button type="button" disabled={busy} onClick={() => askRemove(w.word)} aria-label={fmt(tw.removeNamed, { word: w.word })} className={`${actionCls} text-destructive`}>{tw.remove}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </section>
  );
}
