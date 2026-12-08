import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { z } from "zod";
import { adminExtra, when } from "@/lib/admin/extra";
import { adminMessages, messageError, messageProblem, messageRecipients, MESSAGE_MAX } from "@/lib/admin/messages";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { PageHead, Spinner } from "@/components/admin/ui";
import { askConfirm } from "@/components/admin/confirm";
import { btnPrimary, Card } from "@/components/admin/extra";
import { fieldCls, FormField, Section, Textarea } from "@/components/admin/form";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/notifications")({ head: () => ({ meta: [{ title: appDict.it.titles.adminMessages }, { name: "robots", content: "noindex" }] }), validateSearch: z.object({ event: z.string().uuid().optional() }), component: MessagesPage });

/**
 * «Messaggio agli iscritti di una gara» (Figma «Admin» F10b, the only part of the notifications that is priority 1):
 * a text for whoever holds a spot in one race, shown in the app's inbox. No push, no email, no filters, no
 * scheduling, no variables in the text: none of that exists yet. `?event=` opens the page on that race.
 */
function MessagesPage() {
  const { t, lang } = useAppLang();
  const tn = t.admin.notify;
  const qc = useQueryClient();
  const preset = Route.useSearch().event ?? null;
  const [eventId, setEventId] = useState<string | null>(preset);
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<number | null>(null);
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  // Published races, newest first; the one asked for in the address stays in the list whatever its status.
  const options = useMemo(() => (events.data ?? []).filter((e) => e.status === "published" || e.id === preset), [events.data, preset]);
  const chosen = options.find((e) => e.id === eventId) ?? null;
  const regs = useQuery({ queryKey: ["admin", "registrations", eventId], queryFn: () => adminExtra.registrations(eventId!), enabled: !!eventId });
  const recipients = regs.data ? messageRecipients(regs.data) : null;
  const sent = useQuery({ queryKey: ["admin", "messages"], queryFn: () => adminMessages.sent() });
  const send = useMutation({
    mutationFn: () => adminMessages.send(eventId!, body.trim()),
    onSuccess: (n) => { setSentTo(n); setBody(""); void qc.invalidateQueries({ queryKey: ["admin", "messages"] }); },
    onError: (e) => { const c = messageError(e); setErr(c === "noRecipients" ? tn.errNoRecipients : c === "notFound" ? tn.errNotFound : c === "tooLong" ? tn.tooLong : c === "empty" ? tn.needText : t.admin.saveError); },
  });
  const problem = messageProblem(chosen?.id ?? null, body, recipients);
  const label = problem ? tn[problem] : recipients === 1 ? tn.send1 : fmt(tn.send, { n: recipients ?? "…" });
  function submit() {
    if (problem || !chosen || send.isPending) return;
    setErr(null); setSentTo(null);
    void askConfirm(fmt(recipients === 1 ? tn.confirm1 : tn.confirm, { n: recipients ?? "…", e: chosen.title, m: body.trim() })).then((ok) => { if (ok) send.mutate(); });
  }

  return (
    <>
      <PageHead title={tn.title} sub={tn.sub} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title={tn.title}>
          {events.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : events.isLoading ? <Spinner /> : (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <FormField id="msg-event" label={tn.event}>
                <select id="msg-event" value={chosen?.id ?? ""} onChange={(e) => { setEventId(e.target.value || null); setErr(null); setSentTo(null); }} className={fieldCls}>
                  <option value="">{options.length === 0 ? tn.noEvents : tn.pick}</option>
                  {options.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date_tbd ? "" : ` · ${when(e.starts_at, lang)}`}</option>)}
                </select>
              </FormField>
              {chosen && (regs.isError ? <Notice tone="error">{t.admin.loadError}</Notice> : recipients === null ? null
                : <Notice>{recipients === 0 ? tn.recipientsNone : recipients === 1 ? tn.recipients1 : fmt(tn.recipients, { n: recipients })}</Notice>)}
              <FormField id="msg-body" label={tn.text} note={`${body.trim().length}/${MESSAGE_MAX}`} hint={tn.textHint}>
                <Textarea id="msg-body" value={body} onChange={(e) => { setBody(e.target.value); setErr(null); setSentTo(null); }} rows={5} aria-invalid={body.trim().length > MESSAGE_MAX} />
              </FormField>
              {err && <Notice tone="error">{err}</Notice>}
              {sentTo != null && <Notice tone="success">{sentTo === 1 ? tn.sent1 : fmt(tn.sent, { n: sentTo })}</Notice>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="submit" disabled={!!problem || send.isPending} className={btnPrimary}><Send className="size-4" aria-hidden />{label}</button>
                {chosen && <Link to="/admin/events/$eventId" params={{ eventId: chosen.id }} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-2">{t.admin.events.open}: {chosen.title}</Link>}
              </div>
              <p className="text-xs text-muted-foreground">{tn.lobbyNote}</p>
            </form>
          )}
        </Section>

        <Card title={tn.history}>
          {sent.isError ? <div className="p-5"><Notice tone="error">{t.admin.loadError}</Notice></div> : sent.isLoading ? <Spinner /> : (sent.data ?? []).length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">{tn.historyEmpty}</p>
          ) : (
            <ul className="max-h-[32rem] divide-y overflow-y-auto">
              {(sent.data ?? []).map((m) => (
                <li key={m.id} className="px-5 py-3">
                  <p className="text-xs text-muted-foreground">{[when(m.created_at, lang), m.event_title, m.recipients != null ? m.recipients === 1 ? tn.to1 : fmt(tn.to, { n: m.recipients }) : null, m.actor_username ? fmt(tn.by, { u: m.actor_username }) : null].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 whitespace-pre-line text-sm">{m.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
