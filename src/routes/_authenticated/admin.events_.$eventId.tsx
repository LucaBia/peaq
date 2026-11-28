import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { adminExtra, when, type EventStatus } from "@/lib/admin/extra";
import { useAppLang } from "@/lib/app/i18n";
import { EmptyState, Panel, Spinner } from "@/components/admin/ui";
import { btnOutline, btnPrimary, Chips, EventStatusBadge } from "@/components/admin/extra";
import { EventForm } from "@/components/admin/EventForm";
import { EventRoster } from "@/components/admin/EventRoster";
import { Notice } from "@/components/app/ui";

// "events_" keeps this page a sibling of the list (as in the athlete app) instead of nesting it inside the list.
export const Route = createFileRoute("/_authenticated/admin/events_/$eventId")({ component: EventPage });

type Tab = "details" | "athletes";

/** One race: the form with every field, and its athletes. `/admin/events/new` is the empty form. */
function EventPage() {
  const { eventId } = Route.useParams();
  const isNew = eventId === "new";
  const { t, lang } = useAppLang();
  const te = t.admin.events;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("details");
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const event = useQuery({ queryKey: ["admin", "event", eventId], queryFn: () => adminExtra.event(eventId), enabled: !isNew });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "event", eventId] }); qc.invalidateQueries({ queryKey: ["admin", "events"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); qc.invalidateQueries({ queryKey: ["events"] }); };

  const setStatus = useMutation({ mutationFn: (status: EventStatus) => adminExtra.patchEvent(eventId, { status }), onSuccess: refresh, onError: () => setErr(t.admin.loadError) });
  const del = useMutation({
    mutationFn: () => adminExtra.deleteEvent(eventId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "events"] }); navigate({ to: "/admin/events" }); },
    onError: (e) => setErr(/foreign key/.test((e as { message?: string })?.message ?? "") ? te.delHasAthletes : t.admin.loadError),
  });
  const ask = (text: string, run: () => void) => { setErr(null); if (confirm(text)) run(); };

  const e = event.data;
  const back = <Link to="/admin/events" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden />{te.back}</Link>;

  if (isNew) return (
    <>
      {back}
      <h1 className="mb-6 text-2xl font-bold tracking-tight">{te.new}</h1>
      <EventForm event={null} onSaved={(id) => { qc.invalidateQueries({ queryKey: ["admin", "events"] }); navigate({ to: "/admin/events/$eventId", params: { eventId: id } }); }} />
    </>
  );
  if (event.isLoading) return <Spinner />;
  if (event.isError) return <>{back}<Notice tone="error">{t.admin.loadError}</Notice></>;
  if (!e) return <>{back}<Panel><EmptyState>{te.notFound}</EmptyState></Panel></>;

  const busy = setStatus.isPending || del.isPending;
  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{e.title}</h1>
            <EventStatusBadge status={e.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{[e.date_tbd ? te.dateTbd : when(e.starts_at, lang), e.location].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {e.status === "published" && <Link to="/app/events/$eventId" params={{ eventId: e.id }} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-primary hover:bg-[#ebf0ff]"><ExternalLink className="size-4" aria-hidden />{t.admin.backToApp}</Link>}
          {e.status !== "published" && <button type="button" disabled={busy} onClick={() => ask(te.delConfirm, () => del.mutate())} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-destructive hover:bg-muted disabled:opacity-60">{te.del}</button>}
          {e.status === "published" && <button type="button" disabled={busy} onClick={() => ask(te.cancelConfirm, () => setStatus.mutate("cancelled"))} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-destructive hover:bg-muted disabled:opacity-60">{te.cancel}</button>}
          {e.status === "published" && <button type="button" disabled={busy} onClick={() => ask(te.unpublishConfirm, () => setStatus.mutate("draft"))} className={btnOutline}>{te.unpublish}</button>}
          {e.status === "cancelled" && <button type="button" disabled={busy} onClick={() => { setErr(null); setStatus.mutate("draft"); }} className={btnOutline}>{te.restore}</button>}
          {e.status === "draft" && <button type="button" disabled={busy} onClick={() => ask(te.publishConfirm, () => setStatus.mutate("published"))} className={btnPrimary}>{te.publish}</button>}
        </div>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      <div className="mb-6"><Chips label={te.tabs} value={tab} onChange={setTab} options={[{ value: "details", label: te.tabDetails }, { value: "athletes", label: te.tabAthletes }]} /></div>
      {tab === "details"
        ? <EventForm key={`${e.id}:${e.updated_at}:${JSON.stringify(e.event_waves)}`} event={e} saved={saved} onSaved={() => { setSaved(true); refresh(); }} />
        : <EventRoster event={e} />}
    </>
  );
}
