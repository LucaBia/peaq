import { useEffect, useRef } from "react";
import { Wordmark } from "@/components/peaq/core";
import { useAppLang } from "@/lib/app/i18n";
import { LeagueBars } from "../ui";

/**
 * «Che la salita abbia inizio!» (Figma A14): the last screen of the sign-up, with no button, like the splash. It goes
 * on to the app by itself after a moment; a tap goes there at once.
 */
export function ClosingStep({ onDone }: { onDone: () => void }) {
  const { t } = useAppLang();
  // Once only: the tap and the timer must not both open the app (the second would lose the page asked for before login).
  const gone = useRef(false);
  const go = useRef(() => {}); go.current = () => { if (!gone.current) { gone.current = true; onDone(); } };
  useEffect(() => { const id = setTimeout(() => go.current(), 2400); return () => clearTimeout(id); }, []);
  return (
    <main onClick={() => go.current()} className="flex flex-1 flex-col items-center justify-center gap-7 px-6 pb-16 text-center">
      <Wordmark className="h-10 w-auto animate-in zoom-in-95 fade-in duration-500 motion-reduce:animate-none" />
      <LeagueBars />
      <h1 className="whitespace-pre-line text-[clamp(2.25rem,10vw,2.75rem)] font-bold leading-[1.12] tracking-tight animate-in fade-in slide-in-from-bottom-2 fill-mode-both delay-300 duration-700 motion-reduce:animate-none">{t.ob.closing.title}</h1>
    </main>
  );
}
