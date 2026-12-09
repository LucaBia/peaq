import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { GeneralRulesScreen } from "@/components/app/Rules";
import { appDict } from "@/lib/app/i18n";

// The general PEAQ rules, with the pilot relay as one of its sections (docs/sql/30).
export const Route = createFileRoute("/_authenticated/app/rules")({
  head: () => ({ meta: [{ title: appDict.it.titles.rules }, { name: "robots", content: "noindex" }] }),
  validateSearch: z.object({ gara: z.string().uuid().optional().catch(undefined) }),
  component: RulesPage,
});

function RulesPage() {
  const { gara } = Route.useSearch();
  return <GeneralRulesScreen raceId={gara} />;
}
