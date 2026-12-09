import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { deleteRefusal, type DeleteBlockRace, type DeleteBlocks } from "@/lib/app/account";
import type { DocumentRow, NotifChoices } from "@/lib/app/athlete";
import { CERT_SPORTS, docState, latestDoc } from "@/lib/app/documents";
import { dateParts } from "@/lib/app/events";
import { useUnits, type Units } from "@/lib/app/units";
import { cn } from "@/lib/utils";
import { BackHeader, Notice, PrimaryButton, Sheet } from "./ui";

type Doc = Pick<DocumentRow, "doc_type" | "status" | "expires_on" | "created_at"> & { sport?: string | null };

/** A card of rows with its title above (Figma B4: 16 px, black). */
function Group({ title, children }: { title?: string; children: ReactNode }) {
  return <section>{title && <h2 className="px-4 pb-2 text-base text-foreground">{title}</h2>}<div className="divide-y overflow-hidden rounded-3xl border">{children}</div></section>;
}

/** The address of «Scrivici una email» and «Segnala un problema» (Figma B4.12): in the v1 help is by email only. */
export const SUPPORT_EMAIL = "peaqrace@gmail.com";

/** Focus ring drawn inside a row: the card around it cuts off whatever is drawn outside (overflow-hidden). */
const insetFocus = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** One line of a settings list: a link when it has `to`, an outside link (email) when it has `href`, a button when it has `onClick`, plain information otherwise. */
function Row({ label, value, to, search, href, onClick }: { label: string; value?: ReactNode; to?: string; search?: Record<string, string>; href?: string; onClick?: () => void }) {
  const cls = "flex min-h-[3.75rem] w-full items-center gap-3 px-5 py-2 text-left";
  const tap = cn("hover:bg-muted/50", insetFocus);
  // Figma B4 and B4.12: the name 18 px Regular, the value 14 px grey.
  const inner = <><span className="flex-1 text-lg font-medium">{label}</span>{value != null && <span className="max-w-[55%] truncate text-sm text-muted-foreground">{value}</span>}{(to || href || onClick) && <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}</>;
  if (href) return <a href={href} onClick={onClick} className={cn(cls, tap)}>{inner}</a>;
  return to ? <Link to={to} search={search as never} className={cn(cls, tap)}>{inner}</Link> : onClick ? <button type="button" onClick={onClick} className={cn(cls, tap)}>{inner}</button> : <div className={cls}>{inner}</div>;
}

/**
 * Why the account can't be deleted yet (docs/sql/35): my races still to run, with a link to each, where the
 * registration is cancelled with the usual rules; or, when the database refused for a race the app can't list (one
 * withdrawn from the panel), how to get help. `races` null while they are being read.
 */
function DeleteBlocked({ races, onOpen }: { races: DeleteBlockRace[] | null; onOpen: () => void }) {
  const { t, lang } = useAppLang();
  const tb = t.set.deleteBlock;
  // The tags of «Le mie gare» and of the Events tab, so a race reads the same everywhere.
  const tag = (r: DeleteBlockRace) => r.status === "pending_payment" ? t.races.mine.toPay : r.status === "waiting" ? t.races.mine.waiting
    : r.status === "offered" ? t.ev.tagOffered : r.signup === "register" ? t.reg.registeredTag : t.ev.tagConfirmed;
  return (
    <>
      <Notice><strong className="block pb-0.5 font-medium text-foreground">{tb.title}</strong>{races?.length === 0 ? fmt(tb.hidden, { email: SUPPORT_EMAIL }) : tb.body}</Notice>
      {races && races.length > 0 && (
        <ul aria-label={tb.list} className="divide-y overflow-hidden rounded-3xl border">
          {races.map((r) => (
            <li key={r.id}>
              <Link to="/app/events/$eventId" params={{ eventId: r.id }} onClick={onOpen} className={cn("flex min-h-[3.75rem] items-center gap-3 px-5 py-2 hover:bg-muted/50", insetFocus)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium">{r.title}</span>
                  <span className="block text-sm text-muted-foreground">{r.startsAt ? dateParts(r.startsAt, lang).short : t.ev.dateTbd} · {tag(r)}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Settings (Figma B4): only the rows that work today; the others arrive with their pages. */
export function SettingsScreen({ bib, discipline, documents, email, isAdmin, onLogout, onDelete, onCheckDelete, membershipRequested = false }: {
  bib: number | null; /** Not shown here any more (the Username row is in Personal data); the page still passes it. */ username?: string; discipline: "run" | "bike" | "both" | null; documents: Doc[]; email: string | null; isAdmin: boolean; onLogout: () => void;
  /** A request for the PEAQ card is open (docs/sql/28): the card row says so while there is no card yet. */
  membershipRequested?: boolean | undefined;
  /**
   * Deletes the account for good; rejects when a step fails, with "admin_cannot_delete" for an admin and
   * "future_registrations" or "refund_pending" when something is still open (docs/sql/35). Never offered to an admin.
   */
  onDelete?: (() => Promise<void>) | undefined;
  /** What stops the deletion (docs/sql/35): read when the sheet opens and again right before deleting. */
  onCheckDelete?: (() => Promise<DeleteBlocks>) | undefined;
}) {
  const { t, lang } = useAppLang();
  const [confirm, setConfirm] = useState(false);
  const [del, setDel] = useState<null | "ask" | "busy" | "admin" | "error">(null);
  // Races still to run and refunds still to make stop the deletion (docs/sql/35, decided on 9 Dec 2026). `blocks` is
  // what the app reads (null until read); `refused` is what the database answered, which also counts what the app
  // can't list. Without onCheckDelete the sheet asks as it always did.
  const [blocks, setBlocks] = useState<DeleteBlocks | null>(null);
  const [refused, setRefused] = useState<"future_registrations" | "refund_pending" | null>(null);
  const readBlocks = async () => { if (!onCheckDelete) return null; const b = await onCheckDelete(); setBlocks(b); return b; };
  function askDelete() {
    setBlocks(null); setRefused(null); setDel("ask");
    // A failed read blocks nothing here: it is done again before deleting, and that one must succeed.
    readBlocks().catch(() => {});
  }
  async function remove() {
    setDel("busy");
    try {
      // Read again right before deleting (a race may have been joined in the meantime): the files can't come back.
      const b = await readBlocks();
      if (b && (b.races.length > 0 || b.refund)) { setDel("ask"); return; }
      await onDelete?.();
    } catch (e) {
      const refusal = deleteRefusal(e);
      if (refusal) { setBlocks(null); setRefused(refusal); setDel("ask"); readBlocks().catch(() => {}); return; }
      setDel(String((e as { message?: string })?.message).includes("admin_cannot_delete") ? "admin" : "error");
    }
  }
  const futureBlock = (blocks?.races.length ?? 0) > 0 || refused === "future_registrations";
  const refundBlock = !futureBlock && (!!blocks?.refund || refused === "refund_pending");
  const tb = t.set.deleteBlock;
  const { units } = useUnits(lang);
  // Of the two certificates (athletics, cycling) the row says the best news: a valid one, else one being checked, …
  const doc = (type: "medical_certificate" | "membership_card", none: string) => {
    const all = (type === "medical_certificate" ? CERT_SPORTS.map((s) => latestDoc(documents as DocumentRow[], type, s)) : [latestDoc(documents as DocumentRow[], type)]).filter((d) => !!d);
    // Without an expiry date (old site) a document doesn't count: «Da caricare di nuovo» (P80).
    const order = ["approved", "pending", "expired", "no_expiry", "rejected"] as const;
    const d = all.map((x) => ({ x, s: docState(x) })).sort((a, b) => order.indexOf(a.s as "approved") - order.indexOf(b.s as "approved"))[0];
    if (!d) return type === "membership_card" && membershipRequested ? t.profilo.doc.reqReceived : none;
    // «Valido fino al 14 mar 2027» as in Figma B4; the card says it in the feminine («Valida»).
    if (d.s === "approved" && d.x.expires_on) return fmt(type === "medical_certificate" ? t.profilo.doc.validUntil : t.profilo.doc.cardValid, { d: new Date(`${d.x.expires_on}T12:00:00Z`).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) });
    return t.ob.doc.status[d.s as "pending"];
  };
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.set.title} to="/app" />
      <div className="space-y-6 px-4 pb-8 pt-2">
        <Group title={t.set.profile}>
          <Row label={t.set.bib} value={bib ? `#${bib}` : "—"} />
          <Row label={t.acc.personal} value={t.acc.personalValue} to="/app/personal" />
          <Row label={t.set.sports} value={discipline ? t.disc[discipline] : "—"} to="/app/sports" />
          <Row label={t.set.medical} value={doc("medical_certificate", t.set.notAdded)} to="/app/documents" search={{ doc: "medical" }} />
          <Row label={t.set.membership} value={doc("membership_card", t.set.notAddedF)} to="/app/documents" search={{ doc: "card" }} />
        </Group>
        <Group title={t.set.app}>
          <Row label={t.set.notifications} to="/app/notifications" />
          <Row label={t.profilo.units.title} value={`${units.distance} · ${units.weight}`} to="/app/units" />
          <Row label={t.set.language} value={lang === "it" ? "Italiano" : "English"} to="/app/language" />
        </Group>
        <Group title={t.set.account}>
          {email && <Row label={t.set.email} value={email} to="/app/email" />}
          {email && <Row label={t.set.password} to="/app/password" />}
          <Row label={t.acc.privacy} to="/app/privacy" />
          <Row label={t.acc.invite} to="/app/invite" />
          <Row label={t.set.help} to="/app/help" />
          {isAdmin && <Row label={t.set.admin} to="/admin" />}
        </Group>
        <button type="button" onClick={() => setConfirm(true)} className="flex min-h-[3.75rem] w-full items-center justify-center rounded-3xl border text-lg font-medium text-destructive hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t.set.logout}</button>
        {/* An admin can't delete the account (the database refuses): the reason takes the place of the button. */}
        {isAdmin ? <p className="px-4 text-center text-sm text-muted-foreground">{t.set.deleteAdmin}</p>
          : onDelete && <button type="button" onClick={askDelete} className="mx-auto flex min-h-11 items-center px-3 text-sm underline-offset-4 hover:underline">{t.set.delete}</button>}
      </div>
      <Sheet open={del !== null} onOpenChange={(o) => { if (!o && del !== "busy") setDel(null); }} title={t.set.deleteTitle}>
        <div className="space-y-3 px-6 pb-2">
          <p className="pb-2 text-muted-foreground">{t.set.deleteBody}</p>
          {futureBlock && <DeleteBlocked races={blocks?.races ?? null} onOpen={() => setDel(null)} />}
          {refundBlock && <Notice><strong className="block pb-0.5 font-medium text-foreground">{tb.refundTitle}</strong>{fmt(tb.refundBody, { email: SUPPORT_EMAIL })}</Notice>}
          {del === "admin" && <Notice tone="error">{t.set.deleteAdmin}</Notice>}
          {del === "error" && <Notice tone="error">{t.common.networkError}</Notice>}
          {/* Turned off, the button says what is missing (rule 6). */}
          <PrimaryButton onClick={remove} loading={del === "busy"} disabled={del === "admin" || futureBlock || refundBlock} className="bg-destructive text-white disabled:bg-[#eef0f4] disabled:text-[#4a4f5c]">
            {futureBlock ? tb.button : refundBlock ? tb.refundButton : t.set.delete}
          </PrimaryButton>
          <PrimaryButton variant="outline" disabled={del === "busy"} onClick={() => setDel(null)}>{t.set.deleteKeep}</PrimaryButton>
        </div>
      </Sheet>
      <Sheet open={confirm} onOpenChange={setConfirm} title={t.set.logoutTitle}>
        <div className="space-y-3 px-6 pb-2">
          <p className="pb-2 text-muted-foreground">{t.set.logoutSub}</p>
          {/* Figma «B4 – Conferma Log out»: the confirmation is black, not blue. */}
          <PrimaryButton onClick={onLogout} className="bg-foreground text-background">{t.set.logout}</PrimaryButton>
          <PrimaryButton variant="outline" onClick={() => setConfirm(false)}>{t.set.cancel}</PrimaryButton>
        </div>
      </Sheet>
    </main>
  );
}

export type NotifPrefs = NotifChoices;

/**
 * Notifications (Figma B4.6, in its order): the three choices of the sign-up, «new followers» (inbox only), the four of
 * docs/sql/23 and the two of docs/sql/28 (chat, club), one switch each; every tap is saved at once.
 */
export function NotificationsScreen({ prefs, error, saving, onChange }: { prefs: NotifPrefs; error: boolean; saving?: boolean; onChange: (p: NotifPrefs) => void }) {
  const { t } = useAppLang();
  // One switch for the new races (decided on 9 December): «Nuove gare» is on when both `new_races` and the older
  // `new_events` of the sign-up are («Non ora» at sign-up turned off only the second), and moves the two together.
  const rows = [["new_races", t.set.notif.newRaces], ["lobby_opening", t.set.notif.lobby], ["chat_messages", t.profilo.notif.chat], ["results", t.set.notif.results],
    ["new_followers", t.set.notif.newFollowers], ["news_offers", t.set.notif.news], ["club_posts", t.profilo.notif.club],
    ["rank_passes", t.set.notif.rankPasses], ["friends_signup", t.set.notif.friends], ["weekly_summary", t.set.notif.weekly]] as const;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.set.notifications} to="/app/settings" />
      <div className="space-y-3 px-4 pb-8 pt-2">
        <div className="divide-y overflow-hidden rounded-3xl border">
          {/* Figma B4.6: one row every 64 px, the name 16 px Regular; the whole row is the switch's label, so it is all tappable. */}
          {rows.map(([k, l]) => (
            <label key={k} htmlFor={k} className="flex min-h-16 cursor-pointer items-center justify-between gap-4 px-5 text-base font-medium">
              {l}<Switch id={k} checked={k === "new_races" ? prefs.new_races && prefs.new_events : prefs[k]} disabled={saving} onCheckedChange={(v) => onChange(k === "new_races" ? { ...prefs, new_races: v, new_events: v } : { ...prefs, [k]: v })} />
            </label>
          ))}
        </div>
        {/* The switches are for the phone notifications only; inside the app the alerts always show (P27, 9 December). */}
        <p className="px-4 text-sm text-muted-foreground">{t.set.notif.inApp}</p>
        {error && <Notice tone="error">{t.common.networkError}</Notice>}
      </div>
    </main>
  );
}

/**
 * Units (Figma B4.7): km or miles, kg or pounds. Saved in this browser like the language; only how distances and
 * weights are shown changes (src/lib/app/units.ts).
 */
export function UnitsScreen() {
  const { t, lang } = useAppLang();
  const tu = t.profilo.units;
  const { units, setUnits } = useUnits(lang);
  const group = <K extends keyof Units>(key: K, title: string, options: readonly (readonly [Units[K], string])[]) => (
    <section>
      <h2 className="px-4 pb-2 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">{title}</h2>
      <div role="radiogroup" aria-label={title} className="divide-y overflow-hidden rounded-3xl border">
        {options.map(([v, name]) => (
          <button key={v} type="button" role="radio" aria-checked={units[key] === v} onClick={() => setUnits({ ...units, [key]: v })} className={cn("flex min-h-[3.75rem] w-full items-center justify-between gap-3 px-5 text-left text-[1.0625rem] font-medium hover:bg-muted/50", insetFocus)}>
            {name}{units[key] === v && <Check className="size-5 text-primary" aria-hidden />}
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tu.title} to="/app/settings" />
      <div className="space-y-5 px-4 pb-8 pt-2">
        {group("distance", tu.distance, [["km", tu.km], ["mi", tu.mi]] as const)}
        {group("weight", tu.weight, [["kg", tu.kg], ["lb", tu.lb]] as const)}
        <p className="px-4 text-sm text-muted-foreground">{tu.hint}</p>
      </div>
    </main>
  );
}

/** Language (Figma B4.8): tapping a language switches the whole app. */
export function LanguageScreen() {
  const { t, lang, setLang } = useAppLang();
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.set.language} to="/app/settings" />
      <div className="px-4 pb-8 pt-2">
        <div role="radiogroup" aria-label={t.set.language} className="divide-y overflow-hidden rounded-3xl border">
          {/* Each name in its own language (`lang`), so a screen reader says «English» in English also in the Italian app. */}
          {([["it", "Italiano"], ["en", "English"]] as const).map(([l, name]) => (
            <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={cn("flex min-h-[3.75rem] w-full items-center justify-between gap-3 px-5 text-left text-[1.0625rem] font-medium hover:bg-muted/50", insetFocus)}>
              <span lang={l}>{name}</span>{lang === l && <Check className="size-5 text-primary" aria-hidden />}
            </button>
          ))}
        </div>
        <p className="px-4 pt-3 text-[0.8125rem] text-muted-foreground">{t.set.langHint}</p>
      </div>
    </main>
  );
}

/**
 * Help (Figma B4.12): the tutorial and the FAQ, how to write to PEAQ, the invite, then the explanation pages.
 * «Vota PEAQ» is not here: it needs the app in a store.
 */
export function HelpScreen() {
  const { t } = useAppLang();
  // The phone opens its mail app; where there is none nothing happens, so the address is also said out loud (Figma «Toast – Email»).
  const mail = () => { toast(fmt(t.help.mailToast, { email: SUPPORT_EMAIL })); };
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.help.title} to="/app/settings" />
      <div className="space-y-6 px-4 pb-8 pt-2">
        <Group>
          <Row label={t.help.how} to="/how" />
          <Row label={t.help.faq} to="/app/faq" />
          <Row label={t.help.email} value={SUPPORT_EMAIL} href={`mailto:${SUPPORT_EMAIL}`} onClick={mail} />
          <Row label={t.help.replyTime} value={t.help.replyTimeValue} />
          <Row label={t.help.report} href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t.help.reportSubject)}`} onClick={mail} />
          <Row label={t.acc.invite} value={t.help.inviteValue} to="/app/invite" />
        </Group>
        <Group title={t.help.guides}>
          <Row label={t.help.rating} to="/app/rating" />
          <Row label={t.help.leagues} to="/app/leagues" />
          <Row label={t.help.stage} to="/app/stage" />
          <Row label={t.help.rules} to="/app/rules" />
        </Group>
      </div>
    </main>
  );
}

/** FAQ (Figma B4.13): one card per question, the first one open; at the bottom, the email for what is not answered. */
export function FaqScreen() {
  const { t } = useAppLang();
  const mail = () => { toast(fmt(t.help.mailToast, { email: SUPPORT_EMAIL })); };
  const link = "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.faq.title} to="/app/help" />
      <div className="space-y-2.5 px-4 pb-8 pt-2">
        {t.faq.items.map((x, i) => (
          <details key={x.q} open={i === 0} className="group rounded-[1.25rem] border px-5 open:border-foreground">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-medium [&::-webkit-details-marker]:hidden">
              {x.q}<Plus className="size-5 shrink-0 group-open:hidden" aria-hidden /><Minus className="hidden size-5 shrink-0 group-open:block" aria-hidden />
            </summary>
            <p className="pb-4 text-sm text-muted-foreground">{x.a}</p>
            {i === 0 && <Link to="/app/rating" className={cn(link, "-mt-2 mb-2")}>{t.faq.more}<ChevronRight className="size-4" aria-hidden /></Link>}
          </details>
        ))}
        <a href={`mailto:${SUPPORT_EMAIL}`} onClick={mail} className={cn(link, "px-1")}>{t.faq.noAnswer}<ChevronRight className="size-4" aria-hidden /></a>
      </div>
    </main>
  );
}

