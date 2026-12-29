/**
 * PEAQ's own profiles on social networks, for the «Community» row of the lobby briefing (Figma D1). One place for all
 * of them: an empty address hides its button, and with all three empty the row is not shown.
 * Given by Giovanni on 8 December 2026; the Strava address (club or profile) is still to be checked.
 */
export const PEAQ_SOCIAL = {
  instagram: "https://www.instagram.com/peaqrace",
  tiktok: "https://www.tiktok.com/@peaqrace",
  strava: "https://www.strava.com/clubs/peaqrace",
} as const satisfies Record<string, string>;
export type SocialNetwork = keyof typeof PEAQ_SOCIAL;

/** The profiles to show, in the order of Figma, leaving out an empty or non-https address. */
export function socialLinks(all: Record<SocialNetwork, string> = PEAQ_SOCIAL): { network: SocialNetwork; url: string }[] {
  return (["instagram", "tiktok", "strava"] as const).map((network) => ({ network, url: all[network].trim() })).filter((l) => /^https:\/\/\S+$/.test(l.url));
}
