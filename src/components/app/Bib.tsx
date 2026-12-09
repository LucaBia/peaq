import { Wordmark } from "@/components/peaq/core";
import { leagueColorVar, leagueInk, type League } from "@/lib/app/rating";
import { useAppLang } from "@/lib/app/i18n";
import { cn } from "@/lib/utils";

/** Visual variants are cosmetic only; the number is never editable here. */
export const BIB_VARIANTS = { classic: { paper: "#ffffff", ink: "#000000" } } as const;
export type BibVariant = keyof typeof BIB_VARIANTS;

type Pt = [number, number];
/**
 * The band of each league as in Figma («Fascia lega», drawn on a 400 × 260 bib): two layers, a light one (28% of the
 * colour) and a full one 14 units lower, with a different shape per league: low for Valle and Collina (Valle has no
 * frame in Figma: same as Collina), taller for Cresta and Vetta, tallest for PEAQ. `top` is the y of the zero point of
 * the shape for the light and the full layer. `minTop` keeps the highest point of each layer under the number (Figma
 * lets PEAQ and Vetta reach it; here the band never covers the digits or the name).
 */
const BAND_SHAPES: Record<League, { pts: Pt[]; top: [number, number] }> = {
  valle: { pts: [[0, 16.1], [96.5, 4.3], [142.5, 11.8], [210, 0], [400, 12.5]], top: [176, 190] },
  collina: { pts: [[0, 16.1], [96.5, 4.3], [142.5, 11.8], [210, 0], [400, 12.5]], top: [176, 190] },
  passo: { pts: [[0, 13.9], [89.1, 28.7], [150.6, 10.1], [175.2, 16.4], [253, 0], [400, 21.9]], top: [163, 177] },
  cresta: { pts: [[0, 38.4], [93.6, 43.7], [144.8, 20.9], [177.2, 26.2], [244.8, 0], [320, 25.3], [400, 35.8]], top: [148, 162] },
  vetta: { pts: [[0, 62.1], [64.4, 33.6], [97.2, 46], [173.6, 12.4], [212, 26.1], [280, 0], [400, 54.6]], top: [130, 144] },
  peaq: { pts: [[0, 77.6], [77.7, 35.8], [128.7, 58.3], [164.5, 59.7], [264, 0], [400, 85.1]], top: [106.7, 121.1] },
};
const BAND_MIN_TOP: [number, number] = [130, 142];
const bandPath = (league: League, layer: 0 | 1) => {
  const { pts, top } = BAND_SHAPES[league];
  const y0 = Math.max(top[layer], BAND_MIN_TOP[layer]);
  return `M${pts.map(([x, y]) => `${x} ${(y0 + y).toFixed(1)}`).join(" L")} L400 260 L0 260Z`;
};

/**
 * The bib as in Figma A12: white card, logo and league on top, the number in the middle and the name on a band in
 * the league colour (two layers, shape by league). Every size follows the card's width (cqw), so it reads the same at any size.
 */
export function Bib({ number, username, discipline, league, variant = "classic", className, animate }: {
  number: number; username: string; discipline: "run" | "bike" | "both"; league: League; variant?: string; className?: string; animate?: boolean;
}) {
  const { t } = useAppLang();
  const v = BIB_VARIANTS[(variant as BibVariant) in BIB_VARIANTS ? (variant as BibVariant) : "classic"];
  const band = leagueColorVar(league), ink = leagueInk(league);
  return (
    <div className={cn("w-full [container-type:inline-size]", animate && "animate-in zoom-in-90 fade-in duration-700", className)}>
      <div className="relative aspect-[400/260] overflow-hidden rounded-[7cqw] border-[1.5px] shadow-[0_20px_44px_-22px_rgb(0_0_0/0.4)]" style={{ background: v.paper, color: v.ink }}
        role="img" aria-label={`PEAQ ${number} — ${username} — ${t.disc[discipline]} — ${t.leagues[league]}`}>
        <svg viewBox="0 0 400 260" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          <path d={bandPath(league, 0)} fill={band} fillOpacity={0.28} />
          <path d={bandPath(league, 1)} fill={band} />
        </svg>
        <div className="absolute inset-x-[5cqw] top-[4.5cqw] flex items-center justify-between gap-[3cqw]">
          <Wordmark className="h-[7cqw] w-auto" />
          {/* On a small bib (tutorial) only the league, so the text never goes under 11px. */}
          <span className="whitespace-nowrap rounded-full px-[3cqw] py-[1.3cqw] text-[max(0.6875rem,3.25cqw)] font-semibold uppercase leading-none tracking-[0.08em]" style={{ background: band, color: ink }}>{t.leagues[league]}<span className="hidden @[20rem]:inline"> · {t.disc[discipline]}</span></span>
        </div>
        <p className="font-display absolute inset-x-0 top-[13cqw] text-center leading-none" style={{ fontSize: number >= 1000 ? "22cqw" : "25cqw" }}>{number}</p>
        <p className="absolute inset-x-[5cqw] bottom-[4.5cqw] truncate text-[6.25cqw] font-semibold uppercase leading-none tracking-[0.02em]" style={{ color: ink }}>{username}</p>
      </div>
    </div>
  );
}
