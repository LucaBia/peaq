import { useEffect } from "react";
import { appDict, useAppLang, type AppDict, type AppLang } from "./i18n";

/**
 * The tab titles of one language, by key: the "titles" block, plus those the clubs, the club outings and the challenges
 * keep in their own blocks (their routes take them from there).
 */
const titlesOf = (d: AppDict): Record<string, string> => ({
  ...d.titles,
  ...Object.fromEntries(Object.entries(d.club.titles).map(([k, v]) => [`club.${k}`, v])),
  ...Object.fromEntries(Object.entries(d.outing.titles).map(([k, v]) => [`outing.${k}`, v])),
  ...Object.fromEntries(Object.entries(d.sfide.titles).map(([k, v]) => [`sfide.${k}`, v])),
});
const TITLES: Record<AppLang, Record<string, string>> = { it: titlesOf(appDict.it), en: titlesOf(appDict.en) };
/** Every tab title, in both languages, → its key. When two keys share a title, the last one wins (same text anyway). */
const KEYS = new Map<string, string>(Object.values(TITLES).flatMap((d) => Object.entries(d).map(([k, v]) => [v, k] as const)));

/**
 * Tab title in the language the athlete chose (decided on 2 Dec 2026: titles in Italian and English). Routes write
 * their title in Italian in head(), taken from appDict.it (first load and links shared in chats, before the language is
 * known); this hook swaps it for the same title in the chosen language: on mount, when the language changes and each
 * time the router rewrites <title> (navigation). A title that isn't one of TITLES is left as it is (the landing sets its
 * own). Mounted once for the whole site by <PageTitle /> in routes/__root.tsx.
 */
export function usePageTitle() {
  const { lang } = useAppLang();
  useEffect(() => {
    const apply = () => {
      const key = KEYS.get(document.title);
      const next = key && TITLES[lang][key];
      if (next && next !== document.title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [lang]);
}

/** usePageTitle for every page of the site: inside the language provider of the root. */
export function PageTitle() {
  usePageTitle();
  return null;
}
