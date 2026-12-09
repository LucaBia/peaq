import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { appDict } from "@/lib/app/i18n";
import { LEAGUES } from "@/lib/app/rating";
import { useLang } from "@/lib/i18n";

/** The six leagues running across a black band, with a Pause / Resume button (it moves on its own for more than 5 seconds). */
export function Marquee() {
  const { lang, t } = useLang();
  const [paused, setPaused] = useState(false);
  const row = [...LEAGUES, ...LEAGUES, ...LEAGUES, ...LEAGUES];
  const label = paused ? t.marquee.play : t.marquee.pause;
  return (
    <div className="relative z-10 overflow-hidden bg-foreground py-4 text-background">
      <div className="flex w-max animate-marquee" style={{ animationPlayState: paused ? "paused" : "running" }} aria-hidden>
        {row.map((l, i) => (
          <span key={i} className="font-display flex items-center gap-10 pr-10 text-3xl uppercase md:text-5xl">{appDict[lang].leagues[l]}<span className="size-3 rounded-full md:size-4" style={{ background: `var(--league-${l})` }} /></span>
        ))}
      </div>
      {/* With «reduce motion» the band doesn't move (styles.css): a Pause button would do nothing, so it isn't shown. */}
      <button type="button" onClick={() => setPaused(p => !p)} aria-label={`${t.marquee.label}: ${label}`} title={label}
        className="absolute right-3 top-1/2 flex size-11 motion-reduce:hidden -translate-y-1/2 items-center justify-center rounded-full bg-foreground/80 text-background ring-1 ring-background/60 hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">
        {paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}
      </button>
    </div>
  );
}
