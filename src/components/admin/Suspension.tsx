import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { day } from "@/lib/admin/extra";
import { adminPeople, SUSPEND_REASON_MAX, SUSPEND_REASON_MIN, suspensionError } from "@/lib/admin/people";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { FormField, Textarea } from "./form";
import { btnOutline, btnPrimary } from "./extra";
import { Badge } from "./ui";

/**
 * Suspension of an account, inside the athlete card (docs/sql/31): who is suspended, since when and why; suspend with a
 * reason, lift with an optional note. Both go to the activity log. Rating, XP and bib are never touched. Until script 31
 * is on the database the block says it can't be read and the rest of the card works as before.
 */
export function SuspensionBlock({ userId, username }: { userId: string; username: string }) {
  const { t, lang } = useAppLang();
  const ts = t.persone31.admin;
  const qc = useQueryClient();
  const key = ["admin", "athlete", userId, "suspension"];
  const q = useQuery({ queryKey: key, queryFn: () => adminPeople.suspension(userId), retry: false });
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const done = () => { setOpen(false); setText(""); void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["admin", "reports"] }); };
  const suspend = useMutation({ mutationFn: () => adminPeople.suspend(userId, text), onSuccess: done });
  const lift = useMutation({ mutationFn: () => adminPeople.lift(userId, text), onSuccess: done });
  const busy = suspend.isPending || lift.isPending;
  const failed = suspend.error ?? lift.error;
  const why = failed ? suspensionError(failed) : null;

  if (q.isError) return <Notice>{ts.loadError}</Notice>;
  if (!q.data) return <p className="text-sm text-muted-foreground">{t.common.loading}</p>;
  const a = q.data.active;
  const len = text.trim().length;
  // The button, when off, says what is missing.
  const missing = !a ? (len < SUSPEND_REASON_MIN ? ts.reasonNeed : len > SUSPEND_REASON_MAX ? ts.reasonLong : null) : len > SUSPEND_REASON_MAX ? ts.errors.invalid_note : null;

  return (
    <div className="space-y-3">
      {a ? (
        <div className="space-y-1 text-sm">
          <p className="flex flex-wrap items-center gap-2"><Badge tone="danger">{ts.badge}</Badge><span className="font-medium">{a.by ? fmt(ts.active, { d: day(a.at, lang), by: a.by }) : fmt(ts.activeNoBy, { d: day(a.at, lang) })}</span></p>
          <p className="break-words text-muted-foreground">{a.reason}</p>
        </div>
      ) : <p className="text-sm text-muted-foreground">{ts.none}</p>}
      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setText(""); suspend.reset(); lift.reset(); }} className={btnOutline}>{a ? ts.lift : ts.suspend}</button>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!missing && !busy) (a ? lift : suspend).mutate(); }}>
          <FormField id="suspension-text" label={a ? ts.noteLabel : ts.reasonLabel} note={`${len}/${SUSPEND_REASON_MAX}`} hint={a ? undefined : ts.reasonHint}>
            <Textarea id="suspension-text" value={text} placeholder={a ? ts.notePh : ts.reasonPh} onChange={(e) => { setText(e.target.value); suspend.reset(); lift.reset(); }} aria-invalid={len > SUSPEND_REASON_MAX} />
          </FormField>
          {!a && <p className="text-xs text-muted-foreground">{ts.effects}</p>}
          {failed && <Notice tone="error">{why ? ts.errors[why] : t.admin.saveError}</Notice>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!!missing || busy} className={cn(btnPrimary, !a && !missing && "bg-destructive hover:bg-destructive/90")}>{missing ?? fmt(a ? ts.liftConfirm : ts.confirm, { u: username })}</button>
            <button type="button" onClick={() => setOpen(false)} disabled={busy} className={btnOutline}>{t.common.back}</button>
          </div>
        </form>
      )}
      {q.data.history.length > 0 && (
        <div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ts.history}</p>
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {q.data.history.map((h, i) => <li key={i} className="break-words">{fmt(ts.historyLine, { a: day(h.at, lang), b: day(h.lifted_at, lang), r: h.reason })}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
