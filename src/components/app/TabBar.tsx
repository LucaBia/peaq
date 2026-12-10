import { Link } from "@tanstack/react-router";
import { CLUBS_OPEN } from "@/lib/app/clubs";
import { useAppLang } from "@/lib/app/i18n";
import { appTabs, currentTab, type AppTab } from "@/lib/app/tabs";
import { cn } from "@/lib/utils";

/**
 * The tab bar of Figma (e.g. B4.7 – Unità): white with the top corners rounded and a soft shadow, the names at 18 px,
 * the lit one black with a short line under it. Four tabs: Profilo · Eventi · Classifiche · Club (the last one only
 * while the clubs are open). On its own page the router marks the tab aria-current="page"; on a page opened from it
 * (settings, a race, a club…) the tab says "true": current section.
 *
 * Each tab is as wide as its name plus an equal share of the free space, not a quarter of the bar: «Classifiche» is
 * more than twice «Club», and on a 320 px phone four equal columns (76 px) would cut it. With Kanit at 18 px the four
 * names take about 231 px of the 312 available at 320 px (229 px in English), so they stay on one line with about
 * 20 px between them; every tab is at least 44 px wide and 48 px high.
 */
export function TabBar({ path, clubsOpen = CLUBS_OPEN }: { path: string; clubsOpen?: boolean }) {
  const { t } = useAppLang();
  const labels: Record<AppTab, string> = { "/app": t.app.tabs.profile, "/app/events": t.app.tabs.events, "/app/rankings": t.app.tabs.rankings, "/app/club": t.app.tabs.clubs };
  const current = currentTab(path, clubsOpen);
  return (
    <nav aria-label={t.app.tabsNav} className="pb-safe sticky bottom-0 z-30 flex rounded-t-[2rem] bg-background px-1 pt-3 shadow-[0_-2px_12px_rgb(0_0_0/0.12)]">
      {appTabs(clubsOpen).map((to) => (
        <Link key={to} to={to} activeOptions={{ exact: true }} aria-current={to === current ? "true" : undefined}
          className={cn("flex min-h-12 min-w-11 flex-auto flex-col items-center justify-center gap-[3px] whitespace-nowrap rounded-2xl text-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", to === current ? "font-normal text-foreground" : "text-muted-foreground")}>
          {labels[to]}<span aria-hidden className={cn("h-1 w-5 rounded-full", to === current ? "bg-foreground" : "bg-transparent")} />
        </Link>
      ))}
    </nav>
  );
}
