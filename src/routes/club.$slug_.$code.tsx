import { createFileRoute } from "@tanstack/react-router";
import { ClubWebPage } from "@/components/app/ClubWeb";
import { isClubCode } from "@/lib/app/clubs";
import { appDict } from "@/lib/app/i18n";

/**
 * The invite link of a club for who has no app yet (Figma W3): /club/<slug>/<code>. The code is a piece of the path, not a
 * «?code=» value, because the router reads those as JSON. Not indexed: the address holds the invite code.
 */
export const Route = createFileRoute("/club/$slug_/$code")({
  head: () => ({ meta: [{ title: appDict.it.club.titles.club }, { name: "robots", content: "noindex" }] }),
  component: Page,
});

function Page() {
  const { slug, code } = Route.useParams();
  const c = code.toLowerCase();
  return <ClubWebPage slug={slug.toLowerCase()} code={isClubCode(c) ? c : null} />;
}
