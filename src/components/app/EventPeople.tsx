import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { AppEvent, EventFriend } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { initials } from "@/lib/app/lobby";
import { leagueColorVar } from "@/lib/app/rating";
import { SOCIAL_OPEN } from "@/lib/app/social";
import { cn } from "@/lib/utils";
import { BackHeader, Notice, PrimaryButton, Segmented } from "./ui";

/** Which people of «Chi partecipa» are shown: everyone I know, those I follow, the members of my club. */
export type PeopleFilter = "all" | "following" | "club";
export const filterPeople = (list: EventFriend[], f: PeopleFilter) => list.filter((p) => (f === "following" ? p.following : f === "club" ? p.sameClub : true));

/**
 * «Chi partecipa» (Figma C2b, 1549:1091; docs/sql/30): only the people I follow and the members of my club with a spot
 * in the race, never a hidden profile or a block. The total of spots taken stays the one of the race. `people` null =
 * not readable (the page offers to retry).
 */
export function EventPeopleScreen({ event: e, people, taken, onRetry }: { event: AppEvent; people: EventFriend[] | null; taken: number | null | undefined; onRetry?: (() => void) | undefined }) {
  const { t } = useAppLang();
  const tp = t.gare30.people;
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const list = people ?? [];
  const club = list.find((p) => p.sameClub)?.club ?? null;
  const nFollow = list.filter((p) => p.following).length, nClub = list.filter((p) => p.sameClub).length;
  const options: { value: PeopleFilter; label: string }[] = [
    { value: "all", label: fmt(tp.all, { n: list.length }) },
    ...(nFollow > 0 && nFollow < list.length ? [{ value: "following" as const, label: fmt(tp.following, { n: nFollow }) }] : []),
    ...(club && nClub > 0 && nClub < list.length ? [{ value: "club" as const, label: fmt(tp.club, { club, n: nClub }) }] : []),
  ];
  const shown = filterPeople(list, options.some((o) => o.value === filter) ? filter : "all");
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={tp.title} onBack={() => window.history.back()} />
      <div className="flex-1 space-y-3 px-4 pb-8 pt-1">
        {taken != null && <p className="px-1 text-sm text-muted-foreground">{taken === 1 ? fmt(tp.sub1, { race: e.title }) : fmt(tp.sub, { race: e.title, n: taken })}</p>}
        {!people ? (
          <div className="space-y-2"><Notice tone="error">{tp.loadError}</Notice>{onRetry && <PrimaryButton variant="outline" onClick={onRetry}>{t.common.retry}</PrimaryButton>}</div>
        ) : list.length === 0 ? <p className="rounded-3xl border p-5 text-muted-foreground">{tp.empty}</p> : (
          <>
            {options.length > 1 && <Segmented label={tp.filter} value={filter} onChange={setFilter} options={options} />}
            <ul className="divide-y rounded-3xl border px-4">
              {shown.map((p) => {
                const tags = [p.following ? tp.followTag : null, p.sameClub ? p.club : null].filter(Boolean).join(" · ");
                const body = (
                  <>
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold" style={{ borderColor: p.league ? leagueColorVar(p.league) : undefined }}>{initials(p.username)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.username}</span>
                      <span className="block text-[0.8125rem] text-muted-foreground">{[p.league ? t.leagues[p.league] : null, p.rating != null ? String(p.rating) : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    {tags && <span className="max-w-[45%] shrink-0 truncate text-right text-xs text-muted-foreground">{tags}</span>}
                  </>
                );
                const cls = "flex min-h-16 items-center gap-3 py-2";
                return (
                  <li key={p.userId}>
                    {SOCIAL_OPEN
                      ? <Link to="/app/athletes/$userId" params={{ userId: p.userId }} className={cn(cls, "-mx-4 px-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}>{body}</Link>
                      : <div className={cls}>{body}</div>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="px-1 text-xs text-muted-foreground">{tp.note}</p>
      </div>
    </main>
  );
}
