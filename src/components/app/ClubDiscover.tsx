import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Plus, Search } from "lucide-react";
import { athleteService } from "@/lib/app/athlete";
import { clubCoverUrl } from "@/lib/app/clubLogos";
import { CLUB_SEARCH_MIN, cleanClubSearch, clubError, clubHex, clubsService, type ClubErrorKey, type DiscoverClub, type MyClub, type RankSport } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { clubCard, clubGradient, clubLabel, Crest, membersText, Peaks } from "./Clubs";
import { ButtonLink, Notice, PrimaryButton, Segmented, iconBtnCls, TabHeader, pageHeadCls, pageTitleCls, Tag, staggerCls, EmptyArt } from "./ui";

/** The longest text the search sends: the longest name of a club. */
const SEARCH_MAX = 40;
/** How long the search waits after the last letter before asking the database. */
const SEARCH_DELAY_MS = 300;
const SEARCH_ID = "club-search";

/** While the cards are being read: two cards drawn in grey, with what is happening said to screen readers. */
/** `label` is said by the skeleton itself; without it (the search) the page's own live region says it. */
function CardSkeletons({ label }: { label?: string }) {
  return (
    <div role={label ? "status" : undefined} aria-hidden={label ? undefined : true} className="space-y-3">
      {label && <span className="sr-only">{label}</span>}
      {[0, 1].map((i) => (
        <div key={i} className={cn(clubCard, "overflow-hidden")} aria-hidden>
          <div className="aspect-[5/2] animate-pulse bg-muted" />
          <div className="space-y-2.5 p-4">
            <div className="h-5 w-2/3 animate-pulse rounded-full bg-muted" />
            <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-muted" />
            <div className="ml-auto h-tap w-28 animate-pulse rounded-full bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The search field of «Scopri i club»: as the athlete search (Figma B6 · tastiera), with «Annulla» in blue beside it
 * while one searches. Under it, with a single letter, what is missing.
 */
function ClubSearch({ value, onChange, short }: { value: string; onChange: (v: string) => void; short: boolean }) {
  const { t } = useAppLang();
  const [focus, setFocus] = useState(false);
  const searching = focus || value.length > 0;
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input id={SEARCH_ID} role="searchbox" value={value} onChange={(e) => onChange(e.target.value)} placeholder={t.club.searchPh} aria-label={t.club.searchPh}
            aria-describedby={short ? `${SEARCH_ID}-hint` : undefined} maxLength={SEARCH_MAX} enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
            onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
            className="h-button w-full rounded-box bg-muted pl-12 pr-4 text-body outline-none focus:ring-2 focus:ring-ring" />
        </div>
        {searching && (
          // The press must not take the focus from the field first: the button would disappear before the click.
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(""); (document.getElementById(SEARCH_ID) as HTMLInputElement | null)?.blur(); setFocus(false); }}
            className="min-h-tap shrink-0 rounded-full px-2 text-body font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t.common.cancel}</button>
        )}
      </div>
      {short && <p id={`${SEARCH_ID}-hint`} className="mt-2 px-1 text-body-sm text-muted-foreground">{fmt(t.club.searchMin, { n: CLUB_SEARCH_MIN })}</p>}
    </div>
  );
}

/**
 * A club as a big card: the cover (or the colour of the club), the crest, the name, the place in its city's ranking when
 * it has one, members, sport and, in the search, the city; two lines of description; how one joins and the button.
 * No text sits on the cover: a photo gives no sure contrast. The whole card opens the page of the club (the link is the
 * name, stretched over the card); the button stays above it.
 */
function ClubCard({ club, sport, showCity, mine, busyId, onJoin }: {
  club: DiscoverClub; sport: RankSport; showCity: boolean; mine: MyClub | null | undefined; busyId?: string | null | undefined; onJoin: (c: DiscoverClub) => void;
}) {
  const { t } = useAppLang();
  const tc = t.club;
  const hex = clubHex(club.color);
  const joinLabel = club.entry === "open" ? tc.join : tc.askJoin;
  return (
    <li className={cn(clubCard, "relative overflow-hidden bg-background transition-transform has-[a:active]:scale-[0.99]")}>
      <div className="relative aspect-[5/2] overflow-hidden" style={club.coverPath ? undefined : clubGradient(club.color)}>
        {club.coverPath ? <img src={clubCoverUrl(club.coverPath)} alt={fmt(tc.coverAlt, { name: club.name })} loading="lazy" className="size-full bg-muted object-cover" draggable={false} /> : <Peaks className="h-16" />}
      </div>
      <div className="px-page pb-4">
        <div className="flex items-start justify-between gap-3">
          <Crest name={club.name} color={club.color} clubId={club.id} className="relative -mt-7 size-14 text-card-title ring-4 ring-background" />
          {club.rank != null && (
            <p className="pt-2 text-right">
              <span className="block text-lead font-semibold leading-none tabular-nums">#{club.rank}</span>
              <span className="block text-note text-muted-foreground">{showCity && club.city ? fmt(tc.inCity, { city: club.city }) : tc.inRanking}</span>
            </p>
          )}
        </div>
        <h3 className="mt-2 break-words text-lead font-medium leading-tight">
          <Link to="/app/clubs/$clubId" params={{ clubId: club.id }} search={{ sport, from: "discover" }}
            className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring">{club.name}</Link>
        </h3>
        <p className="mt-0.5 text-body-sm text-muted-foreground">{[membersText(t, club.members), tc.sportLabel[club.sport], showCity && club.city].filter(Boolean).join(" · ")}</p>
        {club.description && <p className="mt-2 line-clamp-2 break-words text-body leading-snug">{club.description}</p>}
        {/* On a 320 px phone label and button fill the row («Su richiesta» + «Chiedi di entrare»): with bigger text they go on two rows instead of being cut. */}
        <div className="mt-3 flex min-h-tap flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {club.mine ? <Tag tone="info" className="whitespace-nowrap">{tc.yourClub}</Tag>
            : <Tag tone="soft" className="whitespace-nowrap">{tc.entry[club.entry]}</Tag>}
          {/* As in the city list: who is in no club joins or asks; «solo su invito» has no button, only its label. */}
          {mine === null && (club.requested ? <span className="whitespace-nowrap text-body-sm font-medium text-muted-foreground">{tc.requestSent}</span>
            : club.entry !== "invite" && (
              <button type="button" disabled={busyId != null} onClick={() => onJoin(club)} aria-label={`${joinLabel}: ${club.name}`}
                className="relative z-10 flex min-h-tap min-w-24 shrink-0 items-center justify-center rounded-full px-4 text-body-sm font-medium text-white press disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                style={{ background: hex }}>
                {busyId === club.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : joinLabel}
              </button>
            ))}
        </div>
      </div>
    </li>
  );
}

/**
 * «Scopri i club»: the clubs of the athlete's city for one sport, as big cards, and the search by name in every city
 * (docs/sql/54). It is the root of the «Club» tab for who is in no club, and the page «Altri club» opens for who has
 * one (`backTo`: the arrow back to their club).
 * - `clubs` undefined = not read yet (grey cards), or not readable when `onRetry` is given.
 * - `searchable` false: script 54 has not run, the field is not shown and the cards have no cover nor description.
 * - With at least 2 letters in the field the list becomes the results (`results`: undefined while they are read, or not
 *   readable when `onResultsRetry` is given), each with its city.
 * - `mine`: the athlete's club. null = none: «Crea il tuo club» on top and «Entra» / «Chiedi di entrare» on the cards,
 *   as in the city list. In a club (or not known yet): no buttons, one stays in one club at a time.
 */
export function DiscoverScreen({ city, sport, onSport, clubs, onRetry, searchable, query, onQuery, results, onResultsRetry, mine, minMembers = 3, onJoin, busyId, error, backTo }: {
  city: string | null; sport: RankSport; onSport: (s: RankSport) => void;
  clubs: DiscoverClub[] | undefined; onRetry?: (() => void) | undefined;
  searchable: boolean; query: string; onQuery: (v: string) => void; results: DiscoverClub[] | undefined; onResultsRetry?: (() => void) | undefined;
  mine: MyClub | null | undefined; minMembers?: number; onJoin: (c: DiscoverClub) => void; busyId?: string | null | undefined; error?: ClubErrorKey | null | undefined; backTo?: string | undefined;
}) {
  const { t } = useAppLang();
  const tc = t.club;
  const typed = cleanClubSearch(query);
  const searching = searchable && typed.length >= CLUB_SEARCH_MIN;
  const short = searchable && typed.length > 0 && typed.length < CLUB_SEARCH_MIN;
  const cards = (list: DiscoverClub[], showCity: boolean) => (
    <ul className={cn("space-y-3", staggerCls)}>
      {list.map((c) => <ClubCard key={c.id} club={c} sport={sport} showCity={showCity} mine={mine} busyId={busyId} onJoin={onJoin} />)}
    </ul>
  );
  const failed = (retry: () => void) => <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" onClick={retry}>{t.common.retry}</PrimaryButton></div>;
  const caption = (text: string) => <p className={cn(clubLabel, "px-2 pt-1 text-muted-foreground")}>{text}</p>;

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <div className={pageHeadCls}>
        {backTo ? (
          <div className="flex h-tap items-center gap-1">
            <Link to={backTo} aria-label={t.common.back} className={`-ml-2 ${iconBtnCls}`}><ChevronLeft className="size-6" aria-hidden /></Link>
            <h1 className={cn(pageTitleCls, "min-w-0 flex-1 truncate")}>{tc.discoverTitle}</h1>
          </div>
        ) : (
          <TabHeader title={tc.discoverTitle} titleClassName="whitespace-nowrap">
            {city && <span className="min-w-0 max-w-28 truncate rounded-full border px-3 py-1.5 text-body font-medium">{city}</span>}
          </TabHeader>
        )}
        <div className="mt-3"><Segmented label={t.rank.sport} value={sport} onChange={onSport} options={(["run", "bike"] as const).map((s) => ({ value: s, label: t.ev[s] }))} /></div>
        {searchable && <ClubSearch value={query} onChange={onQuery} short={short} />}
        {/* One live region, always there while the search can be used: a region born already full is often not read. */}
        {searchable && <p role="status" className="sr-only">{!searching ? "" : !results ? (onResultsRetry ? "" : tc.searchStatus) : results.length === 0 ? tc.searchEmpty : results.length === 1 ? tc.searchResults1 : fmt(tc.searchResultsN, { n: results.length })}</p>}
      </div>

      <div className={cn("space-y-4 px-page pb-8", staggerCls)}>
        {error && <Notice tone="error">{tc.err[error]}</Notice>}
        {searching ? (
          !results ? (onResultsRetry ? failed(onResultsRetry) : <CardSkeletons />)
          : results.length === 0 ? (
            <div className="px-sheet py-10 text-center">
              <EmptyArt kind="lens" className="mb-3" />
              <h2 className="text-card-title font-medium">{tc.searchEmpty}</h2>
              <p className="mt-2 text-body-sm text-muted-foreground">{tc.searchEmptySub}</p>
              {mine === null && <ButtonLink to="/app/clubs/new" variant="outline" className="mt-5">{tc.createCta}</ButtonLink>}
            </div>
          ) : (
            <>
              <p aria-hidden className={cn(clubLabel, "px-2 pt-1 text-muted-foreground")}>{results.length === 1 ? tc.searchResults1 : fmt(tc.searchResultsN, { n: results.length })}</p>
              {cards(results, true)}
            </>
          )
        ) : !clubs ? (onRetry ? failed(onRetry) : <CardSkeletons label={t.common.loading} />)
        : clubs.length === 0 ? (
          <div className="px-sheet py-10 text-center">
            <EmptyArt className="mb-3" />
            <h2 className="text-card-title font-medium">{tc.discoverEmpty}</h2>
            {mine === null && (
              <>
                <p className="mt-2 text-body-sm text-muted-foreground">{fmt(tc.discoverEmptySub, { n: minMembers })}</p>
                <ButtonLink to="/app/clubs/new" className="mt-5">{tc.createCta}</ButtonLink>
              </>
            )}
          </div>
        ) : (
          <>
            {mine === null && (
              <Link to="/app/clubs/new" className={cn(clubCard, "flex min-h-row items-center gap-3 px-4 py-3 transition-transform hover:bg-muted/50 press-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden><Plus className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-card-title font-medium">{tc.createCta}</span><span className="block text-body-sm text-muted-foreground">{fmt(tc.discoverCreateSub, { n: minMembers })}</span></span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}
            {caption(city ? fmt(tc.listIn, { city, n: clubs.length }) : fmt(tc.listNoCity, { n: clubs.length }))}
            {cards(clubs, false)}
          </>
        )}
        {!searching && clubs && clubs.length > 0 && (
          <Link to="/app/clubs" search={{ sport }} className="mx-auto flex min-h-tap w-fit items-center gap-0.5 px-3 text-body font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">{tc.discoverRanking}<ChevronRight className="size-4" aria-hidden /></Link>
        )}
      </div>
    </main>
  );
}

/**
 * «Scopri i club» with everything it reads: the athlete's city and sport, the clubs, the search and «Entra».
 * `sport`: the one in the address (without, the athlete's own). `nested`: the page is `/app/club/discover`, opened with
 * «Altri club» from one's own club: the arrow goes back there. `onJoined`: after joining an open club.
 */
export function ClubDiscover({ userId, sport: sportParam, onSport, nested, onJoined }: {
  userId: string; sport: RankSport | undefined; onSport: (s: RankSport) => void; nested?: boolean; onJoined: () => void;
}) {
  const { t } = useAppLang();
  const qc = useQueryClient();
  const athlete = useQuery({ queryKey: ["athlete", userId], queryFn: () => athleteService.loadAll(userId) });
  const profile = athlete.data?.profile;
  const cityId = profile?.city_id ?? null;
  const sport: RankSport = sportParam ?? (profile?.discipline === "bike" ? "bike" : "run");
  const city = useQuery({ queryKey: ["city", cityId], queryFn: () => athleteService.city(cityId), enabled: !!cityId });
  const mine = useQuery({ queryKey: ["clubs", "mine", userId], queryFn: clubsService.mine });
  const list = useQuery({ queryKey: ["clubs", "discover", sport, cityId], queryFn: () => clubsService.discover(sport, cityId), enabled: !!athlete.data });
  // What is typed, and what is asked to the database: the same text a moment after the last letter.
  const [query, setQuery] = useState("");
  const typed = cleanClubSearch(query);
  const [asked, setAsked] = useState("");
  useEffect(() => { const id = setTimeout(() => setAsked(typed), SEARCH_DELAY_MS); return () => clearTimeout(id); }, [typed]);
  const searchable = !!list.data?.ready;
  const search = useQuery({ queryKey: ["clubs", "search", sport, cityId, asked], queryFn: () => clubsService.search(sport, cityId, asked), enabled: searchable && asked.length >= CLUB_SEARCH_MIN });
  const join = useMutation({
    mutationFn: (c: DiscoverClub) => clubsService.join(c.id),
    onSuccess: (r) => { if (r === "joined") onJoined(); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["clubs"] }),
  });

  if (athlete.isLoading) return <div className="pt-safe flex flex-1 flex-col px-page pb-8"><div className="mb-3 ml-2 mt-4 h-10 w-44 animate-pulse rounded-full bg-muted" aria-hidden /><CardSkeletons label={t.common.loading} /></div>;
  if (athlete.isError || !profile) return <div className="space-y-4 p-6"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => athlete.refetch()}>{t.common.retry}</PrimaryButton></div>;
  // The results on screen are those of the text in the field: while the two differ (typing) they are «being read».
  const current = asked === typed;
  return (
    <DiscoverScreen city={city.data?.name ?? null} sport={sport} onSport={onSport}
      clubs={list.data?.clubs} onRetry={list.isError && !list.data ? () => list.refetch() : undefined}
      searchable={searchable} query={query} onQuery={setQuery}
      results={current ? search.data : undefined} onResultsRetry={current && search.isError && !search.data ? () => search.refetch() : undefined}
      mine={mine.isSuccess ? mine.data : undefined} backTo={nested && mine.data ? "/app/club" : undefined}
      onJoin={(c) => join.mutate(c)} busyId={join.isPending ? join.variables.id : null} error={join.isError ? clubError(join.error) : null} />
  );
}
