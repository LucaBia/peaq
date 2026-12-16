import { useState } from "react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CHALLENGES_OPEN } from "@/lib/app/challenges";
import { eventsService } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { ChallengeRulesSheet } from "./Challenges";
import { BackHeader, cardCls, labelCls as label, PrimaryButton, sectionTitleCls, pageCls, staggerCls } from "./ui";

const sectionCls = `${cardCls} p-5`;
const labelCls = `${label} text-muted-foreground`;

/** Coming from a signup (9 December): the rules of that race, if it has any, before the general ones. */
function ThisRaceRules({ raceId }: { raceId: string }) {
  const { t } = useAppLang();
  const race = useQuery({ queryKey: ["events", "published", raceId], queryFn: () => eventsService.getPublished(raceId) });
  if (!race.data?.raceRules) return null;
  return (
    <section aria-labelledby="rules-race" className={`${sectionCls} mx-4 mt-4`}>
      <h2 id="rules-race" className="text-card-title font-semibold">{t.gare30.rules.title}</h2>
      <p className={`${labelCls} mt-0.5`}>{race.data.title}</p>
      <p className="mt-2 whitespace-pre-line text-body text-muted-foreground">{race.data.raceRules}</p>
    </section>
  );
}

/** The challenge rules are long: here only their title and a button that opens them (16 December, only once challenges are on). */
function ChallengeRulesLink() {
  const { t } = useAppLang();
  const [open, setOpen] = useState(false);
  const r = t.sfide.rules;
  return (
    <section aria-labelledby="rules-challenges" className={`${sectionCls} mx-4 mb-4`}>
      <h2 id="rules-challenges" className="text-card-title font-semibold">{r.title}</h2>
      <p className="mt-1 text-body text-muted-foreground">{r.sub}</p>
      <div className="mt-2"><PrimaryButton variant="outline" onClick={() => setOpen(true)}>{t.sfide.home.rules}</PrimaryButton></div>
      <ChallengeRulesSheet open={open} onOpenChange={setOpen} />
    </section>
  );
}

/**
 * The general PEAQ rules (`/app/rules`, docs/sql/30), written from docs/01-prodotto-e-regole.md in short sentences, and
 * the rules of the pilot relay as a section of their own. The rules of a single race are on its page and in its briefing;
 * those of the challenges open from a button at the bottom.
 */
export function GeneralRulesScreen({ raceId }: { raceId?: string | undefined } = {}) {
  const { t } = useAppLang();
  const r = t.gare30.regolamento;

  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={r.title} onBack={() => window.history.back()} />
      <p className="px-5 text-body text-muted-foreground">{r.sub}</p>
      {raceId && <ThisRaceRules raceId={raceId} />}
      <div className={cn("space-y-4 px-page pb-4 pt-4", staggerCls)}>
        {r.sections.map((x) => <section key={x.t} className={sectionCls}><h2 className="text-card-title font-semibold">{x.t}</h2><p className="mt-1 text-body text-muted-foreground">{x.d}</p></section>)}
      </div>
      <section aria-labelledby="rules-pilot" className={pageCls}>
        <h2 id="rules-pilot" className={`${sectionTitleCls} px-1`}>{r.pilotTitle}</h2>
        <p className={`${labelCls} px-1`}>{t.pilot.title} · {t.pilot.when}</p>
        {t.pilot.rules.map((x) => <section key={x.t} className={sectionCls}><h3 className="text-card-title font-semibold">{x.t}</h3><p className="mt-1 text-body text-muted-foreground">{x.d}</p></section>)}
      </section>
      {CHALLENGES_OPEN && <ChallengeRulesLink />}
    </main>
  );
}
