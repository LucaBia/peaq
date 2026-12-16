import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  adminChallengeError, adminChallenges, ALERT_DAYS, APPROVE_CHECKS, REJECT_REASONS,
  type AdminChallengeAlert, type AdminChallengeDetail, type AdminChallengeError, type AdminChallengeParticipant, type ApproveCheck,
} from "@/lib/admin/challenges";
import { day, when } from "@/lib/admin/extra";
import { kmText, LIVE, move, orderProblem, orderRows, RULES_V5, type ChallengeStatus, type Outcome, type RejectReason } from "@/lib/app/challenges";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { Badge, cellCls, headCls, Panel, titleCls } from "./ui";
import { actionCls, btnOutline, btnPrimary, Card, Chips, LeagueChip } from "./extra";
import { FormField, Section, Textarea } from "./form";
import { RouteMap } from "@/components/app/Events";
import { Notice, Sheet } from "@/components/app/ui";

/**
 * The pieces of «Sfide» in the admin panel (docs/sql/55, section 9): the colour of a state, the alerts, and the page of
 * one challenge with the five checks, the refusal with its reason, the cancellation and the finishing order to decide.
 * Every action is written in the activity log by the database.
 */

type Tone = "neutral" | "success" | "warning" | "danger";
/** Waiting for PEAQ in amber, «Non è giusto» and refused in red, approved in green, the rest grey. */
export const adminStateTone = (s: ChallengeStatus): Tone =>
  s === "approved" ? "success" : s === "pending" || s === "order" ? "warning" : s === "disputed" || s === "rejected" ? "danger" : "neutral";

/** «ElenaB #142 ha battuto MarcoT (3 volte), … · 4 sfide · +38 punti dalle sfide». */
export function AlertLines({ alerts }: { alerts: AdminChallengeAlert[] }) {
  const { t } = useAppLang();
  const ta = t.sfide.admin;
  return (
    <ul className="divide-y">
      {alerts.map((a) => (
        <li key={a.user_id} className="px-5 py-3 text-sm">
          {fmt(ta.alertLine, {
            name: `${a.username ?? "—"}${a.bib_number != null ? ` #${a.bib_number}` : ""}`,
            opponents: a.opponents.map((o) => fmt(ta.alertOpp, { name: o.username ?? "—", n: o.wins })).join(", "),
            n: a.challenges, gain: a.gain > 0 ? `+${a.gain}` : a.gain,
          })}
        </li>
      ))}
    </ul>
  );
}
export const alertsSub = (text: string) => fmt(text, { n: ALERT_DAYS });
/** A search for the meeting point on Google Maps (it is free text, without coordinates), opened by the admin. */
const placeOnMap = (place: string, city: string | null) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([place, city].filter(Boolean).join(", "))}`;

type Ask = null | "reject" | "cancel";

/** The page of one challenge for PEAQ. `onChanged` reads it again after every action (also after a refusal of the database). */
export function AdminChallengeView({ c, onChanged }: { c: AdminChallengeDetail; onChanged: () => Promise<unknown> | void }) {
  const { t, lang } = useAppLang();
  const ta = t.sfide.admin, ts = t.sfide;
  const qc = useQueryClient();
  const [checks, setChecks] = useState<Record<ApproveCheck, boolean>>({ day: false, early: false, place: false, route: false, texts: false });
  const [ask, setAsk] = useState<Ask>(null);
  const [reason, setReason] = useState<RejectReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<AdminChallengeError | null>(null);
  const started = Date.parse(c.starts_at) <= Date.now();
  const creatorName = c.creator?.username ?? "—";
  const refresh = async () => { await onChanged(); void qc.invalidateQueries({ queryKey: ["admin", "challenges"] }); void qc.invalidateQueries({ queryKey: ["admin", "attention"] }); };
  const act = useMutation({
    mutationFn: async (a: "approve" | "reject" | "cancel"): Promise<string> => {
      if (a === "approve") { await adminChallenges.approve(c.id, c.revision, checks); return ta.approved; }
      if (a === "reject") { const r = await adminChallenges.reject(c.id, c.revision, reason!, note); return r.final ? ta.rejectedFinal : ta.rejected; }
      await adminChallenges.cancel(c.id, note); return ta.cancelled;
    },
    onSuccess: async (done) => { setAsk(null); setError(null); toast.success(done); await refresh(); },
    onError: async (e) => { setError(adminChallengeError(e)); await refresh(); },
  });
  const open = (a: Ask) => { setReason(null); setNote(""); setError(null); setAsk(a); };
  const allChecked = APPROVE_CHECKS.every((k) => checks[k]);
  const noteOk = note.trim().length > 0 && note.trim().length <= 300;
  const accepted = c.participants.filter((p) => p.status === "accepted");
  const others = c.participants.filter((p) => p.status !== "accepted");
  const info = (label: string, value: ReactNode) => <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words text-sm">{value}</dd></div>;
  const who = c.open_city
    ? fmt(ta.openCity, { city: c.city ?? "—", a: Math.max(0, (c.center_rating ?? 0) - RULES_V5.rating_window), b: Math.min(1000, (c.center_rating ?? 0) + RULES_V5.rating_window) })
    : ta.onlyInvited;
  const cancellable = (LIVE as string[]).includes(c.status) || c.status === "order" || c.status === "disputed";
  const toDecide = c.status === "order" || c.status === "disputed" || (c.status === "approved" && started);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className={titleCls}>{c.title}</h1>
        <Badge tone={adminStateTone(c.status)}>{ts.state[c.status]}</Badge>
        <Badge>{ts.kind[c.kind]}</Badge>
        {c.revision > 1 && <Badge>{fmt(ta.version, { n: c.revision })}</Badge>}
        {c.rejections > 0 && <Badge tone="warning">{fmt(ta.rejections, { n: c.rejections, max: RULES_V5.max_rejections })}</Badge>}
      </div>
      {error && !ask && <div className="mb-4"><Notice tone="error">{ta.errors[error]}</Notice></div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={ta.challenge}>
          <dl className="space-y-4">
            {info(ta.facts.day, day(c.starts_at, lang))}
            {info(ta.facts.start, when(c.starts_at, lang))}
            {info(ta.facts.place, c.meeting_place)}
            {info(ta.facts.distance, fmt(ts.km, { km: kmText(c.distance_m) }))}
            {info(ta.facts.places, fmt(ta.accepted, { a: accepted.length, b: c.places }))}
            {info(ta.facts.who, who)}
            {info(ta.facts.sent, when(c.sent_at, lang))}
            {info(ta.message, c.message ?? ta.noMessage)}
            {c.resolution_note && info(ta.resolution, c.resolution_note)}
          </dl>
        </Section>

        <Section title={ta.creator}>
          {c.creator ? (
            <dl className="space-y-4">
              {info(ta.p.athlete, <span className="flex flex-wrap items-center gap-2">{creatorName}{c.creator.bib_number != null && <span className="text-muted-foreground">#{c.creator.bib_number}</span>}
                {c.creator.league && <LeagueChip league={c.creator.league}>{t.leagues[c.creator.league]}</LeagueChip>}{c.creator.suspended && <Badge tone="danger">{ta.suspended}</Badge>}</span>)}
              {info(ta.p.rating, c.creator.rating ?? "—")}
              {info(ta.stats.races, c.creator.peaq_races)}
              {info(ta.stats.created, c.creator.challenges.created)}
              {info(ta.stats.approved, c.creator.challenges.approved)}
              {info(ta.stats.rejections, c.creator.challenges.rejections)}
              {info(ta.stats.cancelled, c.creator.challenges.cancelled)}
              {info(ta.stats.since, day(c.creator.created_at, lang))}
              {c.creator.username && <Link to="/admin/search" search={{ q: c.creator.username }} className={btnOutline}>{ta.openAthlete}</Link>}
            </dl>
          ) : <p className="text-sm text-muted-foreground">—</p>}
        </Section>
      </div>

      {/* The meeting point (a search on Google Maps: it is free text) and the Komoot route, loaded only on a tap as in the app. */}
      <div className="mt-4">
        <Section title={ta.mapTitle}>
          <div className="space-y-4">
            <p className="text-sm">{[c.meeting_place, c.city].filter(Boolean).join(" · ")}</p>
            <a href={placeOnMap(c.meeting_place, c.city)} target="_blank" rel="noopener noreferrer" className={cn(btnOutline, "inline-flex items-center gap-1")}>{ta.findPlace}<ExternalLink className="size-4" aria-hidden /></a>
            {c.route_url ? <RouteMap link={c.route_url} race={c.title} /> : <p className="text-sm text-muted-foreground">{ta.noRoute}</p>}
          </div>
        </Section>
      </div>

      {/* Approve or refuse: only while it waits for PEAQ and before the start. */}
      {c.status === "pending" && !started && (
        <div className="mt-4">
          <Section title={ta.checks}>
            <div className="space-y-1">
              {APPROVE_CHECKS.map((k) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={checks[k]} onChange={(e) => setChecks((x) => ({ ...x, [k]: e.target.checked }))} />
                  {ta.check[k]}
                </label>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} disabled={!allChecked || act.isPending} onClick={() => act.mutate("approve")}>{allChecked ? ta.approve : ta.approveNeed}</button>
              <button type="button" className={btnOutline} disabled={act.isPending} onClick={() => open("reject")}>{ta.reject}</button>
            </div>
          </Section>
        </div>
      )}

      {toDecide && <div className="mt-4"><Resolve c={c} onDone={refresh} /></div>}

      <div className="mt-4">
        <Section title={fmt(ta.accepted, { a: accepted.length, b: c.places })}>
          <People c={c} rows={accepted} />
          {others.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-sm font-semibold">{ta.others}</h3>
              <ul className="divide-y rounded-xl border">
                {others.map((p) => <li key={p.user_id} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm"><span>{p.username ?? "—"}{p.bib_number != null && <span className="text-muted-foreground"> #{p.bib_number}</span>}</span><Badge>{ta.status[p.status]}</Badge></li>)}
              </ul>
            </>
          )}
        </Section>
      </div>

      {c.reviews.length > 0 && (
        <div className="mt-4">
          <Section title={ta.reviews}>
            <ul className="space-y-3">
              {c.reviews.map((r, i) => (
                <li key={i} className="text-sm">
                  <span className="font-medium">{fmt(ta.reviewLine, { decision: ta.decision[r.decision], admin: r.admin ?? "—", v: r.revision })}</span>
                  <span className="text-muted-foreground"> · {when(r.at, lang)}</span>
                  {r.reason && <span className="block">{ts.reject[r.reason]}{r.note ? `: «${r.note}»` : ""}</span>}
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      {c.reports.length > 0 && <div className="mt-4"><Reports c={c} onDone={refresh} /></div>}
      {c.alerts.length > 0 && <div className="mt-4"><Card title={ta.alertsAbout} sub={alertsSub(ta.alertsSub)}><AlertLines alerts={c.alerts} /></Card></div>}

      {cancellable && (
        <div className="mt-6">
          <button type="button" className={cn(btnOutline, "text-destructive")} disabled={act.isPending} onClick={() => open("cancel")}>{ta.cancel}</button>
        </div>
      )}

      <Sheet open={ask === "reject"} onOpenChange={(o) => { if (!o) setAsk(null); }} title={ta.rejectTitle}>
        <div className="space-y-4 px-sheet pb-4">
          <Chips label={ta.rejectWhat} value={reason ?? ("" as RejectReason)} onChange={setReason} options={REJECT_REASONS.map((r) => ({ value: r, label: ts.reject[r] }))} />
          <FormField id="ch-reject-note" label={fmt(ta.rejectNote, { name: creatorName })}>
            <Textarea id="ch-reject-note" rows={4} maxLength={300} value={note} placeholder={ta.rejectNotePh} onChange={(e) => setNote(e.target.value)} />
          </FormField>
          {c.rejections + 1 >= RULES_V5.max_rejections && <Notice>{fmt(ta.rejectFinal, { n: c.rejections + 1 })}</Notice>}
          {error && <Notice tone="error">{ta.errors[error]}</Notice>}
          <button type="button" className={cn(btnPrimary, "w-full")} disabled={!reason || !noteOk || act.isPending} onClick={() => act.mutate("reject")}>
            {!reason ? ta.errors.reason : !noteOk ? ta.rejectNeed : fmt(ta.rejectCta, { name: creatorName })}
          </button>
        </div>
      </Sheet>
      <Sheet open={ask === "cancel"} onOpenChange={(o) => { if (!o) setAsk(null); }} title={ta.cancel}>
        <div className="space-y-4 px-sheet pb-4">
          <FormField id="ch-cancel-note" label={ta.cancelNote}>
            <Textarea id="ch-cancel-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </FormField>
          {error && <Notice tone="error">{ta.errors[error]}</Notice>}
          <button type="button" className={cn(btnPrimary, "w-full")} disabled={!noteOk || act.isPending} onClick={() => act.mutate("cancel")}>{noteOk ? ta.cancelCta : ta.cancelNeed}</button>
        </div>
      </Sheet>
    </>
  );
}

/** Who accepted, with check-in, outcome, confirmation, «Non è giusto» and what the result did. */
function People({ c, rows }: { c: AdminChallengeDetail; rows: AdminChallengeParticipant[] }) {
  const { t, lang } = useAppLang();
  const ta = t.sfide.admin, tr = t.sfide.result;
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">—</p>;
  const outcome = (p: AdminChallengeParticipant) => p.outcome === "finished" && p.place ? ordinal(p.place, lang) : p.outcome === "dnf" ? tr.dnf : p.outcome === "dns" ? tr.dns : "—";
  const result = (p: AdminChallengeParticipant) => {
    const parts: string[] = [];
    if (p.rated && p.rating_before != null && p.rating_after != null) { const d = p.rating_after - p.rating_before; parts.push(`${p.rating_before} → ${p.rating_after} (${d > 0 ? `+${d}` : d})`); }
    if (p.capped) parts.push(fmt(tr.capped, { n: RULES_V5.rated_per_month }));
    if (p.xp) parts.push(fmt(tr.xp, { n: p.xp }));
    return parts.join(" · ") || "—";
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b">
            <th className={headCls}>{ta.p.athlete}</th><th className={headCls}>{ta.p.league}</th><th className={headCls}>{ta.p.rating}</th>
            {c.kind === "rated" && <th className={headCls}>{ta.p.counts}</th>}
            <th className={headCls}>{ta.p.checkIn}</th><th className={headCls}>{ta.p.outcome}</th><th className={headCls}>{ta.p.confirmed}</th><th className={headCls}>{ta.p.dispute}</th><th className={headCls}>{ta.p.result}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.user_id} className="border-b last:border-0">
              <td className={`${cellCls} font-medium`}>{p.username ?? "—"}{p.bib_number != null && <span className="font-normal text-muted-foreground"> #{p.bib_number}</span>}</td>
              <td className={cellCls}>{p.league ? <LeagueChip league={p.league}>{t.leagues[p.league]}</LeagueChip> : "—"}</td>
              <td className={`${cellCls} tabular-nums`}>{p.rating ?? "—"}</td>
              {c.kind === "rated" && <td className={cellCls}>{p.counts ? <Badge tone="success">{t.sfide.page.counts}</Badge> : <Badge>{t.sfide.page.notCounts}</Badge>}</td>}
              <td className={`${cellCls} whitespace-nowrap`}>{p.checked_in_at ? when(p.checked_in_at, lang) : "—"}</td>
              <td className={cellCls}>{outcome(p)}</td>
              <td className={`${cellCls} whitespace-nowrap`}>{p.confirmed_at ? when(p.confirmed_at, lang) : "—"}</td>
              <td className={cellCls}>{p.dispute_reason ? <span><Badge tone="danger">{t.sfide.confirm.reason[p.dispute_reason]}</Badge>{p.dispute_text && <span className="mt-1 block text-xs">«{p.dispute_text}»</span>}</span> : "—"}</td>
              <td className={`${cellCls} text-xs`}>{result(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The finishing order to decide (an order to confirm, «Non è giusto», or an approved challenge after the start whose
 * creator didn't write it): it counts as written, or PEAQ writes it again with anyone who accepted. Applied at once.
 */
function Resolve({ c, onDone }: { c: AdminChallengeDetail; onDone: () => Promise<unknown> }) {
  const { t, lang } = useAppLang();
  const ta = t.sfide.admin, to = t.sfide.order;
  const written = c.status === "order" || c.status === "disputed";
  const [mode, setMode] = useState<"keep" | "rewrite">(written ? "keep" : "rewrite");
  const [rows, setRows] = useState<{ user_id: string; username: string | null; outcome: Outcome }[]>(() => {
    const rank = (p: AdminChallengeParticipant) => (p.outcome === "finished" ? p.place ?? 99 : p.outcome === "dnf" ? 100 : p.outcome === "dns" ? 101 : p.checked_in_at ? 50 : 102);
    return c.participants.filter((p) => p.status === "accepted").sort((a, b) => rank(a) - rank(b) || (a.username ?? "").localeCompare(b.username ?? ""))
      .map((p) => ({ user_id: p.user_id, username: p.username, outcome: p.outcome ?? (p.checked_in_at ? "finished" : "dns") }));
  });
  const [note, setNote] = useState("");
  const [error, setError] = useState<AdminChallengeError | null>(null);
  const places = orderRows(rows), problem = mode === "rewrite" ? orderProblem(rows) : null;
  const go = useMutation({
    mutationFn: () => adminChallenges.resolve(c.id, mode === "rewrite" ? places : null, note),
    onSuccess: async () => { setError(null); toast.success(ta.resolved); await onDone(); },
    onError: async (e) => { setError(adminChallengeError(e)); await onDone(); },
  });
  const arrow = "flex size-11 items-center justify-center rounded-lg border bg-background disabled:opacity-30";
  return (
    <Section title={written ? ta.resolve : ta.writeOrder} sub={written ? ta.resolveSub : ta.writeOrderSub}>
      {written && (
        <div className="mb-4">
          <Chips label={ta.resolve} value={mode} onChange={setMode} options={[{ value: "keep", label: ta.keep }, { value: "rewrite", label: ta.rewrite }]} />
        </div>
      )}
      {mode === "rewrite" && (
        <ol className="mb-4 divide-y rounded-xl border">
          {rows.map((r, i) => {
            const name = r.username ?? "—", place = places[i]?.place;
            return (
              <li key={r.user_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="w-10 shrink-0 text-center font-semibold tabular-nums">{place ? ordinal(place, lang) : "—"}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                <label>
                  <span className="sr-only">{fmt(to.outcome, { name })}</span>
                  <select value={r.outcome} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, outcome: e.target.value as Outcome } : y)))} className="min-h-11 rounded-lg border bg-background px-2 text-sm">
                    {(["finished", "dnf", "dns"] as const).map((o) => <option key={o} value={o}>{to[o]}</option>)}
                  </select>
                </label>
                <button type="button" className={arrow} disabled={i === 0} onClick={() => setRows((x) => move(x, i, -1))} aria-label={fmt(to.up, { name })}><ChevronUp className="size-4" aria-hidden /></button>
                <button type="button" className={arrow} disabled={i === rows.length - 1} onClick={() => setRows((x) => move(x, i, 1))} aria-label={fmt(to.down, { name })}><ChevronDown className="size-4" aria-hidden /></button>
              </li>
            );
          })}
        </ol>
      )}
      <FormField id="ch-resolve-note" label={ta.resolveNote}>
        <Textarea id="ch-resolve-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
      {error && <div className="mt-3"><Notice tone="error">{ta.errors[error]}</Notice></div>}
      <button type="button" className={cn(btnPrimary, "mt-4")} disabled={!!problem || go.isPending} onClick={() => go.mutate()}>{problem ? to.need[problem] : ta.resolveCta}</button>
    </Section>
  );
}

/** The reports of the challenge, handled as those of the clubs (content_reports). */
function Reports({ c, onDone }: { c: AdminChallengeDetail; onDone: () => Promise<unknown> }) {
  const { t, lang } = useAppLang();
  const ta = t.sfide.admin, tc = t.club.admin;
  const [error, setError] = useState(false);
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "reviewed" | "dismissed" | "open" }) => adminChallenges.reviewReport(id, status),
    onSuccess: async () => { setError(false); await onDone(); }, onError: async () => { setError(true); await onDone(); },
  });
  const status = { open: tc.stOpen, reviewed: tc.stReviewed, dismissed: tc.stDismissed } as Record<string, string>;
  const reasons = t.sfide.report.reason as Record<string, string>;
  return (
    <Panel>
      <div className="border-b px-5 py-3"><h2 className="text-base font-semibold">{ta.reports}</h2></div>
      {error && <div className="px-5 pt-3"><Notice tone="error">{t.admin.saveError}</Notice></div>}
      <ul className="divide-y">
        {c.reports.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{(r.reason && reasons[r.reason]) ?? r.reason ?? "—"}</span>
              <span className="text-muted-foreground"> · {r.reporter ?? tc.anon} · {when(r.at, lang)}</span>
              {r.details && <span className="block">«{r.details}»</span>}
            </span>
            <span className="flex items-center gap-1">
              <Badge tone={r.status === "open" ? "warning" : r.status === "reviewed" ? "success" : "neutral"}>{status[r.status] ?? r.status}</Badge>
              {r.status === "open" ? (
                <>
                  <button type="button" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, status: "reviewed" })} className={actionCls}>{tc.review}</button>
                  <button type="button" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, status: "dismissed" })} className={`${actionCls} text-muted-foreground`}>{tc.dismiss}</button>
                </>
              ) : <button type="button" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, status: "open" })} className={`${actionCls} text-muted-foreground`}>{tc.reopen}</button>}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
