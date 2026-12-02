import { createFileRoute } from "@tanstack/react-router";
import { FaqScreen } from "@/components/app/Settings";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/faq")({
  head: () => ({ meta: [{ title: appDict.it.titles.faq }, { name: "robots", content: "noindex" }] }),
  component: FaqScreen,
});
