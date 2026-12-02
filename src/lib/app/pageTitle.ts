import { useEffect } from "react";
import { appDict, useAppLang, type AppDict } from "./i18n";

type TitleKey = keyof AppDict["titles"];
/** Every tab title, in both languages, → its key in the "titles" block of the app dictionary. */
const KEYS = new Map<string, TitleKey>(Object.values(appDict).flatMap((d) => Object.entries(d.titles).map(([k, v]) => [v, k as TitleKey] as const)));

/**
 * Tab title in the language the athlete chose. Routes write their title in Italian in head(), taken from appDict.it.titles
 * (first load and links shared in chats, before the language is known); this hook swaps it for the same title in the
 * chosen language: on mount, when the language changes and each time the router rewrites <title> (navigation).
 * A title that isn't in the "titles" block is left as it is. Mounted once in the _authenticated layout and on the login pages.
 */
export function usePageTitle() {
  const { lang } = useAppLang();
  useEffect(() => {
    const apply = () => {
      const key = KEYS.get(document.title);
      const next = key && appDict[lang].titles[key];
      if (next && next !== document.title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [lang]);
}
