import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { Calendar, ChevronRight, ImageOff, Plus } from "lucide-react";
import { adminExtra, signupFromApp, signupIsOpen, when, type AdminEvent } from "@/lib/admin/extra";
import { adminEventsState, eventState, matchesFilter, type EventFilter } from "@/lib/admin/eventState";
import { eventImageUrl } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { AdminSearch, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { btnPrimary, Chips, EventStateBadge } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/events")({ head: () => ({ meta: [{ title: appDict.it.titles.adminEvents }, { name: "robots", content: "noindex" }] }), component: EventsPage });

/** All the races, newest first: a row opens the race (details and athletes). Creating and editing happen on that page. */
function EventsPage() {
  const { t, lang } = useAppLang();
  const te = t.admin.events;
  const navigate = useNavigate();
  const [filter, setFilter] = useState<EventFilter>("all");
  const [q, setQ] = useState("");
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  const counts = useQuery({ queryKey: ["admin", "counts"], queryFn: adminExtra.counts });
  // Places taken (also who has to pay) and published results, from docs/sql/40; until that script is on the database
  // the list falls back to the confirmed athletes it already counts and finishes a race by the clock alone.
  const stateRows = useQuery({ queryKey: ["admin", "events-state"], queryFn: adminEventsState.list, retry: false });
  const taken = useMemo(() => new Map((counts.data ?? []).map((c) => [c.event_id, c.confirmed])), [counts.data]);
  const stateOf = useMemo(() => {
    const byId = new Map((stateRows.data ?? []).map((r) => [r.event_id, r]));
    return (e: AdminEvent) => { const r = byId.get(e.id); return eventState(e, { taken: r ? r.taken : counts.isSuccess ? taken.get(e.id) ?? 0 : null, hasResults: r?.has_results ?? false }); };
  }, [stateRows.data, counts.isSuccess, taken]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (events.data ?? [])
      .filter((e) => matchesFilter(stateOf(e).key, filter))
      .filter((e) => !s || e.title.toLowerCase().includes(s) || (e.location ?? "").toLowerCase().includes(s));
  }, [events.data, filter, q, stateOf]);
  // Open or closed is said only where it means something: a published race athletes confirm (or sign up to) from the app.
  const signup = (e: AdminEvent) => {
    const tr = t.admin.roster;
    if (e.status !== "published" || !signupFromApp(e)) return null;
    return e.signup_mode === "register" ? (signupIsOpen(e) ? tr.regOpen : tr.regClosed) : signupIsOpen(e) ? tr.open : tr.closed;
  };
  const tags = (e: AdminEvent) => [e.invite_only ? te.inviteOnly : null, e.price_cents === 0 ? te.free : null, signup(e)].filter(Boolean).join(" · ");

  return (
    <>
      <PageHead title={te.title} sub={te.sub} action={<Link to="/admin/events/$eventId" params={{ eventId: "new" }} className={btnPrimary}><Plus className="size-4" aria-hidden />{te.new}</Link>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Chips label={te.filter} value={filter} onChange={setFilter} options={[{ value: "all", label: te.fAll }, { value: "upcoming", label: te.fUpcoming }, { value: "finished", label: te.fFinished }, { value: "draft", label: te.fDraft }, { value: "cancelled", label: te.fCancelled }]} />
        <AdminSearch value={q} onChange={setQ} placeholder={te.search} />
      </div>
      {counts.isError && <div className="mb-4"><Notice tone="error">{te.countsError}</Notice></div>}
      {events.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : events.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Panel><EmptyState icon={<Calendar className="size-8" aria-hidden />}>{(events.data ?? []).length === 0 ? te.empty : te.emptyFilter}</EmptyState></Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{te.colTitle}</th>
                <th className={headCls}>{te.colDate}</th>
                <th className={headCls}>{te.colDiscipline}</th>
                <th className={headCls}>{te.colAthletes}</th>
                <th className={headCls}>{te.colMin}</th>
                <th className={headCls}>{te.colStatus}</th>
                <th className={headCls}><span className="sr-only">{te.open}</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                // The whole row opens the race with a click (a link stretched over a <tr> breaks in Safari); the title
                // stays a real link for the keyboard. A click on that link, or one that ends a text selection, is left alone.
                <tr
                  key={e.id}
                  onClick={(ev) => { if (!(ev.target as HTMLElement).closest("a") && !window.getSelection()?.toString()) navigate({ to: "/admin/events/$eventId", params: { eventId: e.id } }); }}
                  className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/60"
                >
                  <td className={cellCls}>
                    <div className="flex items-center gap-3">
                      {e.image_path
                        ? <img src={eventImageUrl(e.image_path)} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                        : <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImageOff className="size-4" aria-hidden /></span>}
                      <div className="min-w-0">
                        <Link to="/admin/events/$eventId" params={{ eventId: e.id }} className="font-medium underline-offset-2 hover:underline">{e.title}</Link>
                        <span className="block truncate text-xs text-muted-foreground">{[e.location, tags(e)].filter(Boolean).join(" · ") || "—"}</span>
                      </div>
                    </div>
                  </td>
                  <td className={`${cellCls} whitespace-nowrap`}>{e.date_tbd ? <span className="text-muted-foreground">{te.dateTbd}</span> : when(e.starts_at, lang)}</td>
                  <td className={cellCls}>{t.disc[e.discipline as "run"] ?? e.discipline}</td>
                  <td className={`${cellCls} tabular-nums`}>{counts.isSuccess ? taken.get(e.id) ?? 0 : "—"}{e.capacity != null && <span className="text-muted-foreground"> / {e.capacity}</span>}</td>
                  {/* The minimum of participants, as in Figma F1: nothing checks it by itself, the admin decides (8 Dec). */}
                  <td className={`${cellCls} tabular-nums`}>{e.min_participants ?? "—"}</td>
                  <td className={cellCls}><EventStateBadge state={stateOf(e)} /></td>
                  <td className={`${cellCls} text-right text-muted-foreground`}><ChevronRight className="ml-auto size-4" aria-hidden /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
