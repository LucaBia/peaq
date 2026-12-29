import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus, Copy, ExternalLink, MessageCircle, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { downloadIcs, googleCalendarUrl, type CalendarEntry } from "@/lib/app/calendar";
import {
  challengeError, challengeLink, challengeLongDay, challengeQr, challengesService, challengeTime, CHALLENGE_REPORT_REASONS, kmText, LIVE, RULES_V5,
  type ChallengeDetail, type ChallengeError, type ChallengeHome, type ChallengeParticipant, type ChallengeReportReason, type DisputeReason, type InviteCandidate,
} from "@/lib/app/challenges";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { leagueColorVar, leagueInk, type League } from "@/lib/app/rating";
import { siteOrigin } from "@/lib/app/platform";
import { RouteMap } from "./Events";
import { Qr } from "./Lobby";
import { ChallengeRulesSheet, Cover, Num, Pill, StatePill, useCountdown } from "./Challenges";
import {
  BackButton, ButtonLink, cardCls, Checkbox, focusCls, labelCls, mainButtonCls, Notice, PrimaryButton, RaceBar, RaceHead, Segmented, Sheet, staggerCls,
} from "./ui";

/**
 * The page of a challenge (Figma «Sfide · proposta» screens 3–8 and B–E), for everyone who can open it: who created it,
 * who was invited or accepted, who has the link, who sees it in Eventi because their rating is close. What it shows
 * depends on the state of the challenge and on who is reading; every action goes through a function of docs/sql/55.
 */
export function ChallengePage({ detail: d, userId, code, status, onChanged }: {
  detail: ChallengeDetail; userId: string; code?: string | null | undefined; status: ChallengeHome | null; onChanged: () => Promise<unknown> | void;
}) {
  const { t, lang } = useAppLang();
  const ts = t.sfide, tp = ts.page;
  const nav = useNavigate();
  const qc = useQueryClient();
  const countdown = useCountdown();
  const rules = status?.rules ?? RULES_V5;
  const now = Date.now();
  const started = now >= Date.parse(d.starts_at);
  const live = (LIVE as string[]).includes(d.status) && !started;
  const creator = d.access === "creator";
  const accepted = d.me.status === "accepted";
  const creatorName = d.creator?.username ?? ts.inbox.someone;
  const [error, setError] = useState<ChallengeError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "rules" | "cancel" | "leave" | "invite" | "dispute" | "report" | "calendar">(null);
  const refresh = async () => {
    await onChanged();
    void qc.invalidateQueries({ queryKey: ["challenges"] });
    void qc.invalidateQueries({ queryKey: ["inbox", userId] });
  };
  /** Runs an action, shows its refusal in the page, refreshes the challenge after it. */
  const run = (key: string, f: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(key); setError(null);
    f().then(async () => { setSheet(null); if (done) toast.success(done); await refresh(); }, (e) => { setSheet(null); setError(challengeError(e)); })
      .finally(() => setBusy(null));
  };
  const back = () => void nav({ to: "/app/events", search: { view: "challenges" } });
  const sub = [challengeTime(d.starts_at, lang), d.meeting_place].join(" · ");
  const showCountdown = (LIVE as string[]).includes(d.status) && daysAhead(d.starts_at) ? countdown(d.starts_at) : null;

  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <RaceBar left={<BackButton onBack={back} />} />
        <div className={cn("space-y-5 px-page pb-8", staggerCls)}>
          <RaceHead kicker={<span className="flex items-center gap-2">{ts.word}<StatePill status={d.status} /></span>} title={d.title} />
          <Cover iso={d.starts_at} kind={d.kind} sub={sub} grey={d.status === "rejected" || d.status === "cancelled" || d.status === "expired"} countdown={showCountdown} />

          <StateBlock d={d} creator={creator} creatorName={creatorName} rules={rules} />
          {error && <Notice tone="error">{ts.err[error]}</Notice>}

          {/* Accept (invited, link, rating close to mine), with the rules never ticked in advance. */}
          {!creator && live && !accepted && (
            <AcceptBlock d={d} creatorName={creatorName} busy={busy} onRules={() => setSheet("rules")}
              onAccept={() => run("accept", () => challengesService.accept(d.id, code, true), ts.accept.in)}
              onDecline={d.me.status === "invited" ? () => run("decline", () => challengesService.leave(d.id), ts.accept.declined) : undefined}
              onHide={d.access === "city" ? () => run("hide", async () => { await challengesService.hide(d.id); back(); }, ts.accept.hidden) : undefined} />
          )}

          {/* My QR for the check-in: from the approval to the end of the check-in. */}
          {!creator && accepted && d.me.code && d.status === "approved" && now <= Date.parse(d.check_in_closes) && (
            <MyQr code={d.me.code} checkedIn={d.me.checked_in} creatorName={creatorName} />
          )}

          {d.status === "order" && <ConfirmBlock d={d} creator={creator} busy={busy}
            onConfirm={() => run("confirm", async () => { if ((await challengesService.confirm(d.id)).applied) toast.success(ts.confirm.applied); })} onDispute={() => setSheet("dispute")} />}
          {d.status === "done" && <ResultBlock d={d} rules={rules} canRematch={!!status?.canCreate} />}

          {creator && <CreatorDay d={d} now={now} />}

          <Facts d={d} />
          {d.route_url && <RouteMap link={d.route_url} race={d.title} />}
          {d.message && (
            <section className={cn(cardCls, "space-y-1 p-5")}>
              <h2 className={cn(labelCls, "text-muted-foreground")}>{fmt(tp.message, { name: creatorName })}</h2>
              <p className="whitespace-pre-line text-body">{d.message}</p>
            </section>
          )}

          {d.kind === "rated" && (LIVE as string[]).includes(d.status) && <RatedBlock d={d} rules={rules} />}
          {d.kind === "friendly" && (LIVE as string[]).includes(d.status) && (
            <Notice>{fmt(tp.friendly, { xp: rules.xp_finished, n: rules.xp_per_month })}</Notice>
          )}

          {creator && live && <InviteBlock d={d} onInvite={() => setSheet("invite")} />}
          <People d={d} creator={creator} userId={userId} />
          {creator && (d.status === "pending" || d.status === "rejected") && !started && <Flow kind={d.kind} xp={rules.xp_finished} />}

          {/* What else I can do, at the bottom. */}
          <div className="space-y-2 pt-2">
            {creator && (d.status === "pending" || d.status === "rejected") && !started && (
              <ButtonLink to="/app/challenges/$challengeId/edit" params={{ challengeId: d.id }} variant={d.status === "rejected" ? "primary" : "outline"}>
                {d.status === "rejected" ? tp.change : tp.edit}
              </ButtonLink>
            )}
            {accepted && live && (
              <PrimaryButton variant="outline" onClick={() => setSheet("calendar")}><CalendarPlus className="size-5" aria-hidden />{tp.calendar}</PrimaryButton>
            )}
            {!creator && accepted && live && <PrimaryButton variant="ghost" onClick={() => setSheet("leave")}>{tp.leave}</PrimaryButton>}
            {creator && live && <PrimaryButton variant="ghost" onClick={() => setSheet("cancel")}>{tp.cancelChallenge}</PrimaryButton>}
            {!creator && (d.reported ? <p className="px-2 text-center text-body-sm text-muted-foreground">{ts.report.already}</p>
              : <PrimaryButton variant="ghost" onClick={() => setSheet("report")}>{ts.report.cta}</PrimaryButton>)}
          </div>
        </div>
      </main>

      <ChallengeRulesSheet open={sheet === "rules"} onOpenChange={(o) => setSheet(o ? "rules" : null)} />
      <AskSheet open={sheet === "cancel"} onClose={() => setSheet(null)} title={tp.cancelChallenge} text={tp.cancelAsk} yes={tp.cancelYes} no={tp.keep} busy={busy === "cancel"}
        onYes={() => run("cancel", () => challengesService.cancel(d.id), tp.cancelled)} />
      <AskSheet open={sheet === "leave"} onClose={() => setSheet(null)} title={tp.leave} text={fmt(tp.leaveAsk, { name: creatorName })} yes={tp.leaveYes} no={tp.keep} busy={busy === "leave"}
        onYes={() => run("leave", () => challengesService.leave(d.id), tp.left)} />
      {creator && <InviteSheet d={d} open={sheet === "invite"} onClose={() => setSheet(null)} onInvited={refresh} />}
      <DisputeSheet open={sheet === "dispute"} onClose={() => setSheet(null)} busy={busy === "dispute"}
        onSend={(reason, text) => run("dispute", () => challengesService.dispute(d.id, reason, text), ts.confirm.sent)} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} busy={busy === "report"}
        onSend={(reason, text) => run("report", () => challengesService.report(d.id, reason, text, code), ts.report.sent)} />
      <CalendarSheet d={d} open={sheet === "calendar"} onClose={() => setSheet(null)} />
    </>
  );
}

/** True while the day of the challenge is today or later (the countdown on the cover). */
const daysAhead = (iso: string) => Date.parse(iso) > Date.now() - 6 * 3_600_000;

/** What the state of the challenge means for me, under the cover. */
function StateBlock({ d, creator, creatorName, rules }: { d: ChallengeDetail; creator: boolean; creatorName: string; rules: typeof RULES_V5 }) {
  const { t } = useAppLang();
  const ts = t.sfide, tp = ts.page;
  if (d.status === "pending") return <Notice>{creator ? tp.pendingCreator : tp.pendingOther}</Notice>;
  if (d.status === "approved") return Date.now() >= Date.parse(d.starts_at) ? <Notice>{tp.running}</Notice> : <Notice tone="success">{tp.approved}</Notice>;
  if (d.status === "rejected" && d.last_rejection) {
    const field = ts.rejectField[d.last_rejection.reason];
    return (
      <section className="space-y-1 rounded-card p-4" style={{ background: "#fdecea" }}>
        <p className="text-body font-medium" style={{ color: "#b42318" }}>{ts.form.reason}</p>
        {d.last_rejection.note && <p className="text-body-sm" style={{ color: "#7a1a12" }}>«{d.last_rejection.note}»</p>}
        <p className="text-body-sm font-medium" style={{ color: "#7a1a12" }}>{fmt(tp.rejectedField, { field })}</p>
        {d.rejections != null && <p className="text-body-sm" style={{ color: "#7a1a12" }}>{fmt(tp.rejections, { n: d.rejections, max: d.max_rejections })}</p>}
      </section>
    );
  }
  if (d.status === "disputed") return <Notice>{tp.disputed}</Notice>;
  if (d.status === "cancelled" && d.cancel_reason) return <Notice>{fmt(tp.cancelledBy[d.cancel_reason], { name: creatorName, n: d.max_rejections })}</Notice>;
  if (d.status === "expired") return <Notice>{tp.expired}</Notice>;
  if (d.status === "no_result") return <Notice>{fmt(tp.noResult, { n: rules.order_hours })}</Notice>;
  return null;
}

function AcceptBlock({ d, creatorName, busy, onRules, onAccept, onDecline, onHide }: {
  d: ChallengeDetail; creatorName: string; busy: string | null; onRules: () => void; onAccept: () => void; onDecline?: (() => void) | undefined; onHide?: (() => void) | undefined;
}) {
  const { t } = useAppLang();
  const ta = t.sfide.accept;
  const [ok, setOk] = useState(false);
  const full = d.accepted >= d.places;
  return (
    <section className={cn(cardCls, "space-y-4 p-5")}>
      <p className="text-section-title font-medium">{fmt(ta.title, { name: creatorName })}</p>
      {d.access === "city" && d.city && d.rating_from != null && d.rating_to != null && (
        <p className="text-body-sm text-muted-foreground">{fmt(ta.cityWhy, { city: d.city, a: d.rating_from, b: d.rating_to })}</p>
      )}
      {d.access === "link" && d.me.status == null && <p className="text-body-sm text-muted-foreground">{t.sfide.page.notMine}</p>}
      {d.kind === "rated" && !d.me.counts && <p className="text-body-sm text-muted-foreground">{ta.noRace}</p>}
      {!full && (
        <div className="flex flex-wrap items-center gap-x-1">
          <Checkbox id="ch-accept-rules" checked={ok} onChange={setOk}>{ta.rules}</Checkbox>
          <span aria-hidden className="text-body-sm text-muted-foreground">·</span>
          <button type="button" onClick={onRules} className={cn("min-h-tap text-body-sm font-medium text-primary underline-offset-4 hover:underline", focusCls)}>{ta.read}</button>
        </div>
      )}
      <PrimaryButton disabled={full || !ok} loading={busy === "accept"} onClick={onAccept}>{full ? ta.full : ok ? ta.cta : ta.needRules}</PrimaryButton>
      {onDecline && <PrimaryButton variant="ghost" disabled={!!busy} onClick={onDecline}>{ta.decline}</PrimaryButton>}
      {onHide && <PrimaryButton variant="ghost" disabled={!!busy} onClick={onHide}>{ta.hide}</PrimaryButton>}
    </section>
  );
}

/** My QR (the id of my place in the challenge): the creator reads it at the meeting point; the code under it, to send when the phone can't read QR codes. */
function MyQr({ code, checkedIn, creatorName }: { code: string; checkedIn: boolean; creatorName: string }) {
  const { t } = useAppLang();
  const tp = t.sfide.page;
  const [show, setShow] = useState(false);
  if (checkedIn) return <Notice tone="success">{tp.checkedIn}</Notice>;
  return (
    <section className={cn(cardCls, "space-y-3 p-5 text-center")}>
      <h2 className="text-section-title font-medium">{tp.myQr}</h2>
      <Qr value={challengeQr(code)} label={tp.myQr} />
      <p className="text-body-sm text-muted-foreground">{fmt(tp.myQrSub, { name: creatorName })}</p>
      <button type="button" onClick={() => setShow((s) => !s)} className={cn("min-h-tap text-body-sm font-medium text-primary", focusCls)}>{show ? tp.hideCode : tp.showCode}</button>
      {show && (
        <div className="space-y-2">
          <p className="break-all rounded-box bg-muted px-3 py-2 font-mono text-body-sm">{code}</p>
          <p className="text-body-sm text-muted-foreground">{fmt(tp.codeNote, { name: creatorName })}</p>
          <PrimaryButton variant="outline" onClick={() => { void navigator.clipboard?.writeText(code).then(() => toast.success(tp.codeCopied), () => undefined); }}><Copy className="size-5" aria-hidden />{tp.copyCode}</PrimaryButton>
        </div>
      )}
    </section>
  );
}

/** For whoever created it: the check-in and the finishing order, each in its time. */
function CreatorDay({ d, now }: { d: ChallengeDetail; now: number }) {
  const { t, lang } = useAppLang();
  const tp = t.sfide.page;
  const opens = Date.parse(d.check_in_opens), closes = Date.parse(d.check_in_closes), start = Date.parse(d.starts_at), until = Date.parse(d.order_until);
  if (d.status === "approved" && now < opens) return <Notice>{fmt(tp.checkInOpens, { time: challengeTime(d.check_in_opens, lang) })}</Notice>;
  const checkIn = d.status === "approved" && now >= opens && now <= closes;
  const order = (d.status === "approved" || d.status === "order") && now >= start && now <= until;
  if (!checkIn && !order) return null;
  return (
    <div className="space-y-2">
      {checkIn && <ButtonLink to="/app/challenges/$challengeId/checkin" params={{ challengeId: d.id }}>{tp.checkInCta}</ButtonLink>}
      {order && <ButtonLink to="/app/challenges/$challengeId/order" params={{ challengeId: d.id }} variant={checkIn ? "outline" : "primary"}>{d.status === "order" ? tp.orderChange : tp.orderCta}</ButtonLink>}
      {order && <p className="px-2 text-center text-body-sm text-muted-foreground">{fmt(tp.orderUntil, { when: `${challengeLongDay(d.order_until, lang)} ${challengeTime(d.order_until, lang)}` })}</p>}
    </div>
  );
}

function Facts({ d }: { d: ChallengeDetail }) {
  const { t, lang } = useAppLang();
  const f = t.sfide.page.facts;
  const items: [string, ReactNode, boolean?][] = [
    [f.day, challengeLongDay(d.starts_at, lang)], [f.start, challengeTime(d.starts_at, lang)],
    [f.place, d.meeting_place, true], [f.distance, fmt(t.sfide.km, { km: kmText(d.distance_m) })], [f.kind, t.sfide.kind[d.kind]],
  ];
  if (d.creator?.username) items.push([f.by, `${d.creator.username}${d.creator.bib_number != null ? ` · #${d.creator.bib_number}` : ""}`, true]);
  return (
    <section className={cn(cardCls, "p-5")}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        {items.map(([k, v, wide]) => (
          <div key={k} className={wide ? "col-span-2" : undefined}>
            <dt className={cn(labelCls, "text-muted-foreground")}>{k}</dt>
            <dd className="mt-0.5 text-card-title leading-snug">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** «Per il rating» (how many with a PEAQ race are in, of the 5 needed) and «In palio per te». */
function RatedBlock({ d, rules }: { d: ChallengeDetail; rules: typeof RULES_V5 }) {
  const { t, lang } = useAppLang();
  const tp = t.sfide.page;
  const ok = d.counting >= d.min_counted;
  const s = d.stake;
  return (
    <>
      <section className={cn(cardCls, "space-y-3 p-5")} style={ok ? { background: "rgba(21, 128, 61, 0.05)", borderColor: "rgba(21, 128, 61, 0.3)" } : undefined}>
        <div className="flex items-center justify-between gap-2">
          <h2 className={cn(labelCls, "text-muted-foreground")}>{tp.meter}</h2>
          <Pill tone={ok ? "green" : "amber"}>{ok ? tp.meterOk : fmt(tp.meterOf, { n: d.counting, min: d.min_counted })}</Pill>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: Math.max(d.min_counted, d.counting) }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < d.counting ? "#15803d" : "var(--border)" }} />)}
        </div>
        <p className="text-body-sm text-muted-foreground">{fmt(tp.meterNote, { min: d.min_counted })}</p>
      </section>
      {s && (
        <section className={cn(cardCls, "space-y-3 p-5")}>
          <h2 className={cn(labelCls, "text-muted-foreground")}>{tp.stake}</h2>
          {!s.counts ? <p className="text-body">{tp.stakeNoRace}</p>
            : s.capped ? <p className="text-body">{fmt(tp.stakeCapped, { n: rules.rated_per_month })}</p>
            : !s.places || s.places.length === 0 ? <p className="text-body">{tp.stakeWait}</p>
            : (
              <>
                <ol className="grid grid-cols-3 gap-2">
                  {s.places.map((p) => (
                    <li key={p.place} className="rounded-box bg-muted px-2 py-2 text-center">
                      <span className="block text-note text-muted-foreground">{ordinal(p.place, lang)}</span>
                      <span className={cn("block text-card-title font-semibold tabular-nums", p.delta > 0 ? "text-success-ink" : p.delta < 0 ? "text-destructive" : "")}>{p.delta > 0 ? `+${p.delta}` : p.delta}</span>
                    </li>
                  ))}
                </ol>
                <p className="text-body-sm text-muted-foreground">{tp.stakeNote}</p>
              </>
            )}
        </section>
      )}
    </>
  );
}

/** WhatsApp, the link, and the people of the app (who I follow, my club, past challenges). */
function InviteBlock({ d, onInvite }: { d: ChallengeDetail; onInvite: () => void }) {
  const { t, lang } = useAppLang();
  const ti = t.sfide.invite;
  const link = d.invite_code ? challengeLink(d.id, d.invite_code) : null;
  const text = fmt(ti.text, { day: challengeLongDay(d.starts_at, lang), time: challengeTime(d.starts_at, lang), place: d.meeting_place, kind: d.kind === "rated" ? ti.textRated : ti.textFriendly });
  const [copied, setCopied] = useState(false);
  return (
    <section className={cn(cardCls, "space-y-3 p-5")}>
      <h2 className="text-section-title font-medium">{ti.title}</h2>
      {link && (
        <>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`} target="_blank" rel="noopener noreferrer" className={mainButtonCls("primary")}><MessageCircle className="size-5" aria-hidden />{ti.whatsapp}</a>
          <PrimaryButton variant="outline" onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); toast.success(ti.copied); }, () => undefined); }}>
            <Copy className="size-5" aria-hidden />{copied ? ti.copied : ti.copy}
          </PrimaryButton>
        </>
      )}
      <PrimaryButton variant="outline" onClick={onInvite}><UserPlus className="size-5" aria-hidden />{ti.fromApp}</PrimaryButton>
    </section>
  );
}

function InviteSheet({ d, open, onClose, onInvited }: { d: ChallengeDetail; open: boolean; onClose: () => void; onInvited: () => Promise<unknown> }) {
  const { t } = useAppLang();
  const ti = t.sfide.invite;
  const list = useQuery({ queryKey: ["challenges", "candidates", d.id], queryFn: () => challengesService.candidates(d.id), enabled: open });
  const sources = useMemo(() => (["following", "club", "past"] as const).filter((s) => (list.data ?? []).some((c) => c.source === s)), [list.data]);
  const [from, setFrom] = useState<InviteCandidate["source"]>("following");
  const shown = sources.includes(from as never) ? from : sources[0];
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ChallengeError | null>(null);
  const invite = (c: InviteCandidate) => {
    setBusy(c.user_id); setErr(null);
    challengesService.invite(d.id, [c.user_id]).then(async () => { toast.success(ti.sent1); await list.refetch(); await onInvited(); }, (e) => setErr(challengeError(e))).finally(() => setBusy(null));
  };
  const rows = (list.data ?? []).filter((c) => c.source === shown);
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={ti.fromApp}>
      <div className="space-y-3 px-sheet pb-4">
        {sources.length > 1 && shown && <Segmented look="white" label={ti.from} value={shown} onChange={setFrom} options={sources.map((s) => ({ value: s, label: ti[s] }))} />}
        {err && <Notice tone="error">{t.sfide.err[err]}</Notice>}
        {list.isError ? <Notice tone="error">{t.sfide.loadError}</Notice> : list.isLoading ? null : rows.length === 0 ? <p className="text-body-sm text-muted-foreground">{ti.empty}</p> : (
          <ul className="divide-y">
            {rows.map((c) => (
              <li key={c.user_id} className="flex min-h-row items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-card-title font-medium">{c.username ?? "—"}</span>
                  <span className="flex items-center gap-2 text-body-sm text-muted-foreground">{c.bib_number != null && `#${c.bib_number}`}{c.league && <LeagueDot league={c.league} />}</span>
                </span>
                {c.status === "invited" ? <span className="text-body-sm text-muted-foreground">{ti.sent}</span>
                  : c.status === "accepted" ? <span className="text-body-sm text-muted-foreground">{ti.inside}</span>
                  : c.status === "declined" || c.status === "left" ? <span className="text-body-sm text-muted-foreground">{ti.declined}</span>
                  : <button type="button" disabled={!!busy} onClick={() => invite(c)} aria-label={`${ti.cta} ${c.username ?? ""}`.trim()}
                      className={cn("min-h-tap rounded-full bg-primary px-4 text-body-sm font-semibold text-primary-foreground disabled:opacity-60", focusCls)}>{ti.cta}</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

function LeagueDot({ league }: { league: League }) {
  const { t } = useAppLang();
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-note font-semibold" style={{ background: leagueColorVar(league), color: leagueInk(league) }}>{t.leagues[league]}</span>;
}

/** «Chi c'è»: who accepted (the creator also sees who was invited and who said no). */
function People({ d, creator, userId }: { d: ChallengeDetail; creator: boolean; userId: string }) {
  const { t } = useAppLang();
  const tp = t.sfide.page;
  const shown = d.participants.filter((p) => p.status === "accepted" || creator);
  if (shown.length === 0) return null;
  const tag = (p: ChallengeParticipant) => p.status === "invited" ? tp.invitedTag : p.status === "declined" ? tp.declinedTag : p.status === "left" ? tp.leftTag : null;
  return (
    <section className="space-y-2">
      <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{fmt(tp.who, { a: d.accepted, b: d.places })}</h2>
      <ul className={cn(cardCls, "divide-y")}>
        {shown.map((p) => (
          <li key={p.user_id} className={cn("flex min-h-row items-center gap-3 px-4 py-2", p.status !== "accepted" && "opacity-70")}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-card-title font-medium">{p.username ?? "—"}{p.user_id === userId && <span className="font-normal text-muted-foreground"> · {tp.you}</span>}</span>
              <span className="flex flex-wrap items-center gap-2 text-body-sm text-muted-foreground">
                {p.bib_number != null && `#${p.bib_number}`}{p.league && <LeagueDot league={p.league} />}{p.rating != null && <span className="tabular-nums">{p.rating}</span>}
                {p.creator && <span>{tp.creatorTag}</span>}{tag(p) && <span>{tag(p)}</span>}
              </span>
            </span>
            {d.kind === "rated" && p.status === "accepted" && <Pill tone={p.counts ? "green" : "grey"}>{p.counts ? tp.counts : tp.notCounts}</Pill>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «Come va avanti», for whoever created it while PEAQ looks at it. */
function Flow({ kind, xp }: { kind: ChallengeDetail["kind"]; xp: number }) {
  const { t } = useAppLang();
  const tp = t.sfide.page;
  const steps: [string, string?][] = [[tp.flow1], [tp.flow2, tp.flow2sub], [tp.flow3], [tp.flow4], [tp.flow5], [fmt(kind === "rated" ? tp.flow6rated : tp.flow6friendly, { xp })]];
  return (
    <section className={cn(cardCls, "space-y-3 p-5")}>
      <h2 className="text-section-title font-medium">{tp.flow}</h2>
      <ol className="space-y-3">{steps.map(([a, b], i) => <li key={a} className="flex items-start gap-3"><Num n={i + 1} /><span className="pt-0.5 text-body font-light">{a}{b && <span className="block text-body-sm text-muted-foreground">{b}</span>}</span></li>)}</ol>
    </section>
  );
}

/** The finishing order to confirm: «Confermo» or «Non è giusto» for who is in it; who isn't can only say it's not right. */
function ConfirmBlock({ d, creator, busy, onConfirm, onDispute }: { d: ChallengeDetail; creator: boolean; busy: string | null; onConfirm: () => void; onDispute: () => void }) {
  const { t, lang } = useAppLang();
  const tc = t.sfide.confirm;
  const until = d.confirm_until ? `${challengeLongDay(d.confirm_until, lang)} ${challengeTime(d.confirm_until, lang)}` : "";
  const inOrder = d.me.outcome != null;
  const order = d.participants.filter((p) => p.outcome != null);
  const mine = d.me.outcome === "finished" && d.me.place ? fmt(t.sfide.result.place, { n: ordinal(d.me.place, lang) }) : d.me.outcome === "dnf" ? t.sfide.result.dnf : d.me.outcome === "dns" ? t.sfide.result.dns : null;
  return (
    <section className={cn(cardCls, "space-y-3 p-5")}>
      <div className="flex items-center justify-between gap-2"><h2 className="text-section-title font-medium">{tc.title}</h2>{!creator && inOrder && !d.me.confirmed && <Pill tone="amber">{tc.toConfirm}</Pill>}</div>
      <OrderList rows={order} />
      {creator ? <p className="text-body-sm text-muted-foreground">{fmt(tc.waiting, { when: until })}</p>
        : d.me.confirmed ? <Notice tone="success">{fmt(tc.done, { when: until })}</Notice>
        : (
          <>
            {inOrder ? <>{mine && <p className="text-body font-medium">{fmt(tc.yours, { place: mine })}</p>}<p className="text-body-sm text-muted-foreground">{fmt(tc.until, { when: until })}</p></>
              : d.me.status === "accepted" && <p className="text-body-sm text-muted-foreground">{tc.notIn}</p>}
            {inOrder && <PrimaryButton loading={busy === "confirm"} disabled={!!busy} onClick={onConfirm}>{tc.cta}</PrimaryButton>}
            {d.me.status === "accepted" && <PrimaryButton variant="outline" disabled={!!busy} onClick={onDispute}>{tc.unfair}</PrimaryButton>}
          </>
        )}
    </section>
  );
}

/** The order as a list: place (or retired / not started) and name. */
function OrderList({ rows }: { rows: ChallengeParticipant[] }) {
  const { t, lang } = useAppLang();
  return (
    <ol className="divide-y rounded-card border">
      {rows.map((p) => (
        <li key={p.user_id} className="flex min-h-row items-center gap-3 px-4 py-2">
          <span className="w-12 shrink-0 font-semibold tabular-nums">{p.outcome === "finished" && p.place ? ordinal(p.place, lang) : "—"}</span>
          <span className="min-w-0 flex-1 truncate">{p.username ?? "—"}</span>
          {p.outcome !== "finished" && <span className="text-body-sm text-muted-foreground">{p.outcome === "dnf" ? t.sfide.result.dnf : t.sfide.result.dns}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The result: my place, my rating and XP, the standings, «Rivincita». */
function ResultBlock({ d, rules, canRematch }: { d: ChallengeDetail; rules: typeof RULES_V5; canRematch: boolean }) {
  const { t, lang } = useAppLang();
  const tr = t.sfide.result;
  const me = d.me;
  const place = me.outcome === "finished" && me.place ? fmt(tr.place, { n: ordinal(me.place, lang) }) : me.outcome === "dnf" ? tr.dnf : me.outcome === "dns" ? tr.dns : null;
  const rating = d.kind === "friendly" ? tr.friendly : d.rated === false ? fmt(tr.asFriendly, { min: d.min_counted })
    : me.rated && me.rating_before != null && me.rating_after != null ? null : me.capped ? fmt(tr.capped, { n: rules.rated_per_month }) : me.outcome ? tr.notCounted : null;
  const delta = me.rated && me.rating_before != null && me.rating_after != null ? me.rating_after - me.rating_before : null;
  const xp = me.xp ? fmt(tr.xp, { n: me.xp }) : me.outcome === "finished" ? fmt(tr.noXp, { n: rules.xp_per_month }) : me.outcome === "dnf" ? tr.noXpDnf : null;
  const order = d.participants.filter((p) => p.outcome != null);
  return (
    <section className="space-y-3">
      {place && (
        <div className={cn(cardCls, "space-y-2 p-5")}>
          <h2 className={cn(labelCls, "text-muted-foreground")}>{tr.title}</h2>
          <p className="font-display text-[2.5rem] leading-none">{place}</p>
          {delta != null && (
            <p className="text-body"><span className="text-muted-foreground">{tr.rating} </span><span className="tabular-nums">{me.rating_before} → {me.rating_after}</span>
              <span className={cn("ml-2 font-semibold tabular-nums", delta > 0 ? "text-success-ink" : delta < 0 ? "text-destructive" : "")}>{delta > 0 ? `+${delta}` : delta === 0 ? tr.unchanged : delta}</span></p>
          )}
          {rating && <p className="text-body-sm text-muted-foreground">{rating}</p>}
          {xp && <p className="text-body font-medium">{xp}</p>}
        </div>
      )}
      {order.length > 0 && (
        <div className="space-y-2">
          <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{tr.table}</h2>
          <ol className="divide-y rounded-card border">
            {order.map((p) => {
              const dlt = p.rated && p.rating_before != null && p.rating_after != null ? p.rating_after - p.rating_before : null;
              return (
                <li key={p.user_id} className="flex min-h-row items-center gap-3 px-4 py-2">
                  <span className="w-12 shrink-0 font-semibold tabular-nums">{p.outcome === "finished" && p.place ? ordinal(p.place, lang) : "—"}</span>
                  <span className="min-w-0 flex-1 truncate">{p.username ?? "—"}{p.outcome !== "finished" && <span className="text-body-sm text-muted-foreground"> · {p.outcome === "dnf" ? tr.dnf : tr.dns}</span>}</span>
                  {d.kind === "rated" && <span className={cn("text-body-sm tabular-nums", dlt && dlt > 0 ? "text-success-ink" : dlt && dlt < 0 ? "text-destructive" : "text-muted-foreground")}>{dlt == null || dlt === 0 ? tr.unchanged : dlt > 0 ? `+${dlt}` : dlt}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {canRematch && <ButtonLink to="/app/challenges/new" search={{ rematch: d.id }} variant="outline">{tr.rematch}</ButtonLink>}
    </section>
  );
}

/** A yes / no question in a sheet (cancel the challenge, I'm not coming any more). */
function AskSheet({ open, onClose, title, text, yes, no, busy, onYes }: { open: boolean; onClose: () => void; title: string; text: string; yes: string; no: string; busy: boolean; onYes: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title}>
      <div className="space-y-3 px-sheet pb-4">
        <p className="text-body">{text}</p>
        <PrimaryButton loading={busy} onClick={onYes}>{yes}</PrimaryButton>
        <PrimaryButton variant="ghost" onClick={onClose}>{no}</PrimaryButton>
      </div>
    </Sheet>
  );
}

function DisputeSheet({ open, onClose, busy, onSend }: { open: boolean; onClose: () => void; busy: boolean; onSend: (r: DisputeReason, text: string) => void }) {
  const { t } = useAppLang();
  const tc = t.sfide.confirm;
  const [reason, setReason] = useState<DisputeReason>("place");
  const [text, setText] = useState("");
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={tc.sheet}>
      <div className="space-y-3 px-sheet pb-4">
        <Segmented look="white" label={tc.sheet} value={reason} onChange={setReason} options={(["place", "missing", "other"] as const).map((r) => ({ value: r, label: tc.reason[r] }))} />
        <label className="block space-y-1">
          <span className={cn(labelCls, "text-muted-foreground")}>{tc.what}</span>
          <textarea value={text} rows={3} maxLength={300} placeholder={tc.whatPh} onChange={(e) => setText(e.target.value)} className="w-full rounded-card border-[1.5px] bg-background px-4 py-3 text-body outline-none focus:border-foreground" />
        </label>
        <PrimaryButton loading={busy} onClick={() => onSend(reason, text)}>{tc.send}</PrimaryButton>
      </div>
    </Sheet>
  );
}

function ReportSheet({ open, onClose, busy, onSend }: { open: boolean; onClose: () => void; busy: boolean; onSend: (r: ChallengeReportReason, text: string) => void }) {
  const { t } = useAppLang();
  const tr = t.sfide.report;
  const [reason, setReason] = useState<ChallengeReportReason | null>(null);
  const [text, setText] = useState("");
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={tr.title}>
      <div className="space-y-3 px-sheet pb-4">
        <div role="radiogroup" aria-label={tr.title} className="flex flex-wrap gap-2">
          {CHALLENGE_REPORT_REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
              className={cn("min-h-tap rounded-full border px-4 text-body-sm font-medium", reason === r ? "border-primary bg-primary text-primary-foreground" : "bg-background", focusCls)}>{tr.reason[r]}</button>
          ))}
        </div>
        <label className="block space-y-1">
          <span className={cn(labelCls, "text-muted-foreground")}>{tr.details}</span>
          <textarea value={text} rows={3} maxLength={500} onChange={(e) => setText(e.target.value)} className="w-full rounded-card border-[1.5px] bg-background px-4 py-3 text-body outline-none focus:border-foreground" />
        </label>
        <PrimaryButton disabled={!reason} loading={busy} onClick={() => reason && onSend(reason, text)}>{reason ? tr.send : t.sfide.err.reason}</PrimaryButton>
      </div>
    </Sheet>
  );
}

/** «Aggiungi al calendario»: Google Calendar or the .ics file, as for the races (2 hours long). */
function CalendarSheet({ d, open, onClose }: { d: ChallengeDetail; open: boolean; onClose: () => void }) {
  const { t } = useAppLang();
  const tc = t.gare30.calendar;
  if (typeof window === "undefined") return null;
  const start = Date.parse(d.starts_at), url = `${siteOrigin()}/app/challenges/${d.id}`;
  const entry: CalendarEntry = { title: d.title, start, end: start + 2 * 3_600_000, place: d.meeting_place, details: fmt(t.sfide.page.calendarDetails, { url }), url };
  const row = "flex min-h-row w-full items-center justify-between gap-3 border-b px-sheet py-2.5 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={tc.add}>
      <div className="border-t">
        <a href={googleCalendarUrl(entry)} target="_blank" rel="noopener noreferrer" onClick={onClose} className={row}>
          <span className="flex flex-col"><span className="text-card-title font-medium">{tc.google}</span><span className="text-body-sm text-muted-foreground">{tc.googleSub}</span></span>
          <ExternalLink className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </a>
        <button type="button" onClick={() => { downloadIcs(entry, d.id); onClose(); }} className={row}>
          <span className="flex flex-col"><span className="text-card-title font-medium">{tc.ics}</span><span className="text-body-sm text-muted-foreground">{tc.icsSub}</span></span>
          <CalendarPlus className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </div>
    </Sheet>
  );
}

/** Used by the page while the challenge is being read, and when it can't be opened. */
export function ChallengeMissing({ onBack }: { onBack: () => void }) {
  const { t } = useAppLang();
  return (
    <main className="flex flex-1 flex-col">
      <RaceBar left={<BackButton onBack={onBack} />} />
      <div className="space-y-4 px-page pt-6">
        <h1 className="text-page-title">{t.sfide.notFound}</h1>
        <p className="text-body text-muted-foreground">{t.sfide.notFoundSub}</p>
        <PrimaryButton onClick={onBack}>{t.sfide.toList}</PrimaryButton>
      </div>
    </main>
  );
}
