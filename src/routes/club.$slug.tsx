import { createFileRoute } from "@tanstack/react-router";
import { ClubWebPage } from "@/components/app/ClubWeb";
import { appDict } from "@/lib/app/i18n";

/** The public web page of a club (Figma W2): no login needed, numbers of the club only. */
export const Route = createFileRoute("/club/$slug")({
  head: () => ({ meta: [
    { title: appDict.it.club.titles.club }, { name: "description", content: appDict.it.club.titles.publicDesc },
    { property: "og:title", content: appDict.it.club.titles.club }, { property: "og:description", content: appDict.it.club.titles.publicDesc },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Page,
});

function Page() {
  const { slug } = Route.useParams();
  return <ClubWebPage slug={slug.toLowerCase()} />;
}
