import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { appDict } from "@/lib/app/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield, UserPlus, X } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { Badge, cellCls, EmptyState, headCls, PageHead, Panel, Spinner } from "@/components/admin/ui";
import { askConfirm } from "@/components/admin/confirm";
import { actionCls, btnOutline, btnPrimary, PickList } from "@/components/admin/extra";
import { Notice, SearchBox, Sheet } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin/admins")({ head: () => ({ meta: [{ title: appDict.it.titles.adminAdmins }, { name: "robots", content: "noindex" }] }), component: AdminsPage });

function AdminsPage() {
  const { t } = useAppLang();
  const ta = t.admin.admins;
  const qc = useQueryClient();
  const admins = useQuery({ queryKey: ["admin", "admins"], queryFn: () => adminService.listAdmins() });
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  // Two places for errors: revoking happens on the page, granting inside the sheet (which covers the page).
  const [err, setErr] = useState<string | null>(null);
  const [pickErr, setPickErr] = useState<string | null>(null);
  // The athlete tapped in the sheet, waiting for the admin to confirm (inside the sheet: a dialog drawn outside it
  // can't be clicked while the sheet is open).
  const [chosen, setChosen] = useState<{ value: string; name: string } | null>(null);
  const question = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (chosen) question.current?.focus(); }, [chosen]);
  const athletes = useQuery({ queryKey: ["admin", "athletes"], queryFn: () => adminService.listAthletes(), enabled: picking });
  const closePicker = () => { setPicking(false); setQ(""); setPickErr(null); setChosen(null); };
  // The athlete card shows who is an admin too.
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "admins"] }); qc.invalidateQueries({ queryKey: ["admin", "athlete"] }); };

  const grant = useMutation({
    mutationFn: (userId: string) => adminService.setAdmin(userId, true),
    onSuccess: () => { refresh(); closePicker(); },
    onError: () => setPickErr(t.admin.saveError),
  });
  const revoke = useMutation({
    mutationFn: (userId: string) => adminService.setAdmin(userId, false),
    onSuccess: refresh,
    onError: (e) => {
      const m = (e as { message?: string })?.message ?? "";
      setErr(m.includes("last_admin") ? ta.lastAdmin : t.admin.saveError);
    },
  });

  const adminIds = useMemo(() => new Set((admins.data ?? []).map((a) => a.user_id)), [admins.data]);
  const options = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (athletes.data ?? [])
      .filter((a) => !adminIds.has(a.user_id))
      .filter((a) => !s || (a.username ?? "").toLowerCase().includes(s) || (a.email ?? "").toLowerCase().includes(s))
      .slice(0, 40)
      .map((a) => ({ value: a.user_id, name: a.username ? `@${a.username}` : a.email, label: a.username ? `@${a.username}` : ta.noUsername, sub: a.email }));
  }, [athletes.data, q, adminIds, ta.noUsername]);
  // A tap on a row is not enough to hand over the whole panel: the admin confirms, reading who it is.
  function pick(userId: string) {
    const who = options.find((o) => o.value === userId);
    if (!who || grant.isPending) return;
    setPickErr(null);
    setChosen({ value: who.value, name: who.name });
  }

  return (
    <>
      <PageHead
        title={ta.title}
        sub={ta.sub}
        action={
          <button type="button" onClick={() => { setErr(null); setPicking(true); }} className={btnPrimary}>
            <UserPlus className="size-4" aria-hidden />
            {ta.add}
          </button>
        }
      />
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}
      {admins.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : admins.isLoading ? (
        <Spinner />
      ) : (admins.data ?? []).length === 0 ? (
        <Panel>
          <EmptyState icon={<Shield className="size-8" aria-hidden />}>{ta.empty}</EmptyState>
        </Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{ta.user}</th>
                <th className={headCls}>{ta.email}</th>
                <th className={`${headCls} text-right`}>{ta.actions}</th>
              </tr>
            </thead>
            <tbody>
              {(admins.data ?? []).map((a) => (
                <tr key={a.user_id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium`}>
                    {a.username ? `@${a.username}` : ta.noUsername} <Badge tone="success">admin</Badge>
                  </td>
                  <td className={cellCls}>{a.email}</td>
                  <td className={cellCls}>
                    <div className="flex justify-end">
                      <button type="button" disabled={revoke.isPending} onClick={() => { setErr(null); void askConfirm(fmt(ta.removeConfirm, { u: a.username ? `@${a.username}` : a.email }), { danger: true }).then((ok) => { if (ok) revoke.mutate(a.user_id); }); }} className={cn(actionCls, "text-destructive")}>
                        <X className="size-4" aria-hidden />
                        {ta.remove}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <Sheet open={picking} onOpenChange={(o) => { if (!o) closePicker(); }} title={ta.pickTitle}>
        {chosen ? (
          <div className="space-y-4 px-6 pb-2">
            <p ref={question} tabIndex={-1} className="whitespace-pre-line text-base leading-relaxed outline-none">{fmt(ta.grantConfirm, { u: chosen.name })}</p>
            {pickErr && <Notice tone="error">{pickErr}</Notice>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={grant.isPending} onClick={() => { setPickErr(null); setChosen(null); }} className={btnOutline}>{t.set.cancel}</button>
              <button type="button" disabled={grant.isPending} onClick={() => grant.mutate(chosen.value)} className={btnPrimary}>{t.admin.confirm}</button>
            </div>
          </div>
        ) : <SearchBox value={q} onChange={setQ} placeholder={ta.pickSearch} />}
        {chosen ? null : athletes.isError ? <div className="px-6 pb-4"><Notice tone="error">{t.admin.loadError}</Notice></div>
          : athletes.isLoading ? <Spinner />
          : options.length === 0 ? <p className="px-6 py-4 text-sm text-muted-foreground">{t.common.noResults}</p>
          : <PickList label={ta.pickTitle} options={options} onSelect={pick} disabled={grant.isPending} />}
      </Sheet>
    </>
  );
}
