/**
 * The route of a race, drawn on Komoot (docs/sql/14-percorso-komoot.sql). The admin pastes the link of a Komoot tour;
 * the race page shows Komoot's own embedded map and a link to open the tour in Komoot. Only tours: the same shape the
 * database accepts (https, komoot.com or komoot.de, an optional language like it-it, tour/<number>).
 */
const TOUR = /^https:\/\/(www\.)?komoot\.(com|de)\/([a-z]{2}-[a-z]{2}\/)?tour\/(\d+)([/?#].*)?$/;
/** Komoot's share button can give «it-IT»: the language goes to lowercase, the form the database accepts. */
export const normalizeKomootLink = (link: string) => link.trim().replace(/^(https:\/\/(?:www\.)?komoot\.(?:com|de)\/)([a-z]{2}-[a-z]{2})\//i, (_, host: string, lang: string) => `${host}${lang.toLowerCase()}/`);

export type KomootTour = { id: string; shareToken: string | null };

/** The tour in a Komoot link, or null when the link is not a Komoot tour. Spaces around the link are ignored. */
export function komootTour(link: string | null | undefined): KomootTour | null {
  const v = normalizeKomootLink(link ?? "");
  if (v.length > 500) return null;
  const m = TOUR.exec(v);
  if (!m) return null;
  let shareToken: string | null = null;
  try { shareToken = new URL(v).searchParams.get("share_token"); } catch { return null; }
  return { id: m[4]!, shareToken: shareToken && /^[A-Za-z0-9_-]{1,100}$/.test(shareToken) ? shareToken : null };
}

const token = (t: KomootTour) => (t.shareToken ? `share_token=${t.shareToken}` : "");
/** Komoot's embedded map of the tour, with the height profile. A tour shared by link keeps its share token. */
export const komootEmbedUrl = (t: KomootTour) => `https://www.komoot.com/tour/${t.id}/embed?${[token(t), "profile=1"].filter(Boolean).join("&")}`;
/** The tour on Komoot, to open in a new tab or in the Komoot app. */
export const komootTourUrl = (t: KomootTour) => `https://www.komoot.com/tour/${t.id}${t.shareToken ? `?${token(t)}` : ""}`;
