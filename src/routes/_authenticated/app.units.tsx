import { createFileRoute } from "@tanstack/react-router";
import { UnitsScreen } from "@/components/app/Settings";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/units")({
  head: () => ({ meta: [{ title: appDict.it.titles.units }, { name: "robots", content: "noindex" }] }),
  component: UnitsScreen,
});
