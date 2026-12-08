import { useAppLang } from "@/lib/app/i18n";
import { BackHeader } from "./ui";

const sectionCls = "rounded-3xl border p-5";
const labelCls = "text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

/**
 * The general PEAQ rules (`/app/rules`, docs/sql/30), written from docs/01-prodotto-e-regole.md in short sentences, and
 * the rules of the pilot relay as a section of their own. The rules of a single race are on its page and in its briefing.
 */
export function GeneralRulesScreen() {
  const { t } = useAppLang();
  const r = t.gare30.regolamento;
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={r.title} onBack={() => window.history.back()} />
      <p className="px-5 text-[0.9375rem] text-muted-foreground">{r.sub}</p>
      <div className="space-y-2.5 px-4 pb-4 pt-4">
        {r.sections.map((x) => <section key={x.t} className={sectionCls}><h2 className="text-[1.0625rem] font-semibold">{x.t}</h2><p className="mt-1 text-[0.9375rem] text-muted-foreground">{x.d}</p></section>)}
      </div>
      <section aria-labelledby="rules-pilot" className="space-y-2.5 px-4 pb-8 pt-2">
        <h2 id="rules-pilot" className="px-1 text-xl font-bold tracking-tight">{r.pilotTitle}</h2>
        <p className={`${labelCls} px-1`}>{t.pilot.title} · {t.pilot.when}</p>
        {t.pilot.rules.map((x) => <section key={x.t} className={sectionCls}><h3 className="text-[1.0625rem] font-semibold">{x.t}</h3><p className="mt-1 text-[0.9375rem] text-muted-foreground">{x.d}</p></section>)}
      </section>
    </main>
  );
}
