import { createFileRoute } from "@tanstack/react-router";
import { HelpScreen } from "@/components/app/Settings";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/help")({
  head: () => ({ meta: [{ title: appDict.it.titles.help }, { name: "robots", content: "noindex" }] }),
  component: HelpScreen,
});
