import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { fmt, ordinal, useAppLang, type AppDict } from "@/lib/app/i18n";
import { RACE_TZ, type AppEvent } from "@/lib/app/events";
import { leagueColorVar } from "@/lib/app/rating";
import { clock, shareFileName, signed, type MyRaceResult, type RaceGroup } from "@/lib/app/results";
import { loadSharePhoto, renderShareCard, type ShareCard, type SharePhoto } from "@/lib/app/shareImage";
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
    big: r.place ? ordinal(r.place, lang) : "—",
    sub: group?.leagues.length ? fmt(t.res.inStart, { leagues: leaguesLabel(group.leagues, t) }) : t.res.inMyStart,
    stats: [
      ...(r.timeMs != null ? [{ value: clock(r.timeMs), label: t.res.time }] : []),
      ...(delta != null ? [{ value: signed(delta), label: t.res.ratingCol }] : []),
      { value: `+${r.xp}`, label: t.app.xp },
    ],
    footer: r.ratingAfter != null ? `${t.leagues[league]} · ${t.res.ratingCol} ${r.ratingAfter}` : t.leagues[league],
    pill: t.leagues[league], tagline: t.gara.share.tagline,
  };
}

type Variant = "bib" | "photo";

/**
 * "Condividi" (Figma E2): the image of my result, with my bib or on a photo I pick from the phone. The photo is read
 * and drawn here only: it is never uploaded. Where the phone can share a file the main button opens its own share
 * sheet (Instagram, WhatsApp…: a web page cannot open them directly); the image can always be saved from the link,
 * or by pressing and holding it where an in-app browser blocks downloads.
 */
export function RaceShareScreen({ card, title }: { card: ShareCard; /** The race, for the file name and the text sent with the image. */ title: string }) {
  const { t } = useAppLang();
  const ts = t.gara.share;
  const [variant, setVariant] = useState<Variant>("bib");
  const [photo, setPhoto] = useState<{ image: SharePhoto; preview: string; n: number } | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [img, setImg] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const key = JSON.stringify(card), name = shareFileName(title);
  const said = fmt(t.res.shareText, { result: `${card.big} ${card.sub}`, race: title });
  const drawn = variant === "photo" && photo ? photo : null;
  useEffect(() => {
    let off = false, url: string | null = null;
    setImg(null); setFailed(false);
    renderShareCard(JSON.parse(key) as ShareCard, drawn?.image)
      .then((blob) => { if (off) return; url = URL.createObjectURL(blob); setImg({ url, file: new File([blob], name, { type: "image/png" }) }); })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; if (url) URL.revokeObjectURL(url); };
  }, [key, name, attempt, drawn]);
  // The small preview of the photo lives as long as the photo.
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.preview); }, [photo]);

  async function pick(ev: ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setPhotoFailed(false);
    try {
      const image = await loadSharePhoto(file);
      setPhoto((old) => ({ image, preview: URL.createObjectURL(file), n: (old?.n ?? 0) + 1 }));
      setVariant("photo");
    } catch { setPhotoFailed(true); }
  }

  const canShare = !!img && typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [img.file] });
  async function share() {
    if (!img) return;
    setBlocked(false);
    // Closing the share sheet is not an error; anything else (an in-app browser that refuses) leaves the link and the hint.
    try { await navigator.share({ files: [img.file], title: said, text: said }); } catch (err) { if ((err as { name?: string } | null)?.name !== "AbortError") setBlocked(true); }
  }
  const link = "flex h-14 w-full items-center justify-center rounded-full text-lg font-semibold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const thumb = "flex size-[3.75rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[1.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const chosen = "border-[3px] border-primary";
  return (
    <main className="flex flex-1 flex-col animate-in fade-in duration-300">
      <BackHeader title={t.res.shareTitle} onBack={() => window.history.back()} />
      <div className="flex flex-1 flex-col gap-4 px-4 pb-8 pt-2">
        <div className="mx-auto w-[62%] max-w-64">
          {img ? <img src={img.url} alt={fmt(t.res.shareAlt, { text: said })} className="block aspect-[9/16] w-full rounded-3xl border-[1.5px] shadow-[0_20px_44px_-22px_rgb(0_0_0/0.4)]" />
            : <div className="flex aspect-[9/16] w-full flex-col items-center justify-center gap-3 rounded-3xl border-[1.5px] px-4 text-center text-sm text-muted-foreground" role="status">{!failed && <><Loader2 className="size-7 animate-spin" aria-hidden />{t.res.shareWait}</>}</div>}
        </div>

        {/* The versions: my bib, my photo (once picked), and the button that picks or changes the photo. */}
        <div className="space-y-2">
          <div role="group" aria-label={ts.pick} className="flex justify-center gap-3">
            <button type="button" aria-pressed={variant === "bib"} aria-label={ts.bib} onClick={() => setVariant("bib")} className={cn(thumb, variant === "bib" && chosen)}>
              <span aria-hidden className="h-5 w-9 rounded-md" style={{ background: leagueColorVar(card.bib.league) }} />
            </button>
            {photo && (
              <button type="button" aria-pressed={variant === "photo"} aria-label={ts.photo} onClick={() => setVariant("photo")} className={cn(thumb, variant === "photo" && chosen)}>
                <img src={photo.preview} alt="" className="size-full object-cover" />
              </button>
            )}
            <button type="button" onClick={() => picker.current?.click()} aria-label={photo ? ts.changePhoto : ts.addPhoto} title={photo ? ts.changePhoto : ts.addPhoto} className={cn(thumb, "border-dashed text-muted-foreground hover:bg-muted/50")}>
              <ImagePlus className="size-6" aria-hidden />
            </button>
            <input ref={picker} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden onChange={(ev) => void pick(ev)} />
          </div>
          <p className="text-center text-[0.8125rem] text-muted-foreground">{ts.pick}</p>
          {photo && <p className="text-center text-xs text-muted-foreground">{ts.photoNote}</p>}
          {photoFailed && <Notice tone="error">{ts.photoError}</Notice>}
        </div>

        {failed && <><Notice tone="error">{t.res.shareError}</Notice><PrimaryButton variant="outline" onClick={() => setAttempt((n) => n + 1)}>{t.common.retry}</PrimaryButton></>}
        {img && (
          <div className="mt-auto space-y-2">
            {blocked && <Notice>{t.res.saveHint}</Notice>}
            {canShare && <><PrimaryButton className="bg-foreground text-background" onClick={share}>{t.res.shareCta}</PrimaryButton><p className="text-center text-[0.8125rem] text-muted-foreground">{ts.apps}</p></>}
            <a href={img.url} download={name} className={cn(link, canShare ? "h-11 text-base text-primary underline-offset-4 hover:underline" : "bg-primary text-primary-foreground")}>{t.res.save}</a>
            {!blocked && <p className="px-2 text-center text-[0.8125rem] text-muted-foreground">{t.res.saveHint}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
