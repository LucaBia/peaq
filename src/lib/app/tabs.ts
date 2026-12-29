/**
 * The tabs of the bar at the bottom of the athlete app, in order: Profilo · Eventi · Classifiche · Club. «Club» is
 * there only while the clubs are open (`CLUBS_OPEN`).
 */
export const APP_TABS = ["/app", "/app/events", "/app/rankings", "/app/club"] as const;
export type AppTab = (typeof APP_TABS)[number];
export const appTabs = (clubsOpen: boolean): AppTab[] => APP_TABS.filter((t) => clubsOpen || t !== "/app/club");

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/**
 * The tab that is lit on a page of the app.
 * - «Eventi»: `/app/events`, every page of a race and every page of a challenge (`/app/challenges/…`).
 * - «Classifiche»: `/app/rankings` and `/app/clubs`, the ranking of the clubs (the second half of Rankings: Atleti | Club).
 * - «Club»: `/app/club` (the root of the tab: my club, or «Scopri i club»), its pages, and the pages of one club
 *   (`/app/clubs/<id>` and what opens from it, creating a club, an invite link).
 * - «Profilo»: everything else (settings, guides, athletes…), as in Figma.
 * Without the «Club» tab (clubs closed) its pages light «Classifiche», where the clubs were before.
 */
export function currentTab(pathname: string, clubsOpen: boolean): AppTab {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (under(path, "/app/events") || under(path, "/app/challenges")) return "/app/events";
  if (under(path, "/app/rankings") || path === "/app/clubs") return "/app/rankings";
  if (under(path, "/app/club") || path.startsWith("/app/clubs/")) return clubsOpen ? "/app/club" : "/app/rankings";
  return "/app";
}
