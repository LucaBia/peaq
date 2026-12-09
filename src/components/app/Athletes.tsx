import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Search } from "lucide-react";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { initials } from "@/lib/app/rankings";
import type { AthleteRow, FollowError } from "@/lib/app/social";
import { cn } from "@/lib/utils";
import { BackHeader, Notice, PrimaryButton, Segmented } from "./ui";

type Tab = "followers" | "following";

/**
 * «Segui» / «Segui già». The words say the state (so no aria-pressed: a toggle must keep the same name); the athlete's
 * name is added for screen readers, otherwise a list reads «Segui, Segui, Segui» without saying whom.
 */
function FollowButton({ on, busy, name, onClick }: { on: boolean; busy?: boolean | undefined; name: string; onClick: () => void }) {
  const { t } = useAppLang();
  return (
    <button type="button" onClick={onClick} disabled={busy}
      className={cn("min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", on ? "border bg-background" : "bg-primary text-primary-foreground")}>
      {on ? t.soc.followingBtn : t.soc.follow}<span className="sr-only"> {name}</span>
    </button>
  );
}

/** A link to an athlete's profile, or plain content while following is switched off (`on` false). */
export function AthleteLink({ id, on, className, style, children }: { id: string; on: boolean; className?: string; style?: CSSProperties | undefined; children: ReactNode }) {
  return on ? <Link to="/app/athletes/$userId" params={{ userId: id }} className={className} style={style}>{children}</Link> : <span className={className} style={style}>{children}</span>;
}

/** Three numbers in a row (races, followers, following), as on the Profile and on the other athletes' profiles. */
export function Counters({ items }: { items: { n: number; label: string; to?: Tab }[] }) {
  const cell = "flex min-h-14 flex-col items-center justify-center rounded-2xl";
  return (
    <div className="grid grid-cols-3 rounded-3xl border p-2 text-center">
      {items.map(({ n, label, to }) => {
        const inner = <><span className="text-2xl tabular-nums leading-tight">{n}</span><span className="text-sm text-muted-foreground">{label}</span></>;
        return to ? <Link key={label} to="/app/athletes" search={{ tab: to }} className={cn(cell, "hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring")}>{inner}</Link> : <div key={label} className={cell}>{inner}</div>;
      })}
    </div>
  );
}

/**
 * The athlete search (Figma B6 · tastiera): the field, and «Annulla» in blue beside it while one searches (the field has
 * focus or a text). It empties the field and takes the focus away; a touch area of 44 px.
 */
function AthleteSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useAppLang();
  const [focus, setFocus] = useState(false);
  const searching = focus || value.length > 0;
  return (
    <div className="sticky top-0 bg-background px-6 pb-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input id="athlete-search" autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
            onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
            className="h-12 w-full rounded-xl bg-muted pl-12 pr-4 text-base outline-none focus:ring-2 focus:ring-ring" />
        </div>
        {searching && (
          // The press must not take the focus from the field first: the button would disappear before the click.
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(""); (document.getElementById("athlete-search") as HTMLInputElement | null)?.blur(); setFocus(false); }}
            className="min-h-11 shrink-0 rounded-full px-2 text-base font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t.common.cancel}</button>
        )}
      </div>
    </div>
  );
}

function Rows({ list, meId, busyId, onToggle }: { list: AthleteRow[]; meId: string; busyId?: string | null | undefined; onToggle: (a: AthleteRow) => void }) {
  const { t } = useAppLang();
  return (
    <ul className="divide-y rounded-3xl border px-4">
      {list.map((a) => (
        <li key={a.userId} className="flex items-center gap-3 py-3">
          <Link to="/app/athletes/$userId" params={{ userId: a.userId }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium" aria-hidden>{initials(a.username)}</span>
            <span className="min-w-0">
              <span className="block truncate text-[1.0625rem] font-medium">{a.username}</span>
              <span className="block truncate text-xs text-muted-foreground">{[a.bib && `#${a.bib}`, a.league && t.leagues[a.league], a.discipline && t.disc[a.discipline], a.city].filter(Boolean).join(" · ")}</span>
            </span>
          </Link>
          {a.userId !== meId && <FollowButton on={a.following} busy={busyId === a.userId} name={a.username} onClick={() => onToggle(a)} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * Followers and following (Figma B6), with the athlete search on top. A list that is undefined has not been read yet:
 * a spinner, or the error with `retry` when reading it failed. Never "nobody yet" for a list that was not read.
 * `followError`: the last follow or unfollow did not go through ("refused" = the athlete doesn't accept new followers, "tooMany" = the daily limit of «segui»).
 */
export function AthletesScreen({ meId, followers, following, tab, onTab, query, onQuery, results, retry, busyId, followError, onToggle }: {
  meId: string; followers: AthleteRow[] | undefined; following: AthleteRow[] | undefined; tab: Tab; onTab: (t: Tab) => void;
  query: string; onQuery: (q: string) => void; results: AthleteRow[] | undefined; retry?: { run: () => void; busy: boolean } | undefined;
  busyId?: string | null | undefined; followError?: FollowError | null | undefined; onToggle: (a: AthleteRow) => void;
}) {
  const { t } = useAppLang();
  const searching = query.trim().length > 0;
  const list = searching ? results : tab === "followers" ? followers : following;
  const count = (rows: AthleteRow[] | undefined, label: string) => (rows ? `${rows.length} ${label}` : label);
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.soc.title} to="/app" />
      <div className="space-y-4 px-4 pb-8 pt-2">
        {!searching && <Segmented label={t.soc.title} value={tab} onChange={onTab} options={[{ value: "followers", label: count(followers, t.soc.followers) }, { value: "following", label: count(following, t.soc.following) }]} />}
        <AthleteSearch value={query} onChange={onQuery} placeholder={t.soc.search} />
        {followError && <Notice tone="error">{followError === "refused" ? t.soc.notAccepting : followError === "tooMany" ? t.persone31.tooManyFollows : t.soc.actionError}</Notice>}
        {!list ? (retry ? (
          <div className="space-y-3"><Notice tone="error">{t.common.networkError}</Notice><PrimaryButton variant="outline" loading={retry.busy} onClick={retry.run}>{t.common.retry}</PrimaryButton></div>
        ) : <div role="status" className="flex justify-center py-10"><Loader2 className="size-7 animate-spin text-muted-foreground" aria-hidden /><span className="sr-only">{t.common.loading}</span></div>)
          : searching ? (
            <>
              <p className="px-4 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{list.length === 1 ? t.soc.count1 : fmt(t.soc.countN, { n: list.length })}</p>
              {list.length > 0 && <Rows list={list} meId={meId} busyId={busyId} onToggle={onToggle} />}
            </>
          ) : list.length > 0 ? <Rows list={list} meId={meId} busyId={busyId} onToggle={onToggle} />
            : <p className="px-6 py-10 text-center text-muted-foreground">{tab === "followers" ? t.soc.noFollowers : t.soc.noFollowing}</p>}
      </div>
    </main>
  );
}
