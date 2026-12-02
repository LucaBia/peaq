import { createFileRoute } from "@tanstack/react-router";
import { RulesScreen } from "@/components/app/Settings";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/rules")({
  head: () => ({ meta: [{ title: appDict.it.titles.rules }, { name: "robots", content: "noindex" }] }),
  component: RulesScreen,
});
