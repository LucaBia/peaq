import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  challengeDay, challengesService, challengeTime, dateBox, daysTo, kmText, LIVE, RULES_V5,
  type ChallengeHome, type ChallengeKind, type ChallengeStatus, type MyChallenge, type OpenChallenge, type RejectReason,
} from "@/lib/app/challenges";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { cardCls, focusCls, labelCls, MountainLines, Notice, PrimaryButton, pressCardCls, Sheet, staggerCls } from "./ui";

/**
 * Eventi › Sfide (docs/01 «Sfide tra atleti», Figma «Sfide · proposta» screen 1) and the small pieces the pages of a
 * challenge share: state pills, the date box, the blue cover, the rules.
 */

export const BLUE = "#0c3ef2";
const INK = "#0a1f7a", GREY = "#4a4f5c", SOFT = "#f4f5f7", PALE = "#eef2ff";
const GREEN = "#15803d", RED = "#b42318", RED_SOFT = "#fdecea", AMBER = "#fef3c7", AMBER_INK = "#92400e";

export type Tone = "blue" | "green" | "grey" | "amber" | "red";
const TONES: Record<Tone, CSSProperties> = {
  blue: { background: BLUE, color: "#fff" },
  green: { background: GREEN, color: "#fff" },
  grey: { background: SOFT, color: GREY },
  amber: { background: AMBER, color: AMBER_INK },
  red: { background: RED_SOFT, color: RED },
};
/** A state pill: upper-case label on a colour (all pairs above 4.5:1). */
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={cn(labelCls, "inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1")} style={TONES[tone]}>{children}</span>;
}
export function KindPill({ kind }: { kind: ChallengeKind }) {
  const { t } = useAppLang();
  return <Pill tone={kind === "rated" ? "blue" : "grey"}>{t.sfide.kind[kind]}</Pill>;
}
/** The colour of a state: amber while something is waited for, green once approved, red when refused, grey when over. */
export const stateTone = (s: ChallengeStatus): Tone =>
  s === "approved" ? "green" : s === "rejected" ? "red" : s === "pending" || s === "order" || s === "disputed" ? "amber" : "grey";
export function StatePill({ status }: { status: ChallengeStatus }) {
  const { t } = useAppLang();
  return <Pill tone={stateTone(status)}>{t.sfide.state[status]}</Pill>;
}

/** The day of a challenge in a pale blue box: «Sab · 13 · feb». */
export function DateBox({ iso }: { iso: string }) {
  const { lang } = useAppLang();
  const { wd, d, m } = dateBox(iso, lang);
  return (
    <span className="flex shrink-0 flex-col items-center justify-center" style={{ width: 72, height: 76, borderRadius: 20, background: PALE, color: BLUE }}>
      <span className="sr-only">{`${wd} ${d} ${m}`}</span>
      <span aria-hidden className={labelCls}>{wd}</span>
      <span aria-hidden className="font-display" style={{ fontSize: 30, lineHeight: 1 }}>{d}</span>
      <span aria-hidden className={labelCls}>{m}</span>
    </span>
  );
}

/** The blue number of a list of steps. */
export function Num({ n }: { n: ReactNode }) {
  return <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full text-body-sm font-bold text-white" style={{ width: 28, height: 28, background: BLUE }}>{n}</span>;
}

/**
 * The words of a notice of a challenge in Notifiche (docs/sql/55): who did what, PEAQ's reason, what changed, why it
 * was cancelled. `body` is the text the database keeps with the notice.
 */
export function useChallengeNotice() {
  const { t, lang } = useAppLang();
  const ti = t.sfide.inbox;
  return (kind: string, actor: string | null, c: { title: string; starts_at: string; body: string | null; reason: RejectReason | null }) => {
    const name = actor ?? ti.someone, title = c.title || ti.aChallenge;
    switch (kind) {
      case "challenge_invite": return fmt(ti.invite, { name, title });
      case "challenge_accepted": return fmt(ti.accepted, { name, title });
      case "challenge_left": return fmt(ti.left, { name, title });
      case "challenge_approved": return fmt(ti.approved, { title });
      case "challenge_rejected": return fmt(ti.rejected, { title, reason: c.body?.trim() || (c.reason ? t.sfide.reject[c.reason] : t.sfide.reject.other) });
      case "challenge_updated": {
        const fields = (c.body ?? "").split(",").map((f) => f.trim()).filter(Boolean)
          .map((f) => (ti.fields as Record<string, string>)[f === "open_city" ? "access" : f]).filter((f): f is string => !!f);
        return fmt(ti.updated, { name, title, fields: fields.join(", ") || ti.fields.title });
      }
      case "challenge_cancelled": {
        const why = c.body as keyof typeof ti.cancelled | null;
        return fmt(why && why in ti.cancelled ? ti.cancelled[why] : ti.cancelled.admin, { name, title, n: RULES_V5.max_rejections });
      }
      case "challenge_reminder": return fmt(ti.reminder, { title, time: challengeTime(c.starts_at, lang) });
      case "challenge_order": return fmt(ti.order, { title });
      case "challenge_disputed": return fmt(ti.disputed, { name, title });
      case "challenge_result": return fmt(ti.result, { title });
      default: return title;
    }
  };
}

/** «Oggi», «Domani», «Tra 5 giorni». */
export function useCountdown() {
  const { t } = useAppLang();
  return (iso: string) => {
    const n = daysTo(iso);
    return n < 0 ? t.sfide.when.past : n === 0 ? t.sfide.when.today : n === 1 ? t.sfide.when.tomorrow : fmt(t.sfide.when.inN, { n });
  };
}

/** The cover of a challenge: blue (grey once refused) with the mountain lines, the day in big and how many are in. */
export function Cover({ iso, kind, sub, grey, countdown }: { iso: string; kind: ChallengeKind; sub: string; grey?: boolean | undefined; countdown?: string | null | undefined }) {
  const { t, lang } = useAppLang();
  const { wd, d, m } = dateBox(iso, lang);
  return (
    <section className="relative overflow-hidden rounded-card p-4 text-white" style={{ background: grey ? "#6b7080" : BLUE, minHeight: 184 }}>
      <span aria-hidden className="absolute inset-0" style={{ opacity: 0.35 }}><MountainLines className="size-full" /></span>
      <div className="relative flex items-start justify-between gap-2">
        <span className="flex flex-wrap gap-1.5">
          <span className={cn(labelCls, "rounded-full bg-white px-2.5 py-1")} style={{ color: grey ? GREY : BLUE }}>{t.sfide.word}</span>
          <span className={cn(labelCls, "rounded-full px-2.5 py-1")} style={{ background: grey ? "rgba(0, 0, 0, 0.28)" : "rgba(255, 255, 255, 0.22)" }}>{t.sfide.kind[kind]}</span>
        </span>
        {countdown && <span className="flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-note font-medium" style={{ color: INK }}><Clock className="size-3.5" aria-hidden />{countdown}</span>}
      </div>
      <div className="relative mt-14">
        <p className="font-display" style={{ fontSize: 44, lineHeight: 1 }}>{`${wd} ${d} ${m}`}</p>
        <p className="mt-1 text-body font-light">{sub}</p>
      </div>
    </section>
  );
}

/** «Regolamento delle sfide» in full (16 December), opened from «Leggi»: numbered sections, as in the PEAQ rules. */
export function ChallengeRulesSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useAppLang();
  const r = t.sfide.rules;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={r.title}>
      <div className="space-y-4 px-sheet pb-4">
        <p className="text-body-sm text-muted-foreground">{r.sub}</p>
        <ol className="space-y-4">
          {r.sections.map((x, i) => (
            <li key={x.t} className="flex items-start gap-3">
              <Num n={i + 1} />
              <span className="min-w-0 pt-0.5"><span className="block text-body font-semibold">{x.t}</span><span className="mt-0.5 block text-body font-light">{x.d}</span></span>
            </li>
          ))}
        </ol>
        <PrimaryButton onClick={() => onOpenChange(false)}>{r.ok}</PrimaryButton>
      </div>
    </Sheet>
  );
}

/** One challenge in a list: the date box, the name, time and place, and the pills. */
function Row({ id, iso, title, line, pills }: { id: string; iso: string; title: string; line: string; pills: ReactNode }) {
  return (
    <Link to="/app/challenges/$challengeId" params={{ challengeId: id }} className={cn("flex w-full items-center gap-3.5 rounded-sheet border p-3 text-left", pressCardCls, focusCls)}>
      <DateBox iso={iso} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lead font-normal leading-tight">{title}</span>
        <span className="mt-1 block truncate text-body-sm font-light text-muted-foreground">{line}</span>
        <span className="mt-2 flex flex-wrap items-center gap-2">{pills}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/** The pill that says where one of «my» challenges is, from my side. */
function MinePill({ c }: { c: MyChallenge }) {
  const { t, lang } = useAppLang();
  const live = (LIVE as string[]).includes(c.status);
  if (live && c.my_status === "invited") return <Pill tone="amber">{t.sfide.mine.invited}</Pill>;
  if (c.to_confirm) return <Pill tone="amber">{t.sfide.mine.toConfirm}</Pill>;
  if (c.status === "approved" && !c.mine) return <Pill tone="green">{t.sfide.mine.in}</Pill>;
  if (c.status === "done" && c.outcome === "finished" && c.place) return <Pill tone="grey">{fmt(t.sfide.result.place, { n: ordinal(c.place, lang) })}</Pill>;
  return <StatePill status={c.status} />;
}

/**
 * Eventi › Sfide: «Crea una sfida», my challenges (invites and the ones to confirm first, as the database orders them),
 * how they work with the rules, and the challenges of my city open to a rating close to mine.
 */
export function ChallengesHome({ userId, status }: { userId: string; status: ChallengeHome }) {
  const { t, lang } = useAppLang();
  const ts = t.sfide;
  const [rules, setRules] = useState(false);
  const mine = useQuery({ queryKey: ["challenges", "mine", userId], queryFn: challengesService.mine });
  const open = useQuery({ queryKey: ["challenges", "open", userId], queryFn: challengesService.open });
  const live = (mine.data ?? []).filter((c) => !["done", "cancelled", "expired", "no_result"].includes(c.status));
  const past = (mine.data ?? []).filter((c) => ["done", "cancelled", "expired", "no_result"].includes(c.status)).slice(0, 10);
  const full = status.openCreated >= status.rules.max_open_per_creator;
  const line = (c: { starts_at: string; meeting_place: string }, more?: string | null) => [challengeTime(c.starts_at, lang), c.meeting_place, more].filter(Boolean).join(" · ");
  const openLine = (o: OpenChallenge) => line(o, `${fmt(ts.km, { km: kmText(o.distance_m) })}${o.creator_username ? ` · ${fmt(ts.by, { name: o.creator_username })}` : ""}`);

  return (
    <div className={cn(staggerCls, "mt-4 space-y-5 pb-8")}>
      {status.canCreate && !full ? (
        <Link to="/app/challenges/new" className={cn("relative flex w-full items-center gap-4 overflow-hidden rounded-sheet p-5 text-left text-white", pressCardCls, focusCls)} style={{ background: BLUE, minHeight: 96 }}>
          <span aria-hidden className="absolute inset-0" style={{ opacity: 0.22 }}><MountainLines className="size-full" /></span>
          <span aria-hidden className="relative flex shrink-0 items-center justify-center rounded-full" style={{ width: 52, height: 52, background: "rgba(255, 255, 255, 0.16)" }}><Swords className="size-6" /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block text-section-title font-medium leading-tight">{ts.home.create}</span>
            <span className="mt-0.5 block text-body-sm font-light">{ts.home.createSub}</span>
          </span>
          <ChevronRight aria-hidden className="relative size-6 shrink-0" />
        </Link>
      ) : (
        // Off, it says why (no bib, or already the maximum of challenges coming up).
        <div className={cn(cardCls, "flex items-center gap-4 p-5")}>
          <span aria-hidden className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Swords className="size-6" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-section-title font-medium leading-tight">{ts.home.create}</span>
            <span className="mt-0.5 block text-body-sm text-muted-foreground">{status.canCreate ? fmt(ts.home.tooMany, { n: status.openCreated }) : ts.home.noBib}</span>
          </span>
        </div>
      )}

      {mine.isError ? <Notice tone="error">{ts.loadError}</Notice> : live.length > 0 && (
        <section className="space-y-3">
          <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{ts.home.yours}</h2>
          {live.map((c) => (
            <Row key={c.id} id={c.id} iso={c.starts_at} title={c.title} line={line(c, c.mine ? null : c.creator_username ? fmt(ts.by, { name: c.creator_username }) : null)}
              pills={<><KindPill kind={c.kind} /><MinePill c={c} /><span className="text-note text-muted-foreground">{fmt(ts.taken, { a: c.accepted, b: c.places })}</span></>} />
          ))}
        </section>
      )}

      <section className={cn(cardCls, "space-y-4 p-5")}>
        <h2 className="text-section-title font-medium">{ts.home.how}</h2>
        <ol className="space-y-3">
          {[ts.home.how1, ts.home.how2, ts.home.how3].map((x, i) => <li key={x} className="flex items-start gap-3"><Num n={i + 1} /><span className="pt-0.5 text-body font-light">{x}</span></li>)}
        </ol>
        <button type="button" onClick={() => setRules(true)} className={cn("flex min-h-tap items-center gap-1 text-body font-medium", focusCls)} style={{ color: BLUE }}>{ts.home.rules}<ChevronRight className="size-4" aria-hidden /></button>
      </section>

      <section className="space-y-3">
        <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{ts.home.near}</h2>
        {open.isError ? <Notice tone="error">{ts.loadError}</Notice> : (open.data ?? []).length === 0 ? (
          !open.isLoading && <p className="px-2 text-body-sm text-muted-foreground">{ts.home.nearEmpty}</p>
        ) : (open.data ?? []).map((o) => (
          <Row key={o.id} id={o.id} iso={o.starts_at} title={o.title} line={openLine(o)}
            pills={<><KindPill kind={o.kind} /><span className="text-note text-muted-foreground">{fmt(ts.taken, { a: o.accepted, b: o.places })}</span></>} />
        ))}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className={cn(labelCls, "px-2 text-muted-foreground")}>{ts.home.done}</h2>
          {past.map((c) => (
            <Row key={c.id} id={c.id} iso={c.starts_at} title={c.title} line={`${challengeDay(c.starts_at, lang)} · ${c.meeting_place}`}
              pills={<><KindPill kind={c.kind} /><MinePill c={c} /></>} />
          ))}
        </section>
      )}

      {!mine.isLoading && !mine.isError && (mine.data ?? []).length === 0 && <p className="px-2 text-body-sm text-muted-foreground">{ts.home.none}</p>}
      <ChallengeRulesSheet open={rules} onOpenChange={setRules} />
    </div>
  );
}
