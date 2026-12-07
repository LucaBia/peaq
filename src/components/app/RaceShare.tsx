import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { fmt, useAppLang, type AppDict } from "@/lib/app/i18n";
import { RACE_TZ, type AppEvent } from "@/lib/app/events";
import { clock, shareFileName, signed, type MyRaceResult, type RaceGroup } from "@/lib/app/results";
import { renderShareCard, type ShareCard } from "@/lib/app/shareImage";
import { cn } from "@/lib/utils";
import { leaguesLabel } from "./RaceRanking";
import { BackHeader, Notice, PrimaryButton } from "./ui";

/** What is written on the shared image, in the app's language: race and date, my bib, my place in my start, rating and XP. Never other athletes. */
export function shareCard(e: AppEvent, r: MyRaceResult, me: { bib: number | null; username: string }, group: RaceGroup | undefined, t: AppDict, lang: "it" | "en"): ShareCard {
  const league = r.leagueAfter ?? r.leagueBefore ?? "collina";
  const day = e.startsAt ? new Date(e.startsAt).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { timeZone: RACE_TZ, day: "numeric", month: "short", year: "numeric" }).replace(".", "") : null;
  const delta = r.rated && r.ratingBefore != null && r.ratingAfter != null ? r.ratingAfter - r.ratingBefore : null;
  return {
    header: [e.title, e.location, day].filter(Boolean).join(" · "),
    bib: { number: me.bib, username: me.username, league, label: `${t.leagues[league]} · ${t.disc[r.sport]}` },
    big: r.place ? `${r.place}°` : "—",
    sub: group?.leagues.length ? fmt(t.res.inStart, { leagues: leaguesLabel(group.leagues, t) }) : t.res.inMyStart,
    stats: [
      ...(r.timeMs != null ? [{ value: clock(r.timeMs), label: t.res.time }] : []),
      ...(delta != null ? [{ value: signed(delta), label: t.res.ratingCol }] : []),
      { value: `+${r.xp}`, label: t.app.xp },
    ],
    footer: r.ratingAfter != null ? `${t.leagues[league]} · ${t.res.ratingCol} ${r.ratingAfter}` : t.leagues[league],
  };
}

/**
 * "Condividi" (Figma E2): the image of my result, with my bib. Where the phone can share a file the button opens its own
 * share sheet (Instagram, WhatsApp…); the image can always be saved from the link, or by pressing and holding it where
 * an in-app browser blocks downloads.
 */
export function RaceShareScreen({ card, title }: { card: ShareCard; /** The race, for the file name and the text sent with the image. */ title: string }) {
  const { t } = useAppLang();
  const [img, setImg] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(card), name = shareFileName(title);
  const said = fmt(t.res.shareText, { result: `${card.big} ${card.sub}`, race: title });
  useEffect(() => {
    let off = false, url: string | null = null;
    setImg(null); setFailed(false);
    renderShareCard(JSON.parse(key) as ShareCard)
      .then((blob) => { if (off) return; url = URL.createObjectURL(blob); setImg({ url, file: new File([blob], name, { type: "image/png" }) }); })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; if (url) URL.revokeObjectURL(url); };
  }, [key, name, attempt]);

  const canShare = !!img && typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [img.file] });
  async function share() {
    if (!img) return;
    setBlocked(false);
    // Closing the share sheet is not an error; anything else (an in-app browser that refuses) leaves the link and the hint.
    try { await navigator.share({ files: [img.file], title: said, text: said }); } catch (err) { if ((err as { name?: string } | null)?.name !== "AbortError") setBlocked(true); }
  }
  const link = "flex h-14 w-full items-center justify-center rounded-full text-lg font-semibold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.res.shareTitle} onBack={() => window.history.back()} />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-8 pt-2">
        <div className="mx-auto w-[62%] max-w-64">
          {img ? <img src={img.url} alt={fmt(t.res.shareAlt, { text: said })} className="block aspect-[9/16] w-full rounded-3xl border-[1.5px] shadow-[0_20px_44px_-22px_rgb(0_0_0/0.4)]" />
            : <div className="flex aspect-[9/16] w-full flex-col items-center justify-center gap-3 rounded-3xl border-[1.5px] px-4 text-center text-sm text-muted-foreground" role="status">{!failed && <><Loader2 className="size-7 animate-spin" aria-hidden />{t.res.shareWait}</>}</div>}
        </div>
        {failed && <><Notice tone="error">{t.res.shareError}</Notice><PrimaryButton variant="outline" onClick={() => setAttempt((n) => n + 1)}>{t.common.retry}</PrimaryButton></>}
        {img && (
          <div className="mt-auto space-y-2">
            {blocked && <Notice>{t.res.saveHint}</Notice>}
            {canShare && <PrimaryButton onClick={share}>{t.res.shareCta}</PrimaryButton>}
            <a href={img.url} download={name} className={cn(link, canShare ? "border-[1.5px] border-foreground bg-background" : "bg-primary text-primary-foreground")}>{t.res.save}</a>
            {!blocked && <p className="px-2 text-center text-[0.8125rem] text-muted-foreground">{t.res.saveHint}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
