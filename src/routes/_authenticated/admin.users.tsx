import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminService, type AdminAthlete } from "@/lib/admin/api";
import { day } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { AdminSearch, Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { AthleteSheet } from "@/components/admin/AthleteSheet";
import { actionCls, BibSheet, Chips } from "@/components/admin/extra";
import { Notice } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/users")({ head: () => ({ meta: [{ title: appDict.it.titles.adminUsers }, { name: "robots", content: "noindex" }] }), component: UsersPage });

function UsersPage() {
  const { t, lang } = useAppLang();
  const tu = t.admin.users;
  const [q, setQ] = useState("");
  const [bibOf, setBibOf] = useState<AdminAthlete | null>(null);
  const [cardOf, setCardOf] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "done" | "pending">("all");
  const athletes = useQuery({ queryKey: ["admin", "athletes"], queryFn: () => adminService.listAthletes() });
  const cities = useQuery({
    queryKey: ["admin", "cities-map"],
    queryFn: async () => {
      const { data } = await supabase.from("cities").select("id,name");
      return new Map((data ?? []).map((c) => [c.id, c.name] as const));
    },
  });

  const rows = useMemo(() => {
    const list = (athletes.data ?? []).filter((a) => filter === "all" || (filter === "done") === !!a.onboarding_completed_at);
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((a) => (a.username ?? "").toLowerCase().includes(s) || (a.email ?? "").toLowerCase().includes(s) || String(a.bib_number ?? "") === s.replace(/^#/, ""));
  }, [athletes.data, q, filter]);

  return (
    <>
      <PageHead
        title={tu.title}
        sub={fmt(tu.sub, { n: athletes.data?.length ?? 0 })}
        action={<AdminSearch value={q} onChange={setQ} placeholder={tu.search} />}
      />
      <div className="mb-4"><Chips label={tu.filter} value={filter} onChange={setFilter} options={[{ value: "all", label: tu.fAll }, { value: "done", label: tu.fDone }, { value: "pending", label: tu.fPending }]} /></div>
      {athletes.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : athletes.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState icon={<Users className="size-8" />}>{(athletes.data ?? []).length === 0 ? tu.empty : tu.noMatch}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              {/* Columns in the order of Figma F8: bib, name, email, city, sport, joined, state. */}
              <tr className="border-b">
                <th className={headCls}>{tu.bib}</th>
                <th className={headCls}>{tu.user}</th>
                <th className={headCls}>{tu.email}</th>
                <th className={headCls}>{tu.city}</th>
                <th className={headCls}>{tu.discipline}</th>
                <th className={headCls}>{tu.joined}</th>
                <th className={headCls}>{tu.onboarding}</th>
                <th className={`${headCls} text-right`}>{tu.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.user_id} className="border-b last:border-0">
                  <td className={`${cellCls} tabular-nums`}>{a.bib_number ?? "—"}</td>
                  <td className={`${cellCls} font-medium`}>
                    {/* The name of the button holds the text you see («@elenab»), so voice control finds it by what it reads. */}
                    <button type="button" onClick={() => setCardOf(a.user_id)} aria-label={fmt(t.admin.athlete.open, { u: a.username ? `@${a.username}` : a.email })} className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-primary">{a.username ? `@${a.username}` : "—"}</button>
                  </td>
                  <td className={cellCls}>{a.email}</td>
                  <td className={cellCls}>{(a.city_id && cities.data?.get(a.city_id)) || "—"}</td>
                  <td className={cellCls}>{a.discipline ? t.disc[a.discipline as "run"] : "—"}</td>
                  <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{day(a.created_at, lang)}</td>
                  <td className={cellCls}>
                    {a.onboarding_completed_at ? <Badge tone="success">{tu.done}</Badge> : <Badge>{tu.pending}</Badge>}
                  </td>
                  <td className={`${cellCls} text-right`}>
                    <button type="button" onClick={() => setBibOf(a)} className={actionCls}>{tu.changeBib}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <AthleteSheet userId={cardOf} onClose={() => setCardOf(null)} onChangeBib={() => { const a = (athletes.data ?? []).find((x) => x.user_id === cardOf); setCardOf(null); if (a) setBibOf(a); }} />
      <BibSheet athlete={bibOf} onClose={() => setBibOf(null)} />
    </>
  );
}
