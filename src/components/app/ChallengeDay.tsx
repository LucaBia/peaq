import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { Camera } from "@/components/admin/RaceDay";
import {
  challengeError, challengeLongDay, challengesService, challengeTime, move, orderProblem, orderRows, parseChallengeCode, RULES_V5, startingOrder,
  type ChallengeDetail, type ChallengeError, type ChallengeRules, type Outcome,
} from "@/lib/app/challenges";
import { fmt, ordinal, useAppLang } from "@/lib/app/i18n";
import { leagueColorVar, leagueInk } from "@/lib/app/rating";
import { BackButton, BottomBar, ButtonLink, cardCls, Field, focusCls, Notice, PrimaryButton, RaceBar, RaceHead, Sheet, TextInput } from "./ui";

/**
 * The day of a challenge, for whoever created it (docs/01 «Sfide tra atleti», Figma «Sfide · proposta» screens 9–12):
 * the check-in with the QR of each bib (from an hour before to half an hour after the start), then the finishing order
 * with the arrows. The others confirm it from the page of the challenge.
 */

const toPage = (id: string) => ({ to: "/app/challenges/$challengeId" as const, params: { challengeId: id } });

/** Check-in: who accepted, who is here, the camera, the code typed by hand when the phone can't read QR codes. */
export function ChallengeCheckIn({ detail: d, onChanged }: { detail: ChallengeDetail; onChanged: () => Promise<unknown> | void }) {
  const { t, lang } = useAppLang();
  const tc = t.sfide.checkin;
  const nav = useNavigate();
  const qc = useQueryClient();
  const [scan, setScan] = useState(false);
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ChallengeError | null>(null);
  const now = Date.now(), start = Date.parse(d.starts_at);
  const open = d.status === "approved" && now >= Date.parse(d.check_in_opens) && now <= Date.parse(d.check_in_closes);
  const people = d.participants.filter((p) => p.status === "accepted").sort((a, b) => Number(b.creator) - Number(a.creator) || (a.username ?? "").localeCompare(b.username ?? ""));
  const minutes = Math.ceil((start - now) / 60_000);

  const refresh = async () => { await onChanged(); void qc.invalidateQueries({ queryKey: ["challenges"] }); };
  /** One check-in (the camera, the code typed, my own): the database says who it was. */
  const checkIn = async (raw: string, from: "camera" | "typed" | "me") => {
    const code = parseChallengeCode(raw);
    setError(null);
    if (!code) { setError("invalidCode"); if (from === "camera") setFound(null); return; }
    setBusy(from);
    try {
      const r = await challengesService.checkIn(d.id, code);
      const name = r.username ?? t.sfide.inbox.someone;
      const said = fmt(r.already ? tc.already : tc.ok, { name });
      if (from === "camera") setFound(said); else toast.success(said);
      if (from === "typed") setTyped("");
      await refresh();
    } catch (e) {
      setError(challengeError(e));
      if (from === "camera") { setScan(false); setFound(null); }
    } finally { setBusy(null); }
  };
  const undo = async (userId: string) => {
    setBusy(userId); setError(null);
    try { await challengesService.undoCheckIn(d.id, userId); toast.success(tc.undone); await refresh(); }
    catch (e) { setError(challengeError(e)); } finally { setBusy(null); }
  };

  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <RaceBar left={<BackButton onBack={() => void nav(toPage(d.id))} />} />
        <div className="space-y-5 px-page pb-6">
          <RaceHead kicker={d.title} title={tc.title} />
          <section className={cn(cardCls, "flex items-center justify-between gap-3 p-5")}>
            <span>
              <span className="block font-display text-[2.5rem] leading-none tabular-nums">{fmt(tc.counter, { n: d.checked_in, m: d.accepted })}</span>
              <span className="mt-1 block text-body-sm text-muted-foreground">{now < start && minutes <= 60 ? fmt(tc.startsIn, { n: Math.max(1, minutes) }) : fmt(tc.startsAt, { time: challengeTime(d.starts_at, lang) })}</span>
            </span>
            <QrCode aria-hidden className="size-10 text-primary" />
          </section>
          {now < Date.parse(d.check_in_opens) && <Notice>{fmt(tc.tooEarly, { time: challengeTime(d.check_in_opens, lang) })}</Notice>}
          {now > Date.parse(d.check_in_closes) && <Notice>{tc.closed}</Notice>}
          {error && <Notice tone="error">{t.sfide.err[error]}</Notice>}

          {open && (
            <div className="space-y-2">
              <PrimaryButton onClick={() => { setFound(null); setRound((r) => r + 1); setScan(true); }}><QrCode className="size-5" aria-hidden />{tc.scan}</PrimaryButton>
              {d.me.code && !d.me.checked_in && <PrimaryButton variant="outline" loading={busy === "me"} disabled={!!busy} onClick={() => void checkIn(d.me.code!, "me")}>{tc.me}</PrimaryButton>}
            </div>
          )}

          <section className="space-y-2">
            <p className="px-2 text-body-sm text-muted-foreground">{tc.note}</p>
            <ul className={cn(cardCls, "divide-y")}>
              {people.map((p) => (
                <li key={p.user_id} className="flex min-h-row items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-card-title font-medium">{p.username ?? "—"}</span>
                    <span className="flex items-center gap-2 text-body-sm text-muted-foreground">
                      {p.bib_number != null && `#${p.bib_number}`}
                      {p.league && <span className="rounded-full px-2 py-0.5 text-note font-semibold" style={{ background: leagueColorVar(p.league), color: leagueInk(p.league) }}>{t.leagues[p.league]}</span>}
                    </span>
                  </span>
                  {p.checked_in ? (
                    <span className="flex items-center gap-2">
                      <span className="text-body-sm font-medium text-success-ink">{tc.present}</span>
                      {open && <button type="button" disabled={!!busy} onClick={() => void undo(p.user_id)} aria-label={`${tc.undo} ${p.username ?? ""}`.trim()}
                        className={cn("min-h-tap rounded-full px-3 text-body-sm font-medium text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50", focusCls)}>{tc.undo}</button>}
                    </span>
                  ) : <span className="text-body-sm text-muted-foreground">{tc.todo}</span>}
                </li>
              ))}
            </ul>
          </section>

          {open && (
            <section className="space-y-2">
              <Field id="ch-code" label={tc.typed}>
                <TextInput id="ch-code" value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={tc.typedPh} onChange={(e) => setTyped(e.target.value)} />
              </Field>
              <p className="px-2 text-body-sm text-muted-foreground">{tc.typedHint}</p>
              <PrimaryButton variant="outline" disabled={!typed.trim() || !!busy} loading={busy === "typed"} onClick={() => void checkIn(typed, "typed")}>{tc.enter}</PrimaryButton>
            </section>
          )}
        </div>
      </main>
      {now >= start && (d.status === "approved" || d.status === "order") && now <= Date.parse(d.order_until) && (
        <BottomBar><ButtonLink to="/app/challenges/$challengeId/order" params={{ challengeId: d.id }}>{tc.toOrder}</ButtonLink></BottomBar>
      )}
      <Sheet open={scan} onOpenChange={setScan} title={tc.scanTitle}>
        <div className="space-y-3 px-sheet pb-4">
          {found ? (
            <>
              <Notice tone="success">{found}</Notice>
              <PrimaryButton onClick={() => { setFound(null); setRound((r) => r + 1); }}>{tc.next}</PrimaryButton>
            </>
          ) : (
            <Camera key={round} active={scan && !found} onCode={(text) => void checkIn(text, "camera")}
              texts={{ hint: tc.scanHint, starting: tc.starting, unsupported: tc.unsupported, denied: tc.denied }} />
          )}
        </div>
      </Sheet>
    </>
  );
}

type Row = ReturnType<typeof startingOrder>[number];

/** The finishing order: who was checked in, moved with the arrows; each one finished, retired or not started. */
export function ChallengeOrder({ detail: d, rules = RULES_V5, onSent }: { detail: ChallengeDetail; rules?: ChallengeRules | undefined; onSent: () => Promise<unknown> | void }) {
  const { t, lang } = useAppLang();
  const to = t.sfide.order;
  const nav = useNavigate();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => startingOrder(d.participants));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChallengeError | null>(null);
  const now = Date.now();
  const early = now < Date.parse(d.starts_at), late = now > Date.parse(d.order_until);
  const problem = orderProblem(rows);
  const places = orderRows(rows);
  const set = (i: number, outcome: Outcome) => setRows((r) => r.map((x, j) => (j === i ? { ...x, outcome } : x)));
  const send = async () => {
    setBusy(true); setError(null);
    try {
      await challengesService.writeOrder(d.id, places);
      await onSent();
      void qc.invalidateQueries({ queryKey: ["challenges"] });
      toast.success(fmt(to.sent, { n: rules.confirm_hours }));
      void nav(toPage(d.id));
    } catch (e) { setError(challengeError(e)); } finally { setBusy(false); }
  };
  const arrow = cn("flex size-tap items-center justify-center rounded-full border bg-background disabled:opacity-30", focusCls);

  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <RaceBar left={<BackButton onBack={() => void nav(toPage(d.id))} />} />
        <div className="space-y-5 px-page pb-6">
          <RaceHead kicker={d.title} title={to.title} />
          <p className="px-2 text-body text-muted-foreground">{to.sub}</p>
          {error && <Notice tone="error">{t.sfide.err[error]}</Notice>}
          {rows.length === 0 ? <Notice>{to.none}</Notice> : (
            <ol className={cn(cardCls, "divide-y")}>
              {rows.map((r, i) => {
                const name = r.username ?? "—";
                const place = places[i]?.place;
                return (
                  <li key={r.user_id} className="flex items-center gap-2 px-3 py-2">
                    <span className="w-10 shrink-0 text-center font-semibold tabular-nums">{place ? ordinal(place, lang) : "—"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-card-title font-medium">{name}</span>
                      <label className="mt-1 block">
                        <span className="sr-only">{fmt(to.outcome, { name })}</span>
                        <select value={r.outcome} onChange={(e) => set(i, e.target.value as Outcome)}
                          className={cn("min-h-tap rounded-full border bg-background px-3 text-body-sm", focusCls)}>
                          {(["finished", "dnf", "dns"] as const).map((o) => <option key={o} value={o}>{to[o]}</option>)}
                        </select>
                      </label>
                    </span>
                    <button type="button" className={arrow} disabled={i === 0} onClick={() => setRows((x) => move(x, i, -1))} aria-label={fmt(to.up, { name })}><ChevronUp className="size-5" aria-hidden /></button>
                    <button type="button" className={arrow} disabled={i === rows.length - 1} onClick={() => setRows((x) => move(x, i, 1))} aria-label={fmt(to.down, { name })}><ChevronDown className="size-5" aria-hidden /></button>
                  </li>
                );
              })}
            </ol>
          )}
          {!late && <p className="px-2 text-body-sm text-muted-foreground">{fmt(t.sfide.page.orderUntil, { when: `${challengeLongDay(d.order_until, lang)} ${challengeTime(d.order_until, lang)}` })}</p>}
        </div>
      </main>
      <BottomBar>
        <PrimaryButton disabled={rows.length === 0 || !!problem || early || late} loading={busy} onClick={() => void send()}>
          {rows.length === 0 ? to.none : early ? to.tooEarly : late ? to.tooLate : problem ? to.need[problem] : to.send}
        </PrimaryButton>
      </BottomBar>
    </>
  );
}
