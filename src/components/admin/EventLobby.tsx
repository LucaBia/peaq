import { useId, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MessageSquare, ShieldCheck } from "lucide-react";
import { errorCode, when, type AdminEvent } from "@/lib/admin/extra";
import { adminLobby, ANNOUNCEMENT_MAX, filterMessages, type AdminLobbyMessage, type LobbyFilter } from "@/lib/admin/lobby";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { lobbyWindow } from "@/lib/app/lobby";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/app/ui";
import { askConfirm } from "./confirm";
import { actionCls, btnPrimary, Card, Chips } from "./extra";
import { Badge, EmptyState, Spinner } from "./ui";

const KEY = ["admin", "lobby"] as const;
type Action = "pin" | "unpin" | "hide" | "unhide" | "dismiss";

/**
 * The lobby of a race for the organiser (Figma F6): write an announcement, pin one at the top of the chat, and
 * moderate what athletes write (hide a message, close its reports). Database side: docs/sql/21.
 */
export function EventLobby({ event }: { event: AdminEvent }) {
  const { t, lang } = useAppLang();
  const ta = t.lobby.admin;
  const qc = useQueryClient();
  const [filter, setFilter] = useState<LobbyFilter>("all");
  const list = useQuery({ queryKey: [...KEY, event.id], queryFn: () => adminLobby.messages(event.id), refetchInterval: 20_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const all = list.data ?? [];
  const reported = all.filter((m) => m.reports_open > 0).length;
  const rows = filterMessages(all, filter);
  const w = event.date_tbd ? null : lobbyWindow(event.starts_at);

  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
        {w ? fmt(ta.window, { open: when(new Date(w.opensAt).toISOString(), lang), close: when(new Date(w.closesAt).toISOString(), lang) }) : ta.windowTbd}
        {event.status !== "published" && ` ${ta.notPublished}`}
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <Announce eventId={event.id} onSent={refresh} />
          <p className="mt-4 max-w-xl text-xs text-muted-foreground">{ta.note}</p>
        </div>
        <Card title={ta.listTitle}>
          <div className="border-b px-5 py-3">
            <Chips label={ta.filter} value={filter} onChange={setFilter} options={[
              { value: "all", label: ta.fAll }, { value: "announcements", label: ta.fAnnouncements },
              { value: "reported", label: fmt(ta.fReported, { n: reported }) }, { value: "hidden", label: ta.fHidden },
            ]} />
          </div>
          {list.isError && !list.data ? <div className="p-5"><Notice tone="error">{t.admin.loadError}</Notice></div>
            : list.isLoading ? <Spinner />
            : rows.length === 0 ? <EmptyState icon={<MessageSquare className="size-8" aria-hidden />}>{all.length === 0 ? ta.empty : ta.noMatch}</EmptyState>
            : <Messages list={rows} onChange={refresh} />}
        </Card>
      </div>
    </>
  );
}

/** Messages of every race with an open report, for the moderation page: hide the message or say it is fine. */
export function LobbyReported() {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: [...KEY, "reported"], queryFn: () => adminLobby.messages() });
  return (
    <Card title={ta.reportedTitle}>
      {list.isError && !list.data ? <div className="p-5"><Notice tone="error">{t.admin.loadError}</Notice></div>
        : list.isLoading ? <Spinner />
        : (list.data ?? []).length === 0 ? <EmptyState icon={<ShieldCheck className="size-8" aria-hidden />}>{ta.reportedEmpty}</EmptyState>
        : <Messages list={list.data ?? []} showEvent onChange={() => qc.invalidateQueries({ queryKey: KEY })} />}
    </Card>
  );
}

function Announce({ eventId, onSent }: { eventId: string; onSent: () => void }) {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  const id = useId();
  const [body, setBody] = useState("");
  const [pin, setPin] = useState(false);
  const [sent, setSent] = useState(false);
  const send = useMutation({
    mutationFn: () => adminLobby.announce(eventId, body.trim(), pin),
    onSuccess: () => { setBody(""); setPin(false); setSent(true); onSent(); },
  });
  const length = body.trim().length;
  // The button, when off, says what is missing.
  const missing = length === 0 ? ta.sendEmpty : length > ANNOUNCEMENT_MAX ? fmt(ta.sendTooLong, { n: ANNOUNCEMENT_MAX }) : null;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!missing && !send.isPending) send.mutate();
  }
  return (
    <form onSubmit={submit} className="rounded-[14px] border bg-background p-5">
      <label htmlFor={id} className="text-base font-bold">{ta.newTitle}</label>
      <textarea id={id} value={body} onChange={(e) => { setBody(e.target.value); setSent(false); send.reset(); }} rows={5} placeholder={ta.newPlaceholder}
        className="mt-3 block w-full resize-y rounded-xl border bg-muted/50 p-4 text-sm outline-none placeholder:text-muted-foreground focus:border-foreground" />
      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-ring", pin && "border-primary bg-primary text-primary-foreground")}>{pin && <Check className="size-4" />}</span>
        <span><span className="font-medium">{ta.pin}</span><span className="block text-xs text-muted-foreground">{ta.pinHint}</span></span>
      </label>
      {send.isError && <div className="mt-3"><Notice tone="error">{t.admin.saveError}</Notice></div>}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        <span role="status" className="text-sm text-[#166534]">{sent ? ta.sent : ""}</span>
        <button type="submit" disabled={!!missing || send.isPending} className={btnPrimary}>{missing ?? ta.send}</button>
      </div>
    </form>
  );
}

function Messages({ list, showEvent, onChange }: { list: AdminLobbyMessage[]; showEvent?: boolean; onChange: () => void }) {
  const { t, lang } = useAppLang();
  const ta = t.lobby.admin;
  const [err, setErr] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: ({ m, what }: { m: AdminLobbyMessage; what: Action }) =>
      what === "pin" || what === "unpin" ? adminLobby.pin(m.id, what === "pin")
        : what === "dismiss" ? adminLobby.dismissReports(m.id)
        : adminLobby.hide(m.id, what === "hide"),
    onSuccess: onChange,
    // The list may be out of date (another admin acted meanwhile): read it again with the message.
    onError: (e) => { const c = errorCode(e); setErr(/not_announcement/.test(c) ? ta.errNotAnnouncement : /\bhidden\b/.test(c) ? ta.errHidden : t.admin.saveError); onChange(); },
  });
  const run = (m: AdminLobbyMessage, what: Action) => { setErr(null); act.mutate({ m, what }); };
  return (
    <>
      {err && <div className="px-5 pt-4"><Notice tone="error">{err}</Notice></div>}
      <ul className="divide-y">
        {list.map((m) => (
          <li key={m.id} className="px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="text-sm font-semibold text-foreground">{m.is_announcement ? ta.organiser : m.username ?? ta.deleted}</span>
              {!m.is_announcement && m.bib_number != null && <span className="tabular-nums">#{m.bib_number}</span>}
              <span>{when(m.created_at, lang)}</span>
              {m.pinned && <Badge tone="danger">{ta.bPinned}</Badge>}
              {m.hidden && <Badge>{ta.bHidden}</Badge>}
              {m.reports_open > 0 && <Badge tone="warning">{m.reports_open === 1 ? ta.bReports1 : fmt(ta.bReportsN, { n: m.reports_open })}</Badge>}
            </div>
            {showEvent && <Link to="/admin/events/$eventId" params={{ eventId: m.event_id }} className="mt-1 inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-2">{fmt(ta.inRace, { race: m.event_title })}</Link>}
            <p className={cn("mt-1 whitespace-pre-wrap break-words text-sm", m.hidden && "text-muted-foreground line-through")}>{m.body}</p>
            <div className="-ml-3 mt-1 flex flex-wrap gap-1">
              {m.is_announcement && !m.hidden && <button type="button" disabled={act.isPending} onClick={() => run(m, m.pinned ? "unpin" : "pin")} className={cn(actionCls, !m.pinned && "text-primary")}>{m.pinned ? ta.doUnpin : ta.doPin}</button>}
              {m.reports_open > 0 && !m.hidden && <button type="button" disabled={act.isPending} onClick={() => run(m, "dismiss")} className={actionCls}>{ta.doDismiss}</button>}
              {m.hidden
                ? <button type="button" disabled={act.isPending} onClick={() => run(m, "unhide")} className={actionCls}>{ta.doUnhide}</button>
                : <button type="button" disabled={act.isPending} onClick={() => { void askConfirm(ta.hideConfirm, { danger: true }).then((ok) => { if (ok) run(m, "hide"); }); }} className={cn(actionCls, "text-destructive")}>{ta.doHide}</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
