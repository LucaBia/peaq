import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import { athleteService } from "@/lib/app/athlete";
import { countryName } from "@/lib/app/countries";
import { clubCoverUrl, LOGO_TYPES, LogoError, resizeCover, resizeLogo, useClubLogo, type LogoChange } from "@/lib/app/clubLogos";
import {
  CLUB_COLORS, CLUB_DESCRIPTION_MAX, CLUB_NAME_MAX, cleanClubDescription, clubHex, clubInitials, isClubName, membersMissing, normalizeClubLink, thousands, weekMove,
  type ClubColor, type ClubDetail, type ClubEntry, type ClubErrorKey, type ClubInput, type ClubRow, type ClubSport, type LinkKind, type MyClub, type RankSport,
} from "@/lib/app/clubs";
import { fmt, ordinal, useAppLang, type AppDict } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { BackHeader, BottomBar, ButtonLink, Field, Notice, OptionList, PrimaryButton, SearchBox, Segmented, SelectButton, Sheet, TextInput } from "./ui";

export const clubLabel = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em]";
export const clubCard = "rounded-3xl border";

/** «1 membro» / «18 membri». */
export const membersText = (t: AppDict, n: number) => (n === 1 ? t.club.members1 : fmt(t.club.membersN, { n }));

/** The small arrow under a club's score (Figma G1): ▲1, ▼1 or – compared with Monday's ranking (docs/sql/31). Nothing when it isn't known. */
function WeekMove({ move }: { move: ReturnType<typeof weekMove> }) {
  const { t } = useAppLang();
  if (!move) return null;
  const tp = t.persone31;
  const label = move.dir === "same" ? tp.same : fmt(move.dir === "up" ? tp.up : tp.down, { n: move.n });
  return (
    <span className={cn("block text-xs tabular-nums", move.dir === "up" ? "text-[#15803D]" : move.dir === "down" ? "text-[#B42318]" : "text-muted-foreground")} aria-label={label} title={label}>
      <span aria-hidden>{move.dir === "same" ? "–" : `${move.dir === "up" ? "▲" : "▼"} ${move.n}`}</span>
    </span>
  );
}

/**
 * The crest of a club: its logo when the club has one (`clubId` finds it, or `src` is a picture not saved yet), otherwise
 * its initials on its colour (or the colour on white, over a coloured background).
 */
export function Crest({ name, color, className, invert, clubId, src }: { name: string; color: ClubColor | string; className?: string; invert?: boolean; clubId?: string | null | undefined; src?: string | null | undefined }) {
  const hex = clubHex(color);
  const saved = useClubLogo(clubId);
  const logo = src ?? saved;
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold leading-none", className)}
      style={logo ? { background: "#fff" } : invert ? { background: "#fff", color: hex } : { background: hex, color: "#fff" }}>
      {logo ? <img src={logo} alt="" className="size-full object-cover" draggable={false} /> : clubInitials(name)}
    </span>
  );
}

/** The mountains drawn at the bottom of the coloured cards, as on the Profile. */
export function Peaks({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 120" preserveAspectRatio="none" className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full", className)} aria-hidden>
      <path d="M0 120 L0 70 L90 40 L150 62 L230 14 L300 56 L400 30 L400 120Z" fill="white" opacity="0.07" />
      <path d="M0 120 L0 96 L120 70 L200 92 L290 60 L400 84 L400 120Z" fill="black" opacity="0.14" />
    </svg>
  );
}
/** The background of a coloured club card: the club colour, a little darker towards the bottom. */
export const clubGradient = (color: ClubColor | string): CSSProperties => ({ background: `linear-gradient(157deg, ${clubHex(color)} 15%, color-mix(in oklab, ${clubHex(color)} 62%, black) 100%)`, color: "#fff" });

/**
 * Rankings › Club (Figma G1 and G2): the clubs of the athlete's city for one sport. On top the athlete's club, or the
 * invitation to join or create one; then the podium and the list; last the clubs still under the minimum of members.
 * `clubs` undefined = not read yet (spinner), or not readable when `onRetry` is given.
 */
export function ClubsScreen({ city, sport, onSport, clubs, weekRanks, mine, detail, minMembers = 3, onRetry, onJoin, busyId, error, hidden = [], onUnhide }: {
  city: string | null; sport: RankSport; onSport: (s: RankSport) => void; clubs: ClubRow[] | undefined;
  /** Each club's place in the ranking saved this week (club id → place), for the arrows; missing = no arrows. */
  weekRanks?: Record<string, number> | undefined;
  /** The athlete's club (null = none; undefined = not known yet) and its page for this sport, for the numbers of the card. */
  mine: MyClub | null | undefined; detail?: ClubDetail | null | undefined; minMembers?: number;
  onRetry?: (() => void) | undefined; onJoin: (c: ClubRow) => void; busyId?: string | null; error?: ClubErrorKey | null;
  hidden?: { id: string; name: string; color: ClubColor }[]; onUnhide?: (id: string) => void;
}) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const ranked = (clubs ?? []).filter((c) => c.rank != null), waiting = (clubs ?? []).filter((c) => c.rank == null);
  const myRow = (clubs ?? []).find((c) => c.mine);
  const inClub = !!mine;
  const podium = [ranked[1], ranked[0], ranked[2]] as const;
  const rest = inClub ? ranked.slice(3) : ranked;

  // The row of my club: a light blue (4%, not Figma's 8%, so the grey text on it keeps 4.5:1).
  const row = (c: ClubRow) => (
    <li key={c.id} className={cn("flex items-center gap-3 py-3", c.mine && "-mx-2 rounded-2xl bg-primary/[0.04] px-2")}>
      <span className="w-6 shrink-0 text-center font-medium tabular-nums">{c.rank ?? "–"}</span>
      <Link to="/app/clubs/$clubId" params={{ clubId: c.id }} search={{ sport }} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Crest name={c.name} color={c.color} clubId={c.id} className="size-8 text-xs" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{c.name}</span>
          {/* Who can join only matters to who can join (Figma G2); in a club, the members alone (G1). */}
          <span className="block truncate text-xs text-muted-foreground">{inClub ? membersText(t, c.members) : `${membersText(t, c.members)} · ${tc.entry[c.entry]}`}</span>
        </span>
        {c.score != null && (
          <span className="shrink-0 text-right">
            <span className="block text-lg font-medium tabular-nums">{thousands(c.score, lang)}</span>
            <WeekMove move={weekMove(weekRanks?.[c.id], c.rank)} />
          </span>
        )}
      </Link>
      {!inClub && mine === null && (c.requested ? <span className="shrink-0 text-xs font-medium text-muted-foreground">{tc.pending}</span>
        : c.entry !== "invite" && (
          <button type="button" disabled={busyId != null} onClick={() => onJoin(c)} aria-label={`${c.entry === "open" ? tc.join : tc.ask}: ${c.name}`}
            className="flex min-h-11 min-w-[4.5rem] shrink-0 items-center justify-center rounded-full border-[1.5px] px-3 text-sm font-medium disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {busyId === c.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : c.entry === "open" ? tc.join : tc.ask}
          </button>
        ))}
    </li>
  );

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <div className="pt-safe bg-background px-4 pb-3">
        <div className="flex items-center gap-2 pl-2 pt-4">
          <h1 className="flex-1 text-[1.75rem] font-medium tracking-tight">{t.app.rankTitle}</h1>
          {city && <span className="max-w-28 truncate rounded-full border px-3 py-1.5 text-base font-medium">{city}</span>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Segmented label={t.rank.sport} value={sport} onChange={onSport} options={(["run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} />
          <ScopeTabs value="clubs" />
        </div>
      </div>

      <div className="space-y-3 px-4 pb-8">
        {error && <Notice tone="error">{tc.err[error]}</Notice>}
        {mine ? (myRow ? <MyClubCard club={myRow} detail={detail} sport={sport} />
          : <Link to="/app/clubs/$clubId" params={{ clubId: mine.id }} className={cn(clubCard, "flex min-h-16 items-center gap-3 p-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
              <Crest name={mine.name} color={mine.color} clubId={mine.id} className="size-11 text-sm" />
              <span className="min-w-0 flex-1"><span className={cn(clubLabel, "block text-muted-foreground")}>{tc.yourClub}</span><span className="block truncate font-semibold">{mine.name}</span><span className="block text-xs text-muted-foreground">{mine.status === "active" ? `${tc.sportLabel[mine.sport]} · ${tc.mineElsewhere}` : mine.status === "hidden" ? tc.suspended : tc.closed}</span></span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>)
        : mine === null && (
          <section className={cn(clubCard, "p-5")}>
            <h2 className="text-xl font-medium">{tc.noClubTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{tc.noClubSub}</p>
            <ButtonLink to="/app/clubs/new" className="mt-4 h-12 text-base">{tc.createCta}</ButtonLink>
          </section>
        )}

        {!clubs ? (onRetry ? <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton></div>
          : <div className="flex justify-center py-10"><Loader2 className="size-7 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>)
        : clubs.length === 0 ? (
          <div className="px-6 py-10 text-center"><h2 className="text-lg font-medium">{tc.empty}</h2><p className="mt-2 text-sm text-muted-foreground">{fmt(tc.emptySub, { n: minMembers })}</p></div>
        ) : (
          <>
            <div className="px-2 pt-1">
              <p className={cn(clubLabel, "text-muted-foreground")}>{inClub ? tc.rankCaption : city ? fmt(tc.listIn, { city, n: clubs.length }) : fmt(tc.listNoCity, { n: clubs.length })}</p>
              <p className="mt-1 text-[0.8125rem] text-muted-foreground">{fmt(tc.rule, { best: detail?.bestRatings ?? 5, pts: detail?.finishPoints ?? 10 })}</p>
            </div>
            {inClub && ranked.length > 0 && (
              <ol className={cn(clubCard, "grid grid-cols-3 items-end gap-2 p-4 text-center")}>
                {podium.map((c, i) => {
                  const place = [2, 1, 3][i]!;
                  const body = c && <><p className="mt-3 w-full truncate text-[0.9375rem] font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{membersText(t, c.members)}</p><p className="text-lg font-medium tabular-nums">{thousands(c.score ?? 0, lang)}</p></>;
                  const crest = (
                    <span className="relative">
                      {c ? <Crest name={c.name} color={c.color} clubId={c.id} className={place === 1 ? "size-[4.25rem] text-xl" : "size-14 text-base"} /> : <span className="flex size-14 items-center justify-center rounded-full border-2 border-dashed text-muted-foreground" aria-hidden>?</span>}
                      <span className={cn("absolute -bottom-2 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-bold ring-2 ring-background", c ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>{c?.rank ?? place}</span>
                    </span>
                  );
                  return (
                    <li key={i} className="min-w-0">
                      {/* My club on the podium: light blue and «Il tuo club» on top (Figma G1). */}
                      {c ? <Link to="/app/clubs/$clubId" params={{ clubId: c.id }} search={{ sport }} className={cn("flex min-w-0 flex-col items-center rounded-2xl px-1 py-2 focus-visible:outline-2 focus-visible:outline-ring", c.mine && "bg-primary/[0.04]")}>
                          {c.mine && <span className={cn(clubLabel, "mb-2 max-w-full truncate rounded-full bg-primary px-2 py-0.5 text-primary-foreground")}>{tc.yourClub}</span>}{crest}{body}
                        </Link>
                        : <div className="flex flex-col items-center py-2">{crest}</div>}
                    </li>
                  );
                })}
              </ol>
            )}
            {rest.length > 0 && <ol className={cn(clubCard, "divide-y px-4")}>{rest.map(row)}</ol>}
            {waiting.length > 0 && (
              <>
                <div className="px-2 pt-2"><p className={cn(clubLabel, "text-muted-foreground")}>{tc.unranked}</p><p className="mt-1 text-[0.8125rem] text-muted-foreground">{fmt(tc.unrankedSub, { n: minMembers })}</p></div>
                <ul className={cn(clubCard, "divide-y px-4")}>{waiting.map(row)}</ul>
              </>
            )}
          </>
        )}

        {hidden.length > 0 && <button type="button" onClick={() => setHiddenOpen(true)} className="mx-auto flex min-h-11 items-center px-3 text-sm font-medium text-muted-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">{fmt(tc.hiddenClubs, { n: hidden.length })}</button>}
      </div>

      <Sheet open={hiddenOpen && hidden.length > 0} onOpenChange={setHiddenOpen} title={tc.hiddenTitle}>
        <ul className="divide-y px-6 pb-4">
          {hidden.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-3">
              <Crest name={h.name} color={h.color} clubId={h.id} className="size-9 text-xs" />
              <span className="min-w-0 flex-1 truncate font-medium">{h.name}</span>
              <button type="button" onClick={() => onUnhide?.(h.id)} aria-label={`${tc.showAgain}: ${h.name}`} className="min-h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{tc.showAgain}</button>
            </li>
          ))}
        </ul>
      </Sheet>
    </main>
  );
}

/** Atleti | Club, as in Figma G1: two links that look like the sport switch. Used by the Rankings page and by the clubs page. */
export function ScopeTabs({ value }: { value: "athletes" | "clubs" }) {
  const { t } = useAppLang();
  const cls = (on: boolean) => cn("flex min-h-11 items-center justify-center rounded-full text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "bg-foreground text-background" : "text-foreground");
  return (
    <nav aria-label={t.club.scope} className="grid grid-cols-2 rounded-full bg-muted p-1">
      <Link to="/app/rankings" aria-current={value === "athletes" ? "page" : undefined} className={cls(value === "athletes")}>{t.club.tabAthletes}</Link>
      <Link to="/app/clubs" aria-current={value === "clubs" ? "page" : undefined} className={cls(value === "clubs")}>{t.club.tabClubs}</Link>
    </nav>
  );
}

/** The blue card of Figma G1: the athlete's club, its place in the city and what it takes to pass the club above. */
function MyClubCard({ club, detail, sport }: { club: ClubRow; detail?: ClubDetail | null | undefined; sport: RankSport }) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  const d = detail && detail.id === club.id && detail.discipline === sport ? detail : null;
  const missing = membersMissing(club.members, d?.minMembers ?? 3);
  return (
    <Link to="/app/clubs/$clubId" params={{ clubId: club.id }} search={{ sport }} className="relative block overflow-hidden rounded-3xl p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={clubGradient(club.color)}>
      <div className="flex items-start gap-3">
        <Crest name={club.name} color={club.color} clubId={club.id} invert className="size-12 text-[1.0625rem]" />
        {/* Full white on the club colour: white at 85–90% (Figma) stays under 4.5:1 on green and teal. */}
        <div className="min-w-0 flex-1">
          <p className={clubLabel}>{tc.yourClub}</p>
          <p className="truncate text-xl font-semibold leading-tight">{club.name}</p>
          <p className="mt-0.5 text-xs">{[membersText(t, club.members), d?.myPlace != null && fmt(tc.youAre, { n: ordinal(d.myPlace, lang) })].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[2.125rem] font-semibold leading-none tabular-nums">{club.rank != null ? `#${club.rank}` : "–"}</p>
          <p className="mt-1 text-xs">{club.rank == null ? tc.notRanked : d ? (d.rankedClubs === 1 ? tc.ofClubs1 : fmt(tc.ofClubsN, { n: d.rankedClubs })) : ""}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/30 pt-3 text-[0.8125rem]">
        <span className="font-medium tabular-nums">{club.score != null ? fmt(tc.pts, { n: thousands(club.score, lang) }) : "–"}</span>
        <span className="truncate font-medium">{club.rank == null ? (missing === 1 ? tc.need1 : fmt(tc.needN, { n: missing })) : d?.above ? fmt(tc.toPass, { n: d.above.gap, name: d.above.name }) : club.rank === 1 ? tc.first : ""}</span>
      </div>
    </Link>
  );
}

const LINKS: LinkKind[] = ["whatsapp", "instagram", "strava"];

/**
 * Create a club (Figma G7, G7c) and edit it (G8b): colour, logo, cover picture, name, short description, city, sport
 * (only when creating), who can join and the optional links (the three sites and the club's own web site). The button
 * says what is missing. `error` is the refusal of the last save. Description, web site and cover are the identity of
 * docs/sql/52: `identity={false}` hides them (the database doesn't know them yet).
 */
export function ClubForm({ mode, initial, backTo, minMembers = 3, busy, error, saved, clubId, identity = true, onSubmit }: {
  mode: "create" | "edit"; backTo: string; /** The club being edited: its logo is shown and can be changed or removed. */ clubId?: string; minMembers?: number; busy?: boolean; error?: ClubErrorKey | null; saved?: boolean;
  identity?: boolean;
  initial: { name: string; cityId: string | null; cityLabel: string | null; sport: ClubSport; entry: ClubEntry; color: ClubColor; whatsapp: string; instagram: string; strava: string;
    description?: string; website?: string; /** The cover the club has now (a path in the logos' folder). */ coverPath?: string | null };
  onSubmit: (input: ClubInput, logo: LogoChange, cover: LogoChange) => void;
}) {
  const { t, lang } = useAppLang();
  const tc = t.club;
  const [v, setV] = useState({ ...initial, description: initial.description ?? "", website: initial.website ?? "" });
  // The cover: a picture chosen (already cut to 16:9 and shrunk, saved with the club), or «taken away».
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [coverErr, setCoverErr] = useState<keyof typeof tc.logoErr | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!coverBlob) { setCoverUrl(null); return; } const u = URL.createObjectURL(coverBlob); setCoverUrl(u); return () => URL.revokeObjectURL(u); }, [coverBlob]);
  const savedCover = initial.coverPath ?? null;
  const hasCover = !!coverBlob || (!!savedCover && !coverRemoved);
  const coverShown = coverUrl ?? (savedCover && !coverRemoved ? clubCoverUrl(savedCover) : null);
  const pickCover = async (file: File | undefined) => {
    if (!file) return;
    setCoverErr(null);
    try { setCoverBlob(await resizeCover(file)); setCoverRemoved(false); setTouched(true); }
    catch (e) { setCoverErr(e instanceof LogoError ? e.key : "read"); }
  };
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState("");
  const [touched, setTouched] = useState(false);
  // The logo: a picture chosen (already cut and shrunk, saved with the club), or «taken away». Captain or vice only: the form is the captain's.
  const [logoBlob, setLogoBlob] = useState<Blob | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoErr, setLogoErr] = useState<keyof typeof tc.logoErr | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const savedLogo = useClubLogo(clubId);
  useEffect(() => { if (!logoBlob) { setLogoUrl(null); return; } const u = URL.createObjectURL(logoBlob); setLogoUrl(u); return () => URL.revokeObjectURL(u); }, [logoBlob]);
  const hasLogo = !!logoBlob || (!!savedLogo && !logoRemoved);
  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoErr(null);
    try { setLogoBlob(await resizeLogo(file)); setLogoRemoved(false); setTouched(true); }
    catch (e) { setLogoErr(e instanceof LogoError ? e.key : "read"); }
  };
  const cities = useQuery({ queryKey: ["cities", q], queryFn: () => athleteService.searchCities(q), enabled: sheet });
  const set = (patch: Partial<typeof v>) => { setV((x) => ({ ...x, ...patch })); setTouched(true); };
  const links = { whatsapp: normalizeClubLink("whatsapp", v.whatsapp), instagram: normalizeClubLink("instagram", v.instagram), strava: normalizeClubLink("strava", v.strava), website: normalizeClubLink("website", identity ? v.website : "") };
  const shownLinks: LinkKind[] = identity ? [...LINKS, "website"] : LINKS;
  const nameOk = isClubName(v.name), linksOk = shownLinks.every((k) => links[k].ok);
  const descLen = (cleanClubDescription(v.description) ?? "").length;
  const missing = !nameOk ? tc.need.name : !v.cityId ? tc.need.city : !linksOk ? tc.need.links : null;
  const taken = error === "nameTaken" && !touched;
  const submit = () => {
    if (missing || !v.cityId || busy) return;
    setTouched(false);
    onSubmit({ name: v.name, cityId: v.cityId, sport: v.sport, entry: v.entry, color: v.color, whatsapp: links.whatsapp.url, instagram: links.instagram.url, strava: links.strava.url,
      description: identity ? cleanClubDescription(v.description) : null, website: links.website.url },
      logoBlob ? { file: logoBlob } : logoRemoved && savedLogo ? { remove: true } : null,
      !identity ? null : coverBlob ? { file: coverBlob } : coverRemoved && (savedCover || mode === "edit") ? { remove: true } : null);
  };
  const group = (title: string, children: ReactNode, hint?: string) => (
    <div><p className={cn(clubLabel, "mb-2 px-1 text-muted-foreground")}>{title}</p>{children}{hint && <p className="mt-2 px-1 text-sm text-muted-foreground">{hint}</p>}</div>
  );
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <BackHeader title={mode === "create" ? tc.createTitle : tc.editTitle} to={backTo} />
        <form className="space-y-4 px-4 pb-6 pt-2" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <div className="flex items-center gap-4">
            <Crest name={v.name || "?"} color={v.color} src={logoUrl ?? (logoRemoved ? null : undefined)} clubId={logoRemoved ? null : clubId} className="size-[4.5rem] text-2xl" />
            <div className="min-w-0 flex-1">
              <p id="club-color" className={cn(clubLabel, "text-muted-foreground")}>{tc.color}</p>
              <div role="radiogroup" aria-labelledby="club-color" className="-mx-1.5 mt-1 flex flex-wrap">
                {CLUB_COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={v.color === c} aria-label={tc.colors[c]} onClick={() => set({ color: c })} className="flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring">
                    <span className={cn("flex size-8 items-center justify-center rounded-full text-white", v.color === c && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: clubHex(c) }}>{v.color === c && <Check className="size-4" aria-hidden />}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{tc.colorHint}</p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{hasLogo ? tc.logoChange : tc.logoAdd}</button>
              {hasLogo && <button type="button" onClick={() => { setLogoBlob(null); setLogoRemoved(true); setLogoErr(null); setTouched(true); }} className="min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{tc.logoRemove}</button>}
              <input ref={fileRef} type="file" accept={LOGO_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={tc.logoAdd} data-testid="club-logo-file"
                onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            {logoErr ? <p role="alert" className="mt-2 px-1 text-sm text-destructive">{tc.logoErr[logoErr]}</p> : <p className="mt-2 px-1 text-sm text-muted-foreground">{tc.logoHint}</p>}
          </div>

          {identity && (
            <div>
              <p id="club-cover-label" className={cn(clubLabel, "mb-2 px-1 text-muted-foreground")}>{tc.coverLabel}</p>
              {/* The page without a cover keeps the club colour: the preview shows that. */}
              <div className="relative aspect-video overflow-hidden rounded-2xl" style={coverShown ? undefined : clubGradient(v.color)}>
                {coverShown ? <img src={coverShown} alt={tc.coverPreview} className="size-full object-cover" draggable={false} /> : <Peaks />}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => coverRef.current?.click()} className="min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{hasCover ? tc.coverChange : tc.coverAdd}</button>
                {hasCover && <button type="button" onClick={() => { setCoverBlob(null); setCoverRemoved(true); setCoverErr(null); setTouched(true); }} className="min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{tc.coverRemove}</button>}
                <input ref={coverRef} type="file" accept={LOGO_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={tc.coverAdd} data-testid="club-cover-file"
                  onChange={(e) => { void pickCover(e.target.files?.[0]); e.target.value = ""; }} />
              </div>
              {coverErr ? <p role="alert" className="mt-2 px-1 text-sm text-destructive">{tc.logoErr[coverErr]}</p> : <p className="mt-2 px-1 text-sm text-muted-foreground">{tc.coverHint}</p>}
            </div>
          )}

          <Field id="club-name" label={tc.name} error={taken ? tc.err.nameTaken : error === "invalidName" && !touched ? tc.err.invalidName : null}>
            <TextInput id="club-name" value={v.name} maxLength={CLUB_NAME_MAX} autoComplete="off" invalid={taken} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          {identity && (
            <div>
              <label htmlFor="club-description" className={cn(clubLabel, "mb-2 block px-1 text-muted-foreground")}>{tc.description}</label>
              <div className="rounded-3xl border-[1.5px] p-4 focus-within:border-foreground">
                <textarea id="club-description" value={v.description} rows={3} maxLength={CLUB_DESCRIPTION_MAX} placeholder={tc.descriptionPh} onChange={(e) => set({ description: e.target.value })}
                  className="block w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed outline-none placeholder:text-muted-foreground" />
                <p className="mt-1 text-right text-xs tabular-nums text-muted-foreground">{fmt(tc.descriptionCount, { n: descLen, max: CLUB_DESCRIPTION_MAX })}</p>
              </div>
            </div>
          )}
          <Field id="club-city" label={tc.city}>
            <SelectButton id="club-city" placeholder={tc.cityChoose} value={v.cityLabel} onClick={() => { setQ(""); setSheet(true); }} />
          </Field>

          {mode === "create" ? group(tc.sport, <Segmented label={tc.sport} value={v.sport} onChange={(sport) => set({ sport })} options={[{ value: "run", label: t.ev.run }, { value: "bike", label: t.ev.bike }, { value: "both", label: tc.both }]} />)
            : <p className="px-1 text-sm text-muted-foreground">{tc.sportLabel[v.sport]}. {tc.sportFixed}</p>}
          {group(tc.whoCanJoin, <Segmented label={tc.whoCanJoin} value={v.entry} onChange={(entry) => set({ entry })} options={(["open", "request", "invite"] as const).map((e) => ({ value: e, label: tc.entry[e] }))} />, tc.entryHint)}

          <p className={cn(clubLabel, "px-1 pt-1 text-muted-foreground")}>{tc.links}</p>
          {shownLinks.map((k) => (
            <Field key={k} id={`club-${k}`} label={tc[k]} error={links[k].ok ? null : tc.linkErr[k]} hint={k === "whatsapp" ? tc.whatsappHint : undefined}>
              <TextInput id={`club-${k}`} value={v[k]} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={tc[`${k}Ph`]} invalid={!links[k].ok} onChange={(e) => set({ [k]: e.target.value })} />
            </Field>
          ))}

          <p className="px-1 text-sm text-muted-foreground">{fmt(tc.formNote, { n: minMembers })}</p>
          {error && !taken && !touched && error !== "invalidName" && <Notice tone="error">{tc.err[error]}</Notice>}
          {saved && !touched && <Notice tone="success">{tc.saved}</Notice>}
        </form>
      </main>
      <BottomBar><PrimaryButton type="button" onClick={submit} disabled={!!missing} loading={!!busy}>{missing ?? (mode === "create" ? tc.createBtn : tc.save)}</PrimaryButton></BottomBar>

      <Sheet open={sheet} onOpenChange={setSheet} title={tc.city}>
        <SearchBox value={q} onChange={setQ} placeholder={tc.citySearch} />
        {cities.isLoading ? <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>
          : cities.isError ? <div className="px-6"><Notice tone="error">{t.common.networkError}</Notice></div>
          : <OptionList options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name, sub: [c.region, countryName(c.country_code, lang)].filter(Boolean).join(" · ") }))}
              value={v.cityId} onSelect={(id) => { const c = cities.data!.find((x) => x.id === id)!; set({ cityId: id, cityLabel: `${c.name}${c.region ? `, ${c.region}` : ""}` }); setSheet(false); }} />}
      </Sheet>
    </>
  );
}

/** Right after creating a club (Figma G7b): how many members are missing to enter the ranking, and the invite link to share. */
export function ClubCreated({ name, color, members, minMembers, clubId, city, onShare, shareState, extrasNotSaved }: { name: string; color: ClubColor; members: number; minMembers: number; clubId: string; /** The ranking it will enter (Figma G7b: «…nella classifica di Milano»). */ city?: string | null; onShare: () => void; shareState?: "copied" | "failed" | null; /** The club exists, but description, web site or cover could not be saved (docs/sql/52). */ extrasNotSaved?: boolean }) {
  const { t } = useAppLang();
  const tc = t.club;
  const missing = membersMissing(members, minMembers);
  const sub = missing === 0 ? tc.createdSub0 : city ? fmt(missing === 1 ? tc.createdSub1In : tc.createdSubNIn, { n: missing, city }) : missing === 1 ? tc.createdSub1 : fmt(tc.createdSubN, { n: missing });
  return (
    <>
      <main className="flex flex-1 flex-col animate-in fade-in duration-300">
        <header className="pt-safe px-6 pb-2"><h1 className="pt-3 text-[1.375rem] font-medium tracking-tight">{tc.title}</h1></header>
        <div className="space-y-4 px-4 pb-6">
          <section className="relative overflow-hidden rounded-3xl px-6 pb-8 pt-8 text-center" style={clubGradient(color)}>
            <Peaks />
            <span className="relative mx-auto flex size-20 items-center justify-center rounded-full bg-white" style={{ color: clubHex(color) }}><Check className="size-10" strokeWidth={3} aria-hidden /></span>
            <h2 className="relative mt-5 text-[1.625rem] font-medium leading-tight">{fmt(tc.createdTitle, { name })}</h2>
            <p className="relative mt-2 text-base">{sub}</p>
          </section>
          <section className={cn(clubCard, "p-5")}>
            <div className="flex items-baseline justify-between gap-3"><p className={cn(clubLabel, "text-muted-foreground")}>{tc.createdProgress}</p><p className="font-semibold tabular-nums">{Math.min(members, minMembers)} / {minMembers}</p></div>
            <div className="mt-3 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={Math.min(members, minMembers)} aria-valuemax={minMembers} aria-label={tc.createdProgress}>
              <div className="h-2 rounded-full" style={{ width: `${Math.min(1, members / minMembers) * 100}%`, background: clubHex(color) }} />
            </div>
          </section>
          {extrasNotSaved && <Notice>{tc.extrasNotSaved}</Notice>}
          {shareState && <Notice tone={shareState === "failed" ? "error" : "success"}>{shareState === "failed" ? tc.shareFailed : tc.copied}</Notice>}
        </div>
      </main>
      <BottomBar>
        <PrimaryButton type="button" onClick={onShare}>{tc.shareInvite}</PrimaryButton>
        <ButtonLink to="/app/clubs/$clubId" params={{ clubId }} variant="outline">{tc.goToClub}</ButtonLink>
      </BottomBar>
    </>
  );
}
