import { nativeQrScanner } from "@/lib/app/platform";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, QrCode, Smartphone, Users } from "lucide-react";
import { toast } from "sonner";
import { adminExtra, canEdit, day, type AdminEvent } from "@/lib/admin/extra";
import { adminLobby, checkInError, firstStart, raceDayRows, raceDayStats, type CheckIn, type RaceDayFilter, type RaceDayRow } from "@/lib/admin/lobby";
import { setWithdrawn, withdrawals, withdrawError } from "@/lib/admin/raceday";
import { dateParts } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { parseCheckinPayload } from "@/lib/app/lobby";
import { cn } from "@/lib/utils";
import { Notice, Sheet } from "@/components/app/ui";
import { actionCls, btnOutline, btnPrimary, Chips, LeagueChip, Stat } from "./extra";
import { AdminSearch, backCls, Badge, cellCls, EmptyState, headCls, Panel, Spinner } from "./ui";

/**
 * Race day for the staff (Figma F7, F7m, F7n): who is in, who has checked in, and the check-in itself, by hand from the
 * list or by reading the athlete's QR with the phone camera. The list and the check-in by hand are the same as in
 * «Iscritti» (`admin_list_registrations`, `admin_set_registration`): same query key, so the two sections always agree.
 */
function useRaceDay(event: AdminEvent) {
  const { t } = useAppLang();
  const qc = useQueryClient();
  const key = ["admin", "registrations", event.id];
  // Several phones can check in at the same desk: the list is read again every 15 seconds.
  const list = useQuery({ queryKey: key, queryFn: () => adminExtra.registrations(event.id), refetchInterval: 15_000 });
  // Withdrawn on the day (docs/sql/30). Not readable (script not run yet) = no «Ritirato» button.
  const wKey = ["admin", "withdrawals", event.id];
  const withdrawn = useQuery({ queryKey: wKey, queryFn: () => withdrawals(event.id), refetchInterval: 15_000, retry: false });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: wKey });
    void qc.invalidateQueries({ queryKey: ["admin", "counts"] }); void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
  };
  const [err, setErr] = useState<string | null>(null);
  const set = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: "checked_in" | "confirmed" }) => adminExtra.setRegistration(event.id, userId, status),
    onSuccess: refresh,
    // The list may be out of date (a result came in, someone else removed the athlete): read it again with the message.
    onError: (e) => { setErr(t.lobby.admin.scanErrors[checkInError(e)]); refresh(); },
  });
  const act = (userId: string, status: "checked_in" | "confirmed") => { setErr(null); set.mutate({ userId, status }); };
  const mark = useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) => setWithdrawn(event.id, userId, on),
    onSuccess: refresh,
    onError: (e) => { setErr(t.gare30.raceday.errors[withdrawError(e)]); refresh(); },
  });
  const withdraw = withdrawn.data ? { ids: withdrawn.data, busy: mark.isPending, onMark: (userId: string, on: boolean) => { setErr(null); mark.mutate({ userId, on }); } } : null;
  return { list, refresh, err, act, busy: set.isPending || mark.isPending, withdraw };
}

const useTime = () => { const { lang } = useAppLang(); return (iso: string) => dateParts(iso, lang).time; };

/** The «Giorno di gara» section of a race page. */
export function RaceDay({ event }: { event: AdminEvent }) {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  const time = useTime();
  const { list, err, act, busy, withdraw } = useRaceDay(event);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<RaceDayFilter>("all");
  const all = list.data ?? [];
  const stats = raceDayStats(all);
  const rows = raceDayRows(all, event.event_waves, filter, q);
  const first = event.date_tbd ? null : firstStart(event.event_waves, event.starts_at);
  const minutes = first ? Math.round((Date.parse(first) - Date.now()) / 60_000) : null;

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={ta.present} value={<>{stats.present}<span className="text-lg text-muted-foreground"> / {stats.total}</span></>} />
        <Stat label={ta.missing} value={<span className={cn(stats.missing > 0 && "text-amber-700")}>{stats.missing}</span>} />
        <Stat label={ta.firstStart} value={first ? time(first) : "—"} {...(minutes != null && minutes < 24 * 60 ? { sub: minutes > 0 ? fmt(ta.inMin, { n: minutes }) : ta.alreadyStarted } : {})} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <AdminSearch value={q} onChange={setQ} placeholder={ta.search} />
          <Chips label={ta.filterAthletes} value={filter} onChange={setFilter} options={[
            { value: "all", label: ta.fAllAthletes }, { value: "missing", label: fmt(ta.fMissing, { n: stats.missing }) }, { value: "present", label: ta.fPresent },
          ]} />
        </div>
        <Link to="/admin/raceday/$eventId" params={{ eventId: event.id }} className={btnOutline}><Smartphone className="size-4" aria-hidden />{ta.openPhone}</Link>
      </div>
      {err && <div className="mb-4"><Notice tone="error">{err}</Notice></div>}

      {list.isError && !list.data ? <Notice tone="error">{t.admin.loadError}</Notice>
      : list.isLoading ? <Spinner />
      : rows.length === 0 ? <Panel><EmptyState icon={<Users className="size-8" aria-hidden />}>{stats.total === 0 ? ta.noAthletes : ta.noMatchAthletes}</EmptyState></Panel>
      : (
        <Panel>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b">
                <th className={headCls}>{ta.colBib}</th>
                <th className={headCls}>{ta.colName}</th>
                <th className={headCls}>{ta.colLeague}</th>
                <th className={headCls}>{ta.colStart}</th>
                <th className={headCls}>{ta.colCheckin}</th>
                <th className={`${headCls} text-right`}>{ta.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user_id} className="border-b last:border-0">
                  <td className={`${cellCls} font-medium tabular-nums`}>{r.bib_number != null ? `#${r.bib_number}` : "—"}</td>
                  <td className={cellCls}><span className="font-medium">{r.username ?? "—"}</span><span className="block text-xs text-muted-foreground">{[r.first_name, r.last_name].filter(Boolean).join(" ")}</span></td>
                  <td className={cellCls}>{r.league ? (event.event_waves.length === 1 ? t.ev.singleStart : <LeagueChip league={r.league}>{t.leagues[r.league]}</LeagueChip>) : "—"}</td>
                  <td className={`${cellCls} tabular-nums`}>{r.start_at ? time(r.start_at) : "—"}</td>
                  <td className={cellCls}><div className="flex flex-wrap gap-1"><CheckBadge r={r} />{withdraw?.ids.has(r.user_id) && <Badge tone="danger">{t.gare30.raceday.withdrawn}</Badge>}</div></td>
                  <td className={cellCls}><div className="flex flex-wrap justify-end gap-1"><WithdrawAction r={r} withdraw={withdraw} /><RowAction r={r} busy={busy} onAct={act} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">{ta.raceDayNote}</p>
      {withdraw && <p className="mt-1 max-w-3xl text-xs text-muted-foreground">{t.gare30.raceday.note}</p>}
    </>
  );
}

type Withdraw = { ids: Set<string>; busy: boolean; onMark: (userId: string, on: boolean) => void } | null;
/**
 * «Ritirato» next to who has checked in (docs/sql/30): the results form then proposes them as withdrawn. Once marked,
 * the same place undoes it. Nothing before the check-in or once there is a result.
 */
function WithdrawAction({ r, withdraw, big }: { r: RaceDayRow; withdraw: Withdraw; big?: boolean }) {
  const { t } = useAppLang();
  const tw = t.gare30.raceday;
  if (!withdraw || r.status !== "checked_in") return null;
  const on = withdraw.ids.has(r.user_id), name = r.username ?? "—";
  return (
    <button type="button" disabled={withdraw.busy} onClick={() => withdraw.onMark(r.user_id, !on)} aria-label={fmt(on ? tw.undoOf : tw.withdrawOf, { u: name })}
      className={big ? cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold disabled:opacity-60", on ? "text-muted-foreground" : "border-destructive text-destructive") : cn(actionCls, on ? "text-muted-foreground" : "text-destructive")}>
      {on ? tw.undo : tw.withdraw}
    </button>
  );
}

function CheckBadge({ r }: { r: RaceDayRow }) {
  const { t } = useAppLang();
  const time = useTime();
  return r.status === "confirmed" ? <Badge>{t.lobby.admin.notYet}</Badge>
    : <Badge tone="success"><Check className="size-3" aria-hidden />{r.checked_in_at ? time(r.checked_in_at) : t.lobby.checkedIn}</Badge>;
}
/** «Check-in» or «Annulla il check-in»; nothing to do once the athlete has a result. */
function RowAction({ r, busy, onAct, big }: { r: RaceDayRow; busy: boolean; onAct: (userId: string, status: "checked_in" | "confirmed") => void; big?: boolean }) {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  if (!canEdit(r.status)) return <span className="text-xs text-muted-foreground">{ta.hasResult}</span>;
  return r.status === "confirmed"
    ? <button type="button" disabled={busy} onClick={() => onAct(r.user_id, "checked_in")} className={big ? "inline-flex min-h-11 items-center rounded-full bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-60" : cn(actionCls, "text-primary")}>{ta.checkIn}</button>
    : <button type="button" disabled={busy} onClick={() => onAct(r.user_id, "confirmed")} className={actionCls}>{ta.undo}</button>;
}

/** The check-in desk on a phone (Figma F7m): read the QR, or look the athlete up and tap. */
export function RaceDayPhone({ event }: { event: AdminEvent }) {
  const { t, lang } = useAppLang();
  const ta = t.lobby.admin;
  const time = useTime();
  const { list, refresh, err, act, busy, withdraw } = useRaceDay(event);
  const [q, setQ] = useState("");
  const [scanning, setScanning] = useState(false);
  const all = list.data ?? [];
  const stats = raceDayStats(all);
  const rows = raceDayRows(all, event.event_waves, "all", q);
  const share = stats.total ? Math.round((stats.present / stats.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-md">
      {/* Figma F7m: «‹ Admin» in blue, then «Check-in» at 28 px Regular and the 28 px count. */}
      <Link to="/admin/events/$eventId" params={{ eventId: event.id }} className={backCls}><ChevronLeft className="size-4" aria-hidden />{ta.back}</Link>
      <h1 className="text-page-title font-normal leading-tight">{ta.phoneTitle}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{[event.title, event.date_tbd ? null : day(event.starts_at, lang)].filter(Boolean).join(" · ")}</p>

      <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border bg-background p-5">
        <div>
          <p className="text-page-title font-bold tabular-nums leading-none">{stats.present} / {stats.total}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{ta.present}</p>
        </div>
        <div className="h-2 w-2/5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} /></div>
      </div>

      <button type="button" onClick={() => setScanning(true)} className={cn(btnPrimary, "mt-3 min-h-14 w-full text-base")}><QrCode className="size-5" aria-hidden />{ta.scan}</button>
      <div className="mt-3 [&>input]:max-w-none"><AdminSearch value={q} onChange={setQ} placeholder={ta.search} /></div>
      {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}

      <div className="mt-3">
        {list.isError && !list.data ? <Notice tone="error">{t.admin.loadError}</Notice>
        : list.isLoading ? <Spinner />
        : rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{stats.total === 0 ? ta.noAthletes : ta.noMatchAthletes}</p>
        : (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.user_id} className="flex items-center gap-3 rounded-2xl border bg-background px-4 py-3">
                <span className="w-14 shrink-0 font-semibold tabular-nums">{r.bib_number != null ? `#${r.bib_number}` : "—"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.username ?? "—"}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[[r.first_name, r.last_name].filter(Boolean).join(" ") || null, r.league ? (event.event_waves.length === 1 ? t.ev.singleStart : t.leagues[r.league]) : null, r.start_at ? time(r.start_at) : null].filter(Boolean).join(" · ")}</span>
                </span>
                {r.status !== "confirmed" && <CheckBadge r={r} />}
                {withdraw?.ids.has(r.user_id) && <Badge tone="danger">{t.gare30.raceday.withdrawn}</Badge>}
                <div className="flex shrink-0 flex-col items-end gap-1"><RowAction r={r} busy={busy} onAct={act} big /><WithdrawAction r={r} withdraw={withdraw} big /></div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ScanSheet event={event} open={scanning} onClose={() => setScanning(false)} onChanged={refresh} />
    </div>
  );
}

/** What the sheet shows: the camera, the answer of the database for the code just read, or why it did not work. */
function ScanSheet({ event, open, onClose, onChanged }: { event: AdminEvent; open: boolean; onClose: () => void; onChanged: () => void }) {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  const time = useTime();
  const [result, setResult] = useState<CheckIn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reset = () => { setResult(null); setError(null); };
  function close() { reset(); onClose(); }

  async function onCode(text: string) {
    const code = parseCheckinPayload(text);
    if (!code) { setError(ta.scanErrors.invalidCode); return; }
    setBusy(true);
    try { setResult(await adminLobby.checkInCode(event.id, code)); onChanged(); }
    catch (e) { setError(ta.scanErrors[checkInError(e)]); }
    finally { setBusy(false); }
  }
  async function undo(r: CheckIn) {
    setBusy(true);
    try { await adminExtra.setRegistration(event.id, r.user_id, "confirmed"); toast.success(ta.scanUndone); reset(); onChanged(); }
    catch (e) { setResult(null); setError(ta.scanErrors[checkInError(e)]); onChanged(); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) close(); }} title={ta.scanTitle}>
      <div className="space-y-3 px-6 pb-4">
        {result ? (
          // Figma F7n: the athlete of the code, big enough to compare with the person in front of the desk.
          <>
            <div className="rounded-2xl border p-5 text-center">
              <p className="text-hero font-bold tabular-nums leading-none">{result.bib_number != null ? `#${result.bib_number}` : "—"}</p>
              <p className="mt-2 text-page-title font-normal leading-tight">{result.username ?? "—"}</p>
              <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm">
                {result.league && <LeagueChip league={result.league}>{t.leagues[result.league]}</LeagueChip>}
                {result.start_at && <span>{fmt(ta.startsAtTime, { time: time(result.start_at) })}</span>}
              </p>
            </div>
            <div role="status" className={cn("rounded-2xl p-4 text-center font-semibold", result.already ? "bg-amber-500/15 text-amber-900" : "bg-success/10 text-success-ink")}>
              {result.already ? (result.checked_in_at ? fmt(ta.scanAlready, { time: time(result.checked_in_at) }) : ta.scanAlreadyNoTime) : ta.scanOk}
            </div>
            <button type="button" disabled={busy} onClick={reset} className={cn(btnPrimary, "min-h-14 w-full text-base")}>{ta.scanNext}</button>
            {/* Only a check-in made by this scan can be undone here: an earlier one is undone from the list. */}
            {!result.already && <button type="button" disabled={busy} onClick={() => void undo(result)} className={cn(btnOutline, "w-full")}>{ta.scanUndo}</button>}
          </>
        ) : error ? (
          <>
            <Notice tone="error">{error}</Notice>
            <button type="button" onClick={reset} className={cn(btnPrimary, "min-h-14 w-full text-base")}>{t.common.retry}</button>
          </>
        ) : busy ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">{ta.scanChecking}</p>
        : <Camera active={open} onCode={(text) => void onCode(text)} />}
      </div>
    </Sheet>
  );
}

/** The part of the browser's BarcodeDetector used here; it is not in TypeScript's own types yet. */
type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options: { formats: string[] }) => Detector;
const barcodeDetector = () => (typeof window === "undefined" ? undefined : (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector);

/**
 * The back camera, looking for a QR code four times a second; the first one found goes to `onCode` and the search stops
 * (the parent takes the camera away while it shows the answer). Where the browser can't read codes (Safari on iPhone,
 * today) or the camera is refused, it says so: the staff uses the list.
 */
export function Camera({ active, onCode, texts }: {
  active: boolean; onCode: (text: string) => void;
  /** Its own words, for the check-in of a challenge in the athlete app; else those of the race-day desk. */
  texts?: { hint: string; starting: string; unsupported: string; denied: string } | undefined;
}) {
  const { t } = useAppLang();
  const ta = t.lobby.admin;
  const tx = texts ?? { hint: ta.scanHint, starting: ta.scanStarting, unsupported: ta.scanUnsupported, denied: ta.scanDenied };
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "on" | "unsupported" | "denied">("starting");
  const found = useRef(onCode);
  useEffect(() => { found.current = onCode; }, [onCode]);

  useEffect(() => {
    if (!active) return;
    // Inside the iPhone app the web view can't read codes: the reader of the phone does (see lib/app/platform).
    const native = nativeQrScanner();
    if (native) {
      let closed = false;
      setState("starting");
      native().then((code) => { if (!closed && code) found.current(code); }, () => { if (!closed) setState("denied"); });
      return () => { closed = true; };
    }
    const Ctor = barcodeDetector();
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    let stream: MediaStream | null = null, timer = 0, stopped = false;
    const detector = new Ctor({ formats: ["qr_code"] });
    setState("starting");
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then(async (s) => {
      const v = video.current;
      if (stopped || !v) { s.getTracks().forEach((track) => track.stop()); return; }
      stream = s;
      v.srcObject = s;
      await v.play().catch(() => undefined);
      setState("on");
      const tick = async () => {
        if (stopped) return;
        try {
          const hit = v.readyState >= 2 ? (await detector.detect(v))[0]?.rawValue : undefined;
          if (hit && !stopped) { stopped = true; found.current(hit); return; }
        } catch { /* a frame that could not be read: the next one will */ }
        timer = window.setTimeout(() => void tick(), 250);
      };
      void tick();
    }, () => { if (!stopped) setState("denied"); });
    return () => { stopped = true; window.clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, [active]);

  return (
    <>
      {/* Always in the page, so the camera has where to play; shown once it is on. */}
      <video ref={video} playsInline muted className={cn("aspect-square w-full rounded-2xl bg-black object-cover", state !== "on" && "hidden")} />
      {state === "on" ? <p className="text-center text-sm text-muted-foreground">{tx.hint}</p>
        : state === "starting" ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">{tx.starting}</p>
        : <Notice>{state === "unsupported" ? tx.unsupported : tx.denied}</Notice>}
    </>
  );
}
