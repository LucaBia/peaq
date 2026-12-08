import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Wordmark } from "@/components/peaq/core";
import { clubsService, thousands } from "@/lib/app/clubs";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";
import { clubCard, clubGradient, clubLabel, Crest, membersText, Peaks } from "./Clubs";
import { AppFrame, LangSwitch, Notice, PrimaryButton } from "./ui";

/**
 * The public web page of a club (Figma W2) and the same page opened from an invite link (W3). Works without login and
 * shows only the numbers of the club: never the members. The button goes into the app: who is not logged in passes
 * through the welcome page, and after login or sign-up lands on the club (or on the invite, with a valid code).
 */
export function ClubWebPage({ slug, code }: { slug: string; code?: string | null }) {
  const { t, lang } = useAppLang();
  const tw = t.club.web;
  const q = useQuery({ queryKey: ["clubs", "public", slug, code ?? null], queryFn: () => clubsService.publicPage(slug, code), retry: 1 });
  const top = <div className="pt-safe flex items-center justify-between px-4 pb-2"><Link to="/" aria-label="PEAQ Race" className="flex min-h-11 items-center"><Wordmark className="h-6 w-auto" /></Link><LangSwitch /></div>;
  const c = q.data;
  if (!c) return (
    <AppFrame>
      {top}
      <main className="flex flex-1 flex-col justify-center px-6 py-10 text-center">
        {q.isLoading ? <Loader2 className="mx-auto size-8 animate-spin text-muted-foreground" aria-label={t.common.loading} />
          : q.isError ? <div className="space-y-4"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton onClick={() => q.refetch()}>{t.common.retry}</PrimaryButton></div>
          : <><h1 className="text-2xl font-bold tracking-tight">{tw.notFound}</h1><p className="mt-2 text-muted-foreground">{tw.notFoundSub}</p><Link to="/" className="mt-8 block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><PrimaryButton tabIndex={-1}>{tw.home}</PrimaryButton></Link></>}
      </main>
    </AppFrame>
  );
  const invited = c.invited && !!code;
  const line = [t.club.sportLabel[c.sport], c.city, membersText(t, c.members)].filter(Boolean).join(" · ");
  const cta = <PrimaryButton tabIndex={-1}>{invited ? tw.joinCta : tw.enter}</PrimaryButton>;
  return (
    <AppFrame>
      {top}
      <main className="flex-1 space-y-4 px-4 pb-6 animate-in fade-in duration-300">
        <section className="relative overflow-hidden rounded-3xl px-6 pb-7 pt-8 text-center" style={clubGradient(c.color)}>
          <Peaks />
          <Crest name={c.name} color={c.color} invert className="relative mx-auto size-24 text-4xl" />
          {/* Full white on the club colour: at 90% it stays under 4.5:1 on green and teal. */}
          {invited && <p className="relative mt-4 text-[0.9375rem]">{tw.invitedIn}</p>}
          <h1 className={cn("relative text-[1.75rem] font-medium leading-tight", !invited && "mt-4")}>{c.name}</h1>
          <p className="relative mt-1 text-[0.9375rem]">{line}</p>
        </section>

        {c.scores.map((s) => (
          <section key={s.discipline} className={cn(clubCard, "p-5")}>
            {c.scores.length > 1 && <p className={cn(clubLabel, "mb-3 text-muted-foreground")}>{tw[s.discipline]}</p>}
            {s.rank != null ? (
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[[`#${s.rank}`, c.city ? fmt(tw.rankIn, { city: c.city }) : tw.rank], [thousands(s.score ?? 0, lang), tw.points], [String(s.finishes), s.finishes === 1 ? tw.races1 : tw.races]].map(([n, label]) => (
                  <div key={label} className="flex flex-col-reverse"><dt className="text-[0.8125rem] text-muted-foreground">{label}</dt><dd className="text-[1.625rem] font-medium tabular-nums">{n}</dd></div>
                ))}
              </dl>
            ) : <p className="text-sm text-muted-foreground">{fmt(tw.notRanked, { n: c.minMembers })}</p>}
          </section>
        ))}

        {invited ? (
          <section className={cn(clubCard, "p-5")}>
            <h2 className={cn(clubLabel, "text-muted-foreground")}>{tw.how}</h2>
            <ol className="mt-3 space-y-2 text-[0.9375rem]">
              {/* The list already says the position: the number drawn in front is only for the eyes. */}
              {[tw.how1, fmt(tw.how2, { name: c.name }), tw.how3].map((step, i) => <li key={i} className="flex gap-3"><span className="font-semibold tabular-nums" aria-hidden>{i + 1}</span><span className="font-medium">{step}</span></li>)}
            </ol>
          </section>
        ) : <p className="px-2 text-center text-sm text-muted-foreground">{tw.tagline}</p>}
      </main>
      <div className="pb-safe space-y-2 px-4 pt-2">
        {invited ? <Link to="/app/clubs/invite/$code" params={{ code: code! }} className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{cta}</Link>
          : <Link to="/app/clubs/$clubId" params={{ clubId: c.id }} className="block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{cta}</Link>}
        {invited && <p className="px-2 pb-1 text-center text-xs text-muted-foreground">{tw.linkNote}</p>}
      </div>
    </AppFrame>
  );
}
