import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CameraOff, Download, UserPlus, Users } from "lucide-react";
import { adminService } from "@/lib/admin/api";
import { adminExtra, bibsCsv, canEdit, canRemove, clock, day, declared5k, errorCode, inRace, registrationsCsv, registrationStatus, signupIsOpen, when, type AdminEvent, type Registration, type RegistrationStatus } from "@/lib/admin/extra";
import { adminPayments, rosterCounts, signupWindow } from "@/lib/admin/payments";
import { adminRatings, paymentByUser, ratingText, restoreMoney, weeklyBand, weeklyText } from "@/lib/admin/roster";
import { fmt, useAppLang, type AppDict } from "@/lib/app/i18n";
import type { League } from "@/lib/app/rating";
import { cn } from "@/lib/utils";
import { Notice, SearchBox, Sheet } from "@/components/app/ui";
import { AdminSearch, Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";
import { askConfirm } from "./confirm";
import { actionCls, btnOutline, btnPrimary, LeagueChip, LeaguePicker, PickList } from "./extra";

type Copy = AppDict["admin"];
/** What went wrong with a change to the athletes of a race, in words the admin can act on. */
function explain(e: unknown, t: Copy) {
  const c = errorCode(e), tr = t.roster;
  return /\bfull\b/.test(c) ? tr.full
    : /invalid_league/.test(c) ? tr.invalidLeague
    : /league_in_use/.test(c) ? tr.leagueInUse
    : /\blocked\b/.test(c) ? tr.locked
    : /not_onboarded/.test(c) ? tr.notOnboarded
    : /\bstale\b/.test(c) ? tr.stale
    : /discount_gone/.test(c) ? tr.discountGone
    : /not_found/.test(c) ? t.events.notFound
    : t.saveError;
}

/** The athletes of a race: who is in, with which start; check-in on race day; add, move or remove by hand; the open/closed switch. */
export function EventRoster({ event }: { event: AdminEvent }) {
  const { t, lang } = useAppLang();
  const tr = t.admin.roster;
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<Registration | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const choose = event.signup_mode === "choose_league", register = event.signup_mode === "register";
  const list = useQuery({ queryKey: ["admin", "registrations", event.id], queryFn: () => adminExtra.registrations(event.id) });
  // Full signup: the payments of the race say how many have paid (same key as the «Pagamenti» section, so the two agree).
  const payments = useQuery({ queryKey: ["admin", "payments", event.id], queryFn: () => adminPayments.list(event.id), enabled: register });
  // The rating of each athlete (docs/sql/40): until that script is on the database the column is left out.
  const ratings = useQuery({ queryKey: ["admin", "ratings", event.id], queryFn: () => adminRatings.list(event.id), retry: false });
  // The km a week of who answered «Non lo so» (docs/sql/46), to place them in the right band; left out without the script.
  const weekly = useQuery({ queryKey: ["admin", "weekly", event.id], queryFn: () => adminRatings.weekly(event.id), retry: false });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "registrations", event.id] }); qc.invalidateQueries({ queryKey: ["admin", "payments"] }); qc.invalidateQueries({ queryKey: ["admin", "counts"] }); qc.invalidateQueries({ queryKey: ["admin", "overview"] }); qc.invalidateQueries({ queryKey: ["admin", "ratings", event.id] }); qc.invalidateQueries({ queryKey: ["admin", "weekly", event.id] }); };

  const setOpen = useMutation({
    mutationFn: (open: boolean) => adminExtra.patchEvent(event.id, { signup_open: open }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "event", event.id] }); qc.invalidateQueries({ queryKey: ["admin", "events"] }); qc.invalidateQueries({ queryKey: ["events"] }); },
    onError: (e) => setErr(explain(e, t.admin)),
  });
  const setStatus = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: RegistrationStatus; from: string }) => adminExtra.setRegistration(event.id, userId, status),
    onSuccess: refresh,
    // The list may be out of date (a result came in, someone else removed the athlete): read it again with the message.
    onError: (e) => { setErr(explain(e, t.admin)); refresh(); },
  });
  const act = (r: Registration, status: RegistrationStatus) => { setErr(null); setStatus.mutate({ userId: r.user_id, status, from: r.status }); };
  // Who waits is only taken off the list; who has a spot (in a race with full signup) gives it to the next one waiting.
  const askRemove = (r: Registration) => {
    const text = r.status === "waiting" ? tr.removeConfirmWaiting : register ? tr.removeConfirmSpot : tr.removeConfirm;
    void askConfirm(fmt(text, { u: r.username ?? "—" }), { danger: true }).then((ok) => { if (ok) act(r, "cancelled_by_admin"); });
  };
  // «Rimetti in gara» (docs/sql/45, decided by Giovanni on 9 December, P09): in a race with full signup the money comes
  // back with the athlete. A payment to refund (or kept after a late cancellation) is paid again; one refunded or never
  // arrived is asked again («da pagare»); the credit or discount code used goes back to the registration. The question
  // says which, from the athlete's latest payment.
  const askRestore = (r: Registration) => {
    const m = restoreMoney({ register, priceCents: event.price_cents, paymentsRead: payments.isSuccess, latest: payOf.get(r.user_id) });
    const money = { none: tr.restoreConfirmed, noPayment: tr.restoreNoPayment, paid: tr.restorePaid, toRefund: tr.restoreToRefund,
      refunded: tr.restoreRefunded, unpaid: tr.restoreUnpaid, unknown: tr.restorePayUnknown }[m];
    const credit = register && m !== "none" ? tr.restoreCredit : null;
    void askConfirm([fmt(tr.restoreAsk, { u: r.username ?? "—" }), money, credit].filter(Boolean).join("\n\n"), { yes: tr.restore }).then((ok) => { if (ok) act(r, "confirmed"); });
  };

  const all = useMemo(() => list.data ?? [], [list.data]);
  const inside = all.filter((r) => inRace(r.status));
  const present = all.filter((r) => r.status === "checked_in").length;
  const leagues = event.event_waves.flatMap((w) => w.leagues);
  const single = event.event_waves.length === 1;
  // With starts, an athlete whose league is missing or not among them belongs to no start: they need a league before race day.
  const noStart = (r: Registration) => leagues.length > 0 && canEdit(r.status) && (!r.league || !leagues.includes(r.league));
  const adrift = all.filter(noStart).length;
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter((r) => [r.username, r.first_name, r.last_name, r.email, r.bib_number != null ? String(r.bib_number) : ""].some((v) => (v ?? "").toLowerCase().includes(s)));
  }, [all, q]);

  /** «bibs»: only what goes on a bib, for whoever prints them; «all»: the full list with contacts, for the race staff. */
  function download(kind: "bibs" | "all") {
    // One start only: everyone starts together, so the file says «Partenza unica», as the app does (9 December).
    const leagueText = (l: League) => (single ? t.ev.singleStart : t.leagues[l]);
    const csv = kind === "bibs" ? bibsCsv(all, { league: leagueText }, weekly.isSuccess ? { text: (u) => weeklyText(weeklyOf.get(u), event.discipline), band: (u) => weeklyBand(weeklyOf.get(u), event.discipline) } : undefined)
      : registrationsCsv(all, { status: (s) => registrationStatus(s, tr), league: leagueText, yes: tr.csvYes, no: tr.csvNo });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const slug = event.title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const a = Object.assign(document.createElement("a"), { href: url, download: `${kind === "bibs" ? "pettorali" : "iscritti"}-${slug || "gara"}.csv` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Not right away: some browsers start reading the file only after the click has returned.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const badge = (r: Registration) => {
    const s = r.status;
    const tone = s === "checked_in" || s === "finished" ? "success" : s === "cancelled_by_admin" || s === "cancelled_event" ? "danger"
      : s === "cancelled_by_user" || s === "dnf" || s === "pending_payment" || s === "offered" ? "warning" : "neutral";
    return <Badge tone={tone}>{registrationStatus(s, tr)}</Badge>;
  };
  const published = event.status === "published";
  const open = signupIsOpen(event);
  // The switch says "conferme" for the free confirmation and "iscrizioni" for the full signup.
  const sw = register
    ? { open: tr.regOpen, closed: tr.regClosed, openSub: tr.regOpenSub, closedSub: tr.regClosedSub, draftSub: tr.regClosedDraftSub, doOpen: tr.regDoOpen, doClose: tr.regDoClose, need: tr.regNeedPublished, openConfirm: tr.regOpenConfirm, closeConfirm: tr.regCloseConfirm }
    : { open: tr.open, closed: tr.closed, openSub: tr.openSub, closedSub: tr.closedSub, draftSub: tr.closedDraftSub, doOpen: tr.doOpen, doClose: tr.doClose, need: tr.needPublished, openConfirm: tr.openConfirm, closeConfirm: tr.closeConfirm };
  const win = signupWindow(event), counts = rosterCounts(all);
  const ratingOf = useMemo(() => new Map((ratings.data ?? []).map((r) => [r.user_id, r])), [ratings.data]);
  const weeklyOf = useMemo(() => new Map((weekly.data ?? []).map((r) => [r.user_id, r])), [weekly.data]);
  const payOf = useMemo(() => paymentByUser(payments.data ?? []), [payments.data]);
  const paid = (payments.data ?? []).filter((p) => p.status === "paid" && inRace(p.registration_status ?? "")).length;
  // As the numbers of Figma F3 (and `Stat`): the number on top at 28 px, the label under it; in the page the label
  // comes first, so a screen reader says what the number is.
  const cell = (label: string, value: ReactNode, sub?: string) => (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="order-first text-[28px] font-normal tabular-nums leading-none">{value}</p>
      {sub && <p className="-mt-2 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );

  return (
    <>
      <div className="mb-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border bg-background p-5">
          {!choose && !register ? (
            <p className="text-sm text-muted-foreground">{tr.noSignup}</p>
          ) : (
            <>
              <div className="min-w-0">
                <Badge tone={open ? "success" : "neutral"}>{open ? sw.open : sw.closed}</Badge>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">{open ? sw.openSub : published ? sw.closedSub : sw.draftSub}</p>
                {register && !event.date_tbd && <p className="mt-1 max-w-md text-sm text-muted-foreground">{fmt(tr.regWindow, { a: when(win.opens, lang), b: when(win.closes, lang) })}</p>}
              </div>
              <button
                type="button"
                disabled={setOpen.isPending || (!open && !published)}
                onClick={() => { setErr(null); void askConfirm(open ? sw.closeConfirm : sw.openConfirm).then((ok) => { if (ok) setOpen.mutate(!open); }); }}
                className={open ? btnOutline : btnPrimary}
              >
                {open ? sw.doClose : published ? sw.doOpen : sw.need}
              </button>
            </>
          )}
        </div>
        <div className={cn("grid gap-4 rounded-[14px] border bg-background p-5", register ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>
          {cell(tr.confirmed, <>{inside.length}{event.capacity != null && <span className="text-lg text-muted-foreground"> / {event.capacity}</span>}</>, event.capacity != null ? fmt(tr.spots, { n: event.capacity }) : tr.noLimit)}
          {/* Full signup: who has paid, who still has to, who waits for a spot; a spot is taken also by who has to pay or holds an offer. */}
          {register && <>
            {cell(tr.paid, payments.isSuccess ? paid : "—", payments.isError ? tr.paymentsError : undefined)}
            {cell(tr.toPay, counts.toPay)}
            {cell(tr.waiting, counts.waiting, counts.offered > 0 ? fmt(tr.offeredN, { n: counts.offered }) : undefined)}
            {cell(tr.taken, <>{counts.taken}{event.capacity != null && <span className="text-lg text-muted-foreground"> / {event.capacity}</span>}</>, tr.takenSub)}
          </>}
          {cell(tr.present, present)}
          {leagues.length > 0 && (
            <div role="group" className="col-span-full flex flex-wrap gap-2" aria-label={tr.byLeague}>
              {leagues.map((l) => <LeagueChip key={l} league={l}>{single ? t.ev.singleStart : t.leagues[l]} · {inside.filter((r) => r.league === l).length}</LeagueChip>)}
              {adrift > 0 && <Badge tone="warning">{tr.noStart} · {adrift}</Badge>}
            </div>
          )}
        </div>
      </div>

      {adrift > 0 && <div role="status" className="mb-4 rounded-2xl bg-amber-500/15 p-4 text-sm text-amber-900">{fmt(tr.noStartWarn, { n: adrift })}</div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <AdminSearch value={q} onChange={setQ} placeholder={tr.search} />
        <div className="flex flex-wrap gap-2">
          {inside.length > 0 && <>
            <button type="button" disabled={weekly.isLoading} onClick={() => download("bibs")} className={btnOutline}><Download className="size-4" aria-hidden />{tr.csvBibs}</button>
            <button type="button" onClick={() => download("all")} className={btnOutline}><Download className="size-4" aria-hidden />{tr.csv}</button>
          </>}
          {/* Without the list the sheet can't tell who is already in the race. */}
          <button type="button" disabled={!list.isSuccess} onClick={() => { setErr(null); setAdding(true); }} className={btnPrimary}>
            <UserPlus className="size-4" aria-hidden />{list.isSuccess ? tr.add : list.isError ? tr.addNoList : t.common.loading}
          </button>
        </div>
      </div>
      {inside.length > 0 && <p className="-mt-2 mb-4 max-w-3xl text-xs text-muted-foreground">{tr.csvHint}</p>}
      {ratings.isSuccess && rows.length > 0 && <p className="mb-4 max-w-3xl text-xs text-muted-foreground">{tr.ratingHint}</p>}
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
                {ratings.isSuccess && <th className={headCls}>{tr.colRating}</th>}
                {register && <th className={headCls}>{tr.colPaid}</th>}
                <th className={headCls}>{tr.status}</th>
                <th className={headCls}>{tr.emergency}</th>
                <th className={headCls}>{tr.when}</th>
                <th className={`${headCls} text-right`}>{tr.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const name = [r.first_name, r.last_name].filter(Boolean).join(" ");
                const editable = canEdit(r.status);
                return (
                  <tr key={r.user_id} className={cn("border-b last:border-0", !inRace(r.status) && r.status !== "pending_payment" && r.status !== "offered" && "text-muted-foreground")}>
                    <td className={`${cellCls} font-medium tabular-nums`}>{r.bib_number ?? "—"}</td>
                    <td className={cellCls}>
                      <span className="font-medium">{r.username ?? "—"}</span>
                      {r.photo_consent === false && <span title={tr.noPhotoHint} className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 align-middle text-xs font-semibold text-amber-900"><CameraOff className="size-3" aria-hidden />{tr.noPhoto}</span>}
                      <span className="block text-xs text-muted-foreground">{[name || r.email, r.source === "admin" ? tr.byAdmin : null, declared5k(r) != null ? fmt(tr.time5k, { t: clock(declared5k(r)!) }) : weeklyText(weeklyOf.get(r.user_id), event.discipline) ? fmt(tr.weeklyKm, { r: weeklyText(weeklyOf.get(r.user_id), event.discipline)! }) : null].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={cellCls}>
                      {r.league ? (single ? t.ev.singleStart : <LeagueChip league={r.league}>{t.leagues[r.league]}</LeagueChip>) : "—"}
                      {noStart(r) && <span className="mt-1 block text-xs font-medium text-amber-900">{r.league ? tr.leagueOff : tr.leagueMissing}</span>}
                    </td>
                    {ratings.isSuccess && <td className={`${cellCls} tabular-nums`}>{ratingText(ratingOf.get(r.user_id), event.discipline) ?? <span className="text-muted-foreground">—</span>}</td>}
                    {register && (
                      <td className={cellCls}>
                        {!payments.isSuccess ? <span className="text-muted-foreground">—</span> : payOf.has(r.user_id)
                          ? <Badge tone={payOf.get(r.user_id) === "paid" ? "success" : payOf.get(r.user_id) === "refunded" ? "neutral" : "warning"}>{tr.payState[payOf.get(r.user_id)!]}</Badge>
                          : <span className="text-muted-foreground">—</span>}
                      </td>
                    )}
                    <td className={cellCls}>{badge(r)}</td>
                    <td className={cellCls}>
                      {r.emergency_contact_name || r.emergency_contact_phone
                        ? <>{r.emergency_contact_name}{r.emergency_contact_phone && <a href={`tel:${r.emergency_contact_phone.replace(/\s+/g, "")}`} className="flex min-h-11 items-center text-xs underline underline-offset-2">{r.emergency_contact_phone}</a>}</>
                        : <span className="text-xs text-muted-foreground">{tr.noEmergency}</span>}
                    </td>
                    <td className={`${cellCls} whitespace-nowrap text-muted-foreground`}>{day(r.created_at, lang)}</td>
                    <td className={cellCls}>
                      <div className="flex justify-end gap-1">
                        {r.status === "confirmed" && <button type="button" disabled={setStatus.isPending} onClick={() => act(r, "checked_in")} className={cn(actionCls, "text-primary")}>{tr.checkIn}</button>}
                        {r.status === "checked_in" && <button type="button" disabled={setStatus.isPending} onClick={() => act(r, "confirmed")} className={actionCls}>{tr.undoCheckIn}</button>}
                        {editable && leagues.length > 0 && <button type="button" disabled={setStatus.isPending} onClick={() => { setErr(null); setMoving(r); }} className={actionCls}>{tr.changeLeague}</button>}
                        {r.status === "pending_payment" && <span className="inline-flex min-h-11 items-center px-3 text-xs text-muted-foreground">{tr.toPayHint}</span>}
                        {canRemove(r.status) && (
                          <button type="button" disabled={setStatus.isPending} onClick={() => askRemove(r)} className={cn(actionCls, "text-destructive")}>{tr.remove}</button>
                        )}
                        {canRestore(r.status) && <button type="button" disabled={setStatus.isPending} onClick={() => askRestore(r)} className={actionCls}>{tr.restore}</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}

      {/* Who cancelled or was removed comes back with «Rimetti in gara» on their row, whose question says what happens to the money (P09). */}
      <AddAthlete event={event} leagues={leagues} open={adding} taken={new Set(all.filter((r) => inRace(r.status) || r.status === "pending_payment" || canRestore(r.status)).map((r) => r.user_id))} onClose={() => setAdding(false)} onAdded={refresh} />
      {/* The row as the list has it now, not as it was when the sheet opened. */}
      <ChangeLeague event={event} leagues={leagues} athlete={moving ? all.find((r) => r.user_id === moving.user_id) ?? moving : null} onClose={() => setMoving(null)} onDone={refresh} />
    </>
  );
}

/**
 * A closed registration comes back with «Rimetti in gara», whose question says what happens to the money: cancelled by
 * the athlete or an admin, closed by the cancellation of the race, or expired (payment or offer not taken in time).
 */
const canRestore = (status: string) => ["cancelled_by_admin", "cancelled_by_user", "cancelled_event", "expired"].includes(status);

/** Sheet to put an athlete in the race by hand: pick the athlete, then (if the race has starts) the league. */
function AddAthlete({ event, leagues, open, taken, onClose, onAdded }: { event: AdminEvent; leagues: League[]; open: boolean; taken: Set<string>; onClose: () => void; onAdded: () => void }) {
  const { t } = useAppLang();
  const tr = t.admin.roster;
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [league, setLeague] = useState<League | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const athletes = useQuery({ queryKey: ["admin", "athletes"], queryFn: () => adminService.listAthletes(), enabled: open });
  const add = useMutation({
    mutationFn: (v: { userId: string; league: League | null }) => adminExtra.setRegistration(event.id, v.userId, "confirmed", v.league ?? undefined),
    onSuccess: () => { onAdded(); close(); },
    onError: (e) => setErr(explain(e, t.admin)),
  });
  function close() { setQ(""); setUserId(null); setLeague(null); setErr(null); add.reset(); onClose(); }

  const options = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (athletes.data ?? [])
      .filter((a) => a.onboarding_completed_at && !taken.has(a.user_id))
      .filter((a) => !s || (a.username ?? "").toLowerCase().includes(s) || (a.email ?? "").toLowerCase().includes(s))
      .slice(0, 40)
      .map((a) => ({ value: a.user_id, name: a.username ?? a.email ?? "—", label: `${a.username ?? "—"}${a.bib_number != null ? ` · #${a.bib_number}` : ""}`, sub: a.email }));
  }, [athletes.data, q, taken]);
  // Only an athlete who is on screen can be added: once the search hides the chosen one, the choice is gone too.
  const picked = options.find((o) => o.value === userId) ?? null;
  useEffect(() => { if (userId && !picked) setUserId(null); }, [userId, picked]);
  const needLeague = leagues.length > 0;
  const missing = !picked ? tr.addPick : needLeague && !league ? tr.addPickLeague : null;

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) close(); }} title={tr.addTitle}>
      <SearchBox value={q} onChange={setQ} placeholder={tr.addSearch} />
      {athletes.isError ? <div className="px-6 py-4"><Notice tone="error">{t.admin.loadError}</Notice></div>
        : athletes.isLoading ? <Spinner />
        : options.length === 0 ? <p className="px-6 py-4 text-sm text-muted-foreground">{tr.addNone}</p>
        : <PickList label={tr.addTitle} options={options} value={picked?.value ?? null} onSelect={(id) => { setErr(null); setUserId(id); }} />}
      <div className="sticky bottom-0 space-y-3 bg-background px-6 pb-2 pt-4">
        {needLeague && <LeaguePicker label={tr.addLeague} leagues={leagues} value={league} onChange={setLeague} />}
        {err && <Notice tone="error">{err}</Notice>}
        <button type="button" disabled={!picked || !!missing || add.isPending} onClick={() => { if (!picked) return; setErr(null); add.mutate({ userId: picked.value, league: needLeague ? league : null }); }} className={cn(btnPrimary, "w-full")}>
          {missing ?? (league && needLeague ? fmt(tr.addCtaLeague, { u: picked?.name ?? "", l: t.leagues[league] }) : fmt(tr.addCta, { u: picked?.name ?? "" }))}
        </button>
      </div>
    </Sheet>
  );
}

/** Sheet to move an athlete who is in the race to another of its leagues; `athlete` null keeps it closed. */
function ChangeLeague({ event, leagues, athlete, onClose, onDone }: { event: AdminEvent; leagues: League[]; athlete: Registration | null; onClose: () => void; onDone: () => void }) {
  const { t } = useAppLang();
  const tr = t.admin.roster;
  const [league, setLeague] = useState<League | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const move = useMutation({
    // Same status, another league: the database logs it as a change of start. The function writes the status it gets,
    // so it is read again just before: someone else may have checked the athlete in, or removed them, meanwhile.
    mutationFn: async (v: { userId: string; league: League }) => {
      const now = (await adminExtra.registrations(event.id)).find((r) => r.user_id === v.userId);
      if (!now || !canEdit(now.status)) throw new Error("stale");
      await adminExtra.setRegistration(event.id, v.userId, now.status, v.league);
    },
    onSuccess: () => { onDone(); close(); },
    onError: (e) => { setErr(explain(e, t.admin)); onDone(); },
  });
  function close() { setLeague(null); setErr(null); move.reset(); onClose(); }
  const name = athlete?.username ?? "—";
  const missing = !league ? tr.addPickLeague : league === athlete?.league ? tr.leagueSame : null;

  return (
    <Sheet open={athlete !== null} onOpenChange={(o) => { if (!o) close(); }} title={fmt(tr.leagueTitle, { u: name })}>
      <div className="space-y-4 px-6 pb-2">
        <p className="text-sm text-muted-foreground">{athlete?.league ? fmt(tr.leagueNow, { l: t.leagues[athlete.league] }) : tr.leagueNone}</p>
        <LeaguePicker label={tr.leagueNew} leagues={leagues} value={league} onChange={(l) => { setErr(null); setLeague(l); }} />
        {err && <Notice tone="error">{err}</Notice>}
        <button type="button" disabled={!!missing || move.isPending}
          onClick={() => { if (!athlete || !league) return; setErr(null); move.mutate({ userId: athlete.user_id, league }); }}
          className={cn(btnPrimary, "w-full")}>
          {missing ?? fmt(tr.leagueCta, { u: name, l: league ? t.leagues[league] : "" })}
        </button>
        <p className="text-xs text-muted-foreground">{tr.leagueNote}</p>
      </div>
    </Sheet>
  );
}
