import { createFileRoute } from "@tanstack/react-router";
import { LanguageScreen } from "@/components/app/Settings";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/language")({
  head: () => ({ meta: [{ title: appDict.it.titles.language }, { name: "robots", content: "noindex" }] }),
  component: LanguageScreen,
});
