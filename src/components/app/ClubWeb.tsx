import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Wordmark } from "@/components/peaq/core";
import { clubCoverUrl } from "@/lib/app/clubLogos";
import { clubHex, clubsService, thousands } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { clubCard, clubGradient, clubLabel, Crest, membersText, Peaks } from "./Clubs";
import { AppFrame, ButtonLink, LangSwitch, Notice, PrimaryButton, sectionTitleCls } from "./ui";

/**
 * The public web page of a club (Figma W2) and the same page opened from an invite link (W3). Works without login and
 * shows the numbers of the club and its identity (docs/sql/52: cover, logo, description, web site, Instagram, Strava):
 * never the members, never the WhatsApp group, no outings. The button goes into the app: who is not logged in passes
 * through the welcome page, and after login or sign-up lands on the club (or on the invite, with a valid code).
 */
export function ClubWebPage({ slug, code }: { slug: string; code?: string | null }) {
  const { t, lang } = useAppLang();
  const tw = t.club.web;
  const q = useQuery({ queryKey: ["clubs", "public", slug, code ?? null], queryFn: () => clubsService.publicPage(slug, code), retry: 1 });
  const top = <div className="pt-safe flex items-center justify-between px-page pb-2"><Link to="/" aria-label="PEAQ Race" className="flex min-h-tap items-center"><Wordmark className="h-6 w-auto" /></Link><LangSwitch /></div>;
  const c = q.data;
  if (!c) return (
    <AppFrame>
      {top}
      <main className="flex flex-1 flex-col justify-center px-sheet py-10 text-center">
        {q.isLoading ? <Loader2 className="mx-auto size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} />
          : q.isError ? <div className="space-y-4"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>
          : <><h1 className={sectionTitleCls}>{tw.notFound}</h1><p className="mt-2 text-muted-foreground">{tw.notFoundSub}</p><ButtonLink to="/" className="mt-8">{tw.home}</ButtonLink></>}
      </main>
    </AppFrame>
  );
  const invited = c.invited && !!code;
  const line = [t.club.sportLabel[c.sport], c.city, membersText(t, c.members)].filter(Boolean).join(" · ");
  const label = invited ? tw.joinCta : tw.enter;
  const links: [string, string, string | null][] = [[t.club.website, clubHex(c.color), c.websiteUrl], ["Instagram", "#E1306C", c.instagramUrl], ["Strava", "#FC4C02", c.stravaUrl]];
  return (
    <AppFrame>
      {top}
      <main className="flex-1 space-y-4 px-page pb-6 animate-in fade-in duration-300">
        <section className="relative overflow-hidden rounded-card text-center" style={clubGradient(c.color)}>
          {/* The cover on top, name and text below it on the club colour: text over a photo has no sure contrast. */}
          {c.coverPath && <img src={clubCoverUrl(c.coverPath)} alt={fmt(t.club.coverAlt, { name: c.name })} className="relative block aspect-video w-full bg-black/20 object-cover" draggable={false} />}
          <Peaks />
          <div className="relative px-sheet pb-7 pt-8">
            <Crest name={c.name} color={c.color} clubId={c.id} invert className="mx-auto size-24 text-figure" />
            {/* Full white on the club colour: at 90% it stays under 4.5:1 on green and teal. */}
            {invited && <p className="mt-4 text-body">{tw.invitedIn}</p>}
            <h1 className={cn("text-page-title font-medium leading-tight", !invited && "mt-4")}>{c.name}</h1>
            <p className="mt-1 text-body">{line}</p>
            {c.description && <p className="mt-3 break-words text-body leading-snug">{c.description}</p>}
          </div>
        </section>

        {links.some(([, , url]) => url) && (
          <ul className="flex flex-wrap justify-center gap-2">
            {links.map(([name, dot, url]) => url && (
              <li key={name}><a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-tap items-center gap-2 rounded-full border-[1.5px] px-4 text-body-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><span className="size-2 rounded-full" style={{ background: dot }} aria-hidden />{name}</a></li>
            ))}
          </ul>
        )}

        {c.scores.map((s) => (
          <section key={s.discipline} className={cn(clubCard, "p-5")}>
            {c.scores.length > 1 && <p className={cn(clubLabel, "mb-3 text-muted-foreground")}>{tw[s.discipline]}</p>}
            {s.rank != null ? (
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[[`#${s.rank}`, c.city ? fmt(tw.rankIn, { city: c.city }) : tw.rank], [thousands(s.score ?? 0, lang), tw.points], [String(s.finishes), s.finishes === 1 ? tw.races1 : tw.races]].map(([n, label]) => (
                  <div key={label} className="flex flex-col-reverse"><dt className="text-body-sm text-muted-foreground">{label}</dt><dd className="text-page-title font-medium tabular-nums">{n}</dd></div>
                ))}
              </dl>
            ) : <p className="text-body-sm text-muted-foreground">{fmt(tw.notRanked, { n: c.minMembers })}</p>}
          </section>
        ))}

        {invited ? (
          <section className={cn(clubCard, "p-5")}>
            <h2 className={cn(clubLabel, "text-muted-foreground")}>{tw.how}</h2>
            <ol className="mt-3 space-y-2 text-body">
              {/* The list already says the position: the number drawn in front is only for the eyes. */}
              {[tw.how1, fmt(tw.how2, { name: c.name }), tw.how3].map((step, i) => <li key={i} className="flex gap-3"><span className="font-semibold tabular-nums" aria-hidden>{i + 1}</span><span className="font-medium">{step}</span></li>)}
            </ol>
          </section>
        ) : <p className="px-2 text-center text-body-sm text-muted-foreground">{tw.tagline}</p>}
      </main>
      <div className="pb-safe space-y-2 px-page pt-2">
        {invited ? <ButtonLink to="/app/clubs/invite/$code" params={{ code: code! }}>{label}</ButtonLink>
          : <ButtonLink to="/app/clubs/$clubId" params={{ clubId: c.id }}>{label}</ButtonLink>}
        {invited && <p className="px-2 pb-1 text-center text-note text-muted-foreground">{tw.linkNote}</p>}
      </div>
    </AppFrame>
  );
}
