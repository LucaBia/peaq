import { useRef, useState, type CSSProperties } from "react";
import { CalendarDays, Lock, Minus, Plus, Trophy } from "lucide-react";
import { Crest, Peaks, clubGradient } from "@/components/app/Clubs";
import { CLUB_COLORS, clubHex, type ClubColor } from "@/lib/app/clubs";
import { appDict, fmt } from "@/lib/app/i18n";
import { LEAGUES } from "@/lib/app/rating";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { eyebrowCls, Heading, useReveal, wrap } from "./core";

/** From how many members a club enters the city rankings (docs/01, «Club»). */
const MIN_MEMBERS = 3;
const MAX_MEMBERS = 8;
/** The initials of the sample members: the first is the visitor, the captain. */
const PEOPLE = ["EB", "MT", "SM", "LF", "GN", "IR", "DC"];
type Tab = "board" | "events" | "rank";

/** A light wash of the club colour, for the panel and the chips. */
const wash = (color: ClubColor, pct: number): CSSProperties => ({ background: `color-mix(in oklab, ${clubHex(color)} ${pct}%, white)` });

/**
 * «Club e amici»: a club to try (name, colour and members change it live; nothing is saved) and, beside it, what a club
 * has: board, outings and rankings, drawn with the visitor's club. The previous section, with «Invita un amico», is set
 * aside in CommunityInvite.tsx.
 */
export function Community() {
  const ref = useRef<HTMLElement>(null);
  const { t, lang } = useLang();
  const c = t.community;
  const m = c.maker;
  const colorNames = appDict[lang].club.colors;
  const [name, setName] = useState("");
  const [color, setColor] = useState<ClubColor>("teal");
  const [members, setMembers] = useState(1);
  const [tab, setTab] = useState<Tab>("board");
  useReveal(ref);

  const shown = name.trim() || m.namePh;
  const ranked = members >= MIN_MEMBERS;
  // A sample position among the sample clubs of the city: more members, higher up. Only a picture.
  const rank = members >= 6 ? 1 : members === 5 ? 2 : members === 4 ? 3 : 4;
  const missing = MIN_MEMBERS - members;
  const status = ranked ? fmt(m.ranked, { r: rank }) : missing === 1 ? m.missing1 : fmt(m.missingN, { n: missing });
  // The sample clubs never take the visitor's colour, so their club stands out.
  const palette = (["green", "purple", "wine", "blue"] as const).filter((k) => k !== color);
  const others = c.clubs.map((n, i) => ({ name: n, color: palette[i]! as ClubColor }));
  const table = ranked ? [...others.slice(0, rank - 1), { name: shown, color, you: true }, ...others.slice(rank - 1)] : others;

  const tabBtn = (id: Tab) => (
    <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id}
      className={cn("min-h-tap flex-1 rounded-full px-3 text-body font-medium transition-colors", tab === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
      {c.tabs[id].t}
    </button>
  );

  return (
    <section id="club" ref={ref} className="py-20 md:py-28">
      <div className={wrap}>
        <Heading eyebrow={c.eyebrow} title={c.title} sub={c.sub} />
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          {/* The club to try. */}
          <article data-reveal className="min-w-0 rounded-sheet bg-muted p-5 sm:p-7">
            <p className={`${eyebrowCls} text-muted-foreground`}>{m.title}</p>
            <div className="relative mt-4 flex aspect-[16/10] flex-col sm:aspect-[5/2] lg:aspect-[16/10] justify-between overflow-hidden rounded-card p-5 shadow-raised transition-[background] duration-500 sm:p-6" style={clubGradient(color)}>
              <Peaks className="h-28" />
              <div className="relative flex min-w-0 items-center gap-3">
                <Crest name={shown} color={color} invert className="size-14 text-lead" />
                <div className="min-w-0">
                  <p className="truncate text-section-title font-semibold">{shown}</p>
                  <p className="text-body-sm text-white/85">{m.city} · {m.run} · {members === 1 ? m.member1 : fmt(m.memberN, { n: members })}</p>
                </div>
              </div>
              <div className="relative flex flex-wrap items-end justify-between gap-3">
                <div className="flex -space-x-2.5" aria-hidden>
                  {Array.from({ length: members }, (_, i) => {
                    const l = LEAGUES[(i + 1) % LEAGUES.length]!;
                    return <span key={i} className="grid size-10 place-items-center rounded-full border-[3px] text-note font-semibold animate-in zoom-in-50 duration-300"
                      style={{ borderColor: clubHex(color), background: i === 0 ? "#fff" : `var(--league-${l})`, color: i === 0 ? clubHex(color) : l === "cresta" || l === "peaq" ? "#fff" : "#000" }}>{i === 0 ? c.tabs.rank.you : PEOPLE[i - 1]}</span>;
                  })}
                </div>
                <p aria-live="polite" className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-body-sm font-medium", ranked ? "bg-white text-black" : "bg-black/30 text-white")}>
                  {ranked && <Trophy className="size-4" style={{ color: clubHex(color) }} aria-hidden />}{status}
                </p>
              </div>
            </div>

            <label className="mt-5 block">
              <span className="sr-only">{m.name}</span>
              <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={m.name} spellCheck={false}
                className="h-button w-full rounded-full border-[1.5px] bg-background px-5 outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground" />
            </label>
            {/* On a phone the seven colours share the row (each still 44 pt tall); from sm they keep their size. */}
            <div role="group" aria-label={m.color} className="-mx-2 mt-3 grid w-[calc(100%+1rem)] grid-cols-7 sm:mx-0 sm:flex sm:w-auto sm:gap-0.5">
                {CLUB_COLORS.map((k) => (
                  <button key={k} type="button" onClick={() => setColor(k)} aria-pressed={color === k} aria-label={colorNames[k]} title={colorNames[k]}
                    className="grid h-11 w-full place-items-center rounded-full sm:w-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <span className={cn("size-8 rounded-full transition-transform duration-200 hover:scale-110", color === k && "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-muted")} style={{ background: clubHex(k) }} />
                  </button>
                ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-body text-muted-strong" aria-hidden>{m.members}</span>
              <div role="group" aria-label={m.members} className="flex items-center gap-1 rounded-full border-[1.5px] bg-background p-0.5">
                <button type="button" onClick={() => setMembers((n) => Math.max(1, n - 1))} disabled={members <= 1} aria-label={m.less} className="grid size-11 place-items-center rounded-full transition-colors hover:bg-muted disabled:opacity-35"><Minus className="size-4" aria-hidden /></button>
                <span className="min-w-6 text-center font-semibold tabular-nums">{members}</span>
                <button type="button" onClick={() => setMembers((n) => Math.min(MAX_MEMBERS, n + 1))} disabled={members >= MAX_MEMBERS} aria-label={m.more} className="grid size-11 place-items-center rounded-full transition-colors hover:bg-muted disabled:opacity-35"><Plus className="size-4" aria-hidden /></button>
              </div>
            </div>
            <p className="mt-4 text-body-sm text-muted-foreground">{m.captain}. {m.note}</p>
          </article>

          {/* What a club has, with the visitor's club. */}
          <article data-reveal="0.1" className="flex min-w-0 flex-col rounded-sheet p-5 transition-[background] duration-500 sm:p-7" style={wash(color, 9)}>
            <div role="group" aria-label={c.tabsLabel} className="flex gap-1 rounded-full bg-background p-1 shadow-raised">{(["board", "events", "rank"] as const).map(tabBtn)}</div>
            <p className="mt-5 text-card-title text-muted-strong">{c.tabs[tab].d}</p>
            <div key={tab} className="mt-5 flex-1 space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
              {tab === "board" && (
                <>
                  <div className="rounded-card bg-background p-4 shadow-raised">
                    <div className="flex items-center gap-3">
                      <Crest name={shown} color={color} className="size-10 text-body-sm" />
                      <div className="min-w-0"><p className="truncate font-semibold">{shown}</p><p className="text-body-sm text-muted-foreground">{c.tabs.board.postBy}</p></div>
                    </div>
                    <p className="mt-3 text-card-title">{c.tabs.board.post}</p>
                  </div>
                  <div className="flex items-center gap-3 rounded-card bg-background p-4 shadow-raised">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full" style={wash(color, 16)}><Trophy className="size-5" style={{ color: clubHex(color) }} aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{c.tabs.board.recap}</p>
                      <p className="text-body-sm font-semibold" style={{ color: clubHex(color) }}>{c.tabs.board.recapPts}</p>
                    </div>
                  </div>
                </>
              )}
              {tab === "events" && (
                <div className="rounded-card bg-background p-4 shadow-raised">
                  <div className="flex items-start gap-3">
                    <span className="grid size-12 shrink-0 place-items-center rounded-box text-white" style={{ background: clubHex(color) }}><CalendarDays className="size-6" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-card-title font-semibold">{c.tabs.events.outing}</p>
                      <p className="text-body-sm text-muted-foreground">{c.tabs.events.when}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex -space-x-2" aria-hidden>{PEOPLE.slice(0, 4).map((p, i) => <span key={p} className="grid size-8 place-items-center rounded-full border-2 border-background text-label font-semibold" style={{ background: `var(--league-${LEAGUES[i + 1]})`, color: LEAGUES[i + 1] === "cresta" ? "#fff" : "#000" }}>{p}</span>)}</span>
                      <span className="text-body-sm font-medium">{c.tabs.events.going}</span>
                    </div>
                    <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-body-sm font-medium" style={wash(color, 14)}><Lock className="size-3.5" aria-hidden />{c.tabs.events.members}</span>
                  </div>
                </div>
              )}
              {tab === "rank" && (
                <>
                  <ol className="overflow-hidden rounded-card bg-background shadow-raised">
                    {table.map((row, i) => {
                      const you = "you" in row;
                      return (
                        <li key={row.name + i} className={cn("flex min-h-row items-center gap-3 px-4", i > 0 && "border-t")} style={you ? wash(color, 12) : undefined}>
                          <span className="w-6 text-center font-semibold tabular-nums">{i + 1}</span>
                          <Crest name={row.name} color={row.color} className="size-9 text-note" />
                          <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                          {you && <span className="rounded-full px-2.5 py-0.5 text-note font-semibold text-white" style={{ background: clubHex(color) }}>{c.tabs.rank.you}</span>}
                        </li>
                      );
                    })}
                  </ol>
                  {!ranked && (
                    <p className="flex items-center gap-3 rounded-card border border-dashed bg-background/60 px-4 py-3 text-body-sm text-muted-strong">
                      <Crest name={shown} color={color} className="size-9 text-note" />{c.tabs.rank.under}
                    </p>
                  )}
                </>
              )}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
