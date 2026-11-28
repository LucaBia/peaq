import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Calendar, ChevronRight, ImageOff, Plus } from "lucide-react";
import { adminExtra, when, type AdminEvent } from "@/lib/admin/extra";
import { eventImageUrl } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { AdminSearch, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { btnPrimary, Chips, EventStatusBadge } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/events")({ component: EventsPage });

type Filter = "all" | "published" | "draft" | "cancelled";

/** All the races, newest first: a row opens the race (details and athletes). Creating and editing happen on that page. */
function EventsPage() {
  const { t, lang } = useAppLang();
  const te = t.admin.events;
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const events = useQuery({ queryKey: ["admin", "events"], queryFn: adminExtra.events });
  const counts = useQuery({ queryKey: ["admin", "counts"], queryFn: adminExtra.counts });
  const taken = useMemo(() => new Map((counts.data ?? []).map((c) => [c.event_id, c.confirmed])), [counts.data]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (events.data ?? [])
      .filter((e) => filter === "all" || e.status === filter)
      .filter((e) => !s || e.title.toLowerCase().includes(s) || (e.location ?? "").toLowerCase().includes(s));
  }, [events.data, filter, q]);
  const tags = (e: AdminEvent) => [e.invite_only ? te.inviteOnly : null, e.price_cents === 0 ? te.free : null, e.signup_open ? te.signupOpen : null].filter(Boolean).join(" · ");

  return (
    <>
      <PageHead title={te.title} sub={te.sub} action={<Link to="/admin/events/$eventId" params={{ eventId: "new" }} className={btnPrimary}><Plus className="size-4" aria-hidden />{te.new}</Link>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Chips label={te.filter} value={filter} onChange={setFilter} options={[{ value: "all", label: te.fAll }, { value: "published", label: te.fPublished }, { value: "draft", label: te.fDraft }, { value: "cancelled", label: te.fCancelled }]} />
        <AdminSearch value={q} onChange={setQ} placeholder={te.search} />
      </div>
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
                <th className={headCls}>{te.colStatus}</th>
                <th className={headCls}><span className="sr-only">{te.open}</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id} className="relative border-b transition-colors last:border-0 hover:bg-muted/60">
                  <td className={cellCls}>
                    <div className="flex items-center gap-3">
                      {e.image_path
                        ? <img src={eventImageUrl(e.image_path)} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                        : <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImageOff className="size-4" aria-hidden /></span>}
                      <div className="min-w-0">
                        {/* The link stretches over the whole row. */}
                        <Link to="/admin/events/$eventId" params={{ eventId: e.id }} className="font-medium after:absolute after:inset-0">{e.title}</Link>
                        <span className="block truncate text-xs text-muted-foreground">{[e.location, tags(e)].filter(Boolean).join(" · ") || "—"}</span>
                      </div>
                    </div>
                  </td>
                  <td className={`${cellCls} whitespace-nowrap`}>{e.date_tbd ? <span className="text-muted-foreground">{te.dateTbd}</span> : when(e.starts_at, lang)}</td>
                  <td className={cellCls}>{t.disc[e.discipline as "run"] ?? e.discipline}</td>
                  <td className={`${cellCls} tabular-nums`}>{taken.get(e.id) ?? 0}{e.capacity != null && <span className="text-muted-foreground"> / {e.capacity}</span>}</td>
                  <td className={cellCls}><EventStatusBadge status={e.status} /></td>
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
