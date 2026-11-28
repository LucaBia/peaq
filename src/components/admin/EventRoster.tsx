import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, UserPlus, Users } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, day, errorCode, inRace, registrationsCsv, type AdminEvent, type Registration, type RegistrationStatus } from "@/lib/admin/extra";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { leagueColorVar, leagueInk, type League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Notice, OptionList, SearchBox, Sheet } from "@/components/app/ui";
import { AdminSearch, Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";
import { btnOutline, btnPrimary, LeagueChip } from "./extra";

const actionCls = "inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium hover:bg-muted disabled:opacity-60";

/** The athletes of a race: who is in, with which start; check-in on race day; add or remove by hand; the open/closed switch. */
export function EventRoster({ event }: { event: AdminEvent }) {
  const { t, lang } = useAppLang();
  const tr = t.admin.roster;
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "registrations", event.id], queryFn: () => adminExtra.registrations(event.id) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "registrations", event.id] }); qc.invalidateQueries({ queryKey: ["admin", "counts"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); };
  const explain = (e: unknown) => { const c = errorCode(e); setErr(/\bfull\b/.test(c) ? tr.full : /invalid_league/.test(c) ? tr.invalidLeague : tr.error); };

  const setOpen = useMutation({
    mutationFn: (open: boolean) => adminExtra.patchEvent(event.id, { signup_open: open }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "event", event.id] }); qc.invalidateQueries({ queryKey: ["admin", "events"] }); qc.invalidateQueries({ queryKey: ["events"] }); },
    onError: explain,
  });
  const setStatus = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: RegistrationStatus }) => adminExtra.setRegistration(event.id, userId, status),
    onSuccess: refresh,
    onError: explain,
  });
  const act = (userId: string, status: RegistrationStatus) => { setErr(null); setStatus.mutate({ userId, status }); };

  const all = useMemo(() => list.data ?? [], [list.data]);
  const inside = all.filter((r) => inRace(r.status));
  const present = all.filter((r) => r.status === "checked_in").length;
  const leagues = event.event_waves.flatMap((w) => w.leagues);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((r) => [r.username, r.first_name, r.last_name, r.email, r.bib_number != null ? String(r.bib_number) : ""].some((v) => (v ?? "").toLowerCase().includes(s)));
  }, [all, q]);

  function download() {
    const url = URL.createObjectURL(new Blob([registrationsCsv(all)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `iscritti-${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gara"}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  const badge = (r: Registration) =>
    r.status === "checked_in" ? <Badge tone="success">{tr.stCheckedIn}</Badge>
    : r.status === "confirmed" ? <Badge>{tr.stConfirmed}</Badge>
    : r.status === "cancelled_by_admin" ? <Badge tone="danger">{tr.stCancelledAdmin}</Badge>
    : r.status === "cancelled_by_user" ? <Badge tone="warning">{tr.stCancelledUser}</Badge>
    : <Badge>{r.status}</Badge>;
  const choose = event.signup_mode === "choose_league";
  const published = event.status === "published";

  return (
    <>
      <div className="mb-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border bg-background p-5">
          {!choose ? (
            <p className="text-sm text-muted-foreground">{tr.noSignup}</p>
          ) : (
            <>
              <div className="min-w-0">
                <Badge tone={event.signup_open ? "success" : "neutral"}>{event.signup_open ? tr.open : tr.closed}</Badge>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">{event.signup_open ? tr.openSub : tr.closedSub}</p>
              </div>
              <button
                type="button"
                disabled={setOpen.isPending || (!published && !event.signup_open)}
                onClick={() => { setErr(null); if (confirm(event.signup_open ? tr.closeConfirm : tr.openConfirm)) setOpen.mutate(!event.signup_open); }}
                className={event.signup_open ? btnOutline : btnPrimary}
              >
                {event.signup_open ? tr.doClose : published ? tr.doOpen : tr.needPublished}
              </button>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 rounded-[14px] border bg-background p-5">
          <div>
            <p className="text-sm text-muted-foreground">{tr.confirmed}</p>
            <p className="mt-1 text-4xl font-bold tabular-nums leading-none">{inside.length}{event.capacity != null && <span className="text-lg text-muted-foreground"> / {event.capacity}</span>}</p>
            <p className="mt-2 text-xs text-muted-foreground">{event.capacity != null ? fmt(tr.spots, { n: event.capacity }) : tr.noLimit}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{tr.present}</p>
            <p className="mt-1 text-4xl font-bold tabular-nums leading-none">{present}</p>
          </div>
          {leagues.length > 0 && (
            <div className="col-span-2 flex flex-wrap gap-2" aria-label={tr.byLeague}>
              {leagues.map((l) => <LeagueChip key={l} league={l}>{t.leagues[l]} · {inside.filter((r) => r.league === l).length}</LeagueChip>)}
            </div>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <AdminSearch value={q} onChange={setQ} placeholder={tr.search} />
        <div className="flex flex-wrap gap-2">
          {all.length > 0 && <button type="button" onClick={download} className={btnOutline}><Download className="size-4" aria-hidden />{tr.csv}</button>}
          <button type="button" onClick={() => { setErr(null); setAdding(true); }} className={btnPrimary}><UserPlus className="size-4" aria-hidden />{tr.add}</button>
        </div>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      {list.isError ? (
        <Notice tone="error">{t.admin.loadError}</Notice>
      ) : list.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Panel><EmptyState icon={<Users className="size-8" aria-hidden />}>{all.length === 0 ? tr.empty : tr.noMatch}</EmptyState></Panel>
      ) : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{tr.bib}</th>
                <th className={headCls}>{tr.athlete}</th>
                <th className={headCls}>{tr.league}</th>
                <th className={headCls}>{tr.status}</th>
                <th className={headCls}>{tr.emergency}</th>
                <th className={headCls}>{tr.when}</th>
                <th className={`${headCls} text-right`}>{tr.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const name = [r.first_name, r.last_name].filter(Boolean).join(" ");
                return (
                  <tr key={r.user_id} className={cn("border-b last:border-0", !inRace(r.status) && "text-muted-foreground")}>
                    <td className={`${cellCls} font-medium tabular-nums`}>{r.bib_number ?? "—"}</td>
                    <td className={cellCls}>
                      <span className="font-medium">{r.username ?? "—"}</span>
                      <span className="block text-xs text-muted-foreground">{[name || r.email, r.source === "admin" ? tr.byAdmin : null].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={cellCls}>{r.league ? <LeagueChip league={r.league}>{t.leagues[r.league]}</LeagueChip> : "—"}</td>
                    <td className={cellCls}>{badge(r)}</td>
                    <td className={cellCls}>
                      {r.emergency_contact_name || r.emergency_contact_phone
                        ? <>{r.emergency_contact_name}{r.emergency_contact_phone && <a href={`tel:${r.emergency_contact_phone.replace(/\s+/g, "")}`} className="block text-xs underline underline-offset-2">{r.emergency_contact_phone}</a>}</>
                        : <span className="text-xs text-muted-foreground">{tr.noEmergency}</span>}
                    </td>
                    <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{day(r.created_at, lang)}</td>
                    <td className={cellCls}>
                      <div className="flex justify-end gap-1">
                        {r.status === "confirmed" && <button type="button" disabled={setStatus.isPending} onClick={() => act(r.user_id, "checked_in")} className={cn(actionCls, "text-primary")}>{tr.checkIn}</button>}
                        {r.status === "checked_in" && <button type="button" disabled={setStatus.isPending} onClick={() => act(r.user_id, "confirmed")} className={actionCls}>{tr.undoCheckIn}</button>}
                        {(r.status === "confirmed" || r.status === "checked_in") && (
                          <button type="button" disabled={setStatus.isPending} onClick={() => { if (confirm(fmt(tr.removeConfirm, { u: r.username ?? "—" }))) act(r.user_id, "cancelled_by_admin"); }} className={cn(actionCls, "text-destructive")}>{tr.remove}</button>
                        )}
                        {(r.status === "cancelled_by_admin" || r.status === "cancelled_by_user") && <button type="button" disabled={setStatus.isPending} onClick={() => act(r.user_id, "confirmed")} className={actionCls}>{tr.restore}</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}

      <AddAthlete event={event} open={adding} taken={new Set(inside.map((r) => r.user_id))} onClose={() => setAdding(false)} onAdded={refresh} />
    </>
  );
}

/** Sheet to put an athlete in the race by hand: pick the athlete, then (if the race has starts) the league. */
function AddAthlete({ event, open, taken, onClose, onAdded }: { event: AdminEvent; open: boolean; taken: Set<string>; onClose: () => void; onAdded: () => void }) {
  const { t } = useAppLang();
  const tr = t.admin.roster;
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [league, setLeague] = useState<League | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const leagues = event.event_waves.flatMap((w) => w.leagues);
  const athletes = useQuery({ queryKey: ["admin", "athletes"], queryFn: () => adminService.listAthletes(), enabled: open });
  const add = useMutation({
    mutationFn: () => adminExtra.setRegistration(event.id, userId!, "confirmed", league ?? undefined),
    onSuccess: () => { onAdded(); close(); },
    onError: (e) => { const c = errorCode(e); setErr(/\bfull\b/.test(c) ? tr.full : /invalid_league/.test(c) ? tr.invalidLeague : tr.error); },
  });
  function close() { setQ(""); setUserId(null); setLeague(null); setErr(null); add.reset(); onClose(); }

  const options = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (athletes.data ?? [])
      .filter((a) => a.onboarding_completed_at && !taken.has(a.user_id))
      .filter((a) => !s || (a.username ?? "").toLowerCase().includes(s) || (a.email ?? "").toLowerCase().includes(s))
      .slice(0, 40)
      .map((a) => ({ value: a.user_id, label: `${a.username ?? "—"}${a.bib_number != null ? ` · #${a.bib_number}` : ""}`, sub: a.email }));
  }, [athletes.data, q, taken]);
  const needLeague = leagues.length > 0;
  const missing = !userId ? tr.addPick : needLeague && !league ? tr.addPickLeague : null;

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) close(); }} title={tr.addTitle}>
      <SearchBox value={q} onChange={setQ} placeholder={tr.addSearch} />
      {athletes.isSuccess && options.length === 0 ? <p className="px-6 py-4 text-sm text-muted-foreground">{tr.addNone}</p> : <OptionList options={options} value={userId} onSelect={setUserId} />}
      <div className="space-y-3 px-6 pb-2 pt-4">
        {needLeague && (
          <div role="group" aria-label={tr.addLeague}>
            <p className="mb-1.5 text-sm font-medium">{tr.addLeague}</p>
            <div className="flex flex-wrap gap-2">
              {leagues.map((l) => (
                <button key={l} type="button" aria-pressed={league === l} onClick={() => setLeague(l)}
                  className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold", league !== l && "bg-background hover:border-foreground")}
                  style={league === l ? { background: leagueColorVar(l), color: leagueInk(l), borderColor: "transparent" } : undefined}>
                  {t.leagues[l]}
                </button>
              ))}
            </div>
          </div>
        )}
        {err && <Notice tone="error">{err}</Notice>}
        <button type="button" disabled={!!missing || add.isPending} onClick={() => { setErr(null); add.mutate(); }} className={cn(btnPrimary, "w-full")}>{missing ?? tr.addCta}</button>
      </div>
    </Sheet>
  );
}
