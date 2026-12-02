import { createFileRoute } from "@tanstack/react-router";
import { RatingGuide } from "@/components/app/Guides";
import { appDict } from "@/lib/app/i18n";

export const Route = createFileRoute("/_authenticated/app/rating")({
  head: () => ({ meta: [{ title: appDict.it.titles.rating }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  return <RatingGuide />;
}
