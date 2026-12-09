import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, ChevronRight } from "lucide-react";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { photoCounts, photosService, type PhotoWithUrl, type RacePhoto } from "@/lib/app/photos";
import { cn } from "@/lib/utils";
import { Loading, Notice, Sheet } from "./ui";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * «Foto della gara · 48 foto · 6 con te · Vedi tutte ›» (Figma E1) nel risultato della gara. Si apre un foglio con la
 * galleria, prima le foto in cui ci sono io. Le foto le carica lo staff (docs/sql/42): finché il database non ha la
 * funzione, o se la gara non ha foto, o se non posso vederle, la scheda non compare e il risultato resta com'è.
 */
export function RacePhotosCard({ eventId, title }: { eventId: string; title: string }) {
  const { t } = useAppLang();
  const tp = t.res.photos;
  const [open, setOpen] = useState(false);
  const list = useQuery({ queryKey: ["race-photos", eventId], queryFn: () => photosService.list(eventId), retry: false });
  if (!list.data || list.data.length === 0) return null;
  const { total, mine } = photoCounts(list.data);
  const counts = [total === 1 ? tp.count1 : fmt(tp.count, { n: total }), mine > 0 ? (mine === 1 ? tp.withYou1 : fmt(tp.withYou, { n: mine })) : null].filter(Boolean).join(" · ");
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("flex min-h-11 w-full items-center gap-4 rounded-[1.75rem] border-[1.5px] p-5 text-left", ring)}>
        <Camera className="size-6 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-light text-muted-foreground">{tp.title}</span>
          <span className="block font-medium">{counts}</span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary">{tp.seeAll}<ChevronRight className="size-4" aria-hidden /></span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={tp.sheetTitle}>
        {open && <Gallery eventId={eventId} race={title} />}
      </Sheet>
    </>
  );
}

function Gallery({ eventId, race }: { eventId: string; race: string }) {
  const { t } = useAppLang();
  const tp = t.res.photos;
  const photos = useQuery({ queryKey: ["race-photos", eventId, "links"], queryFn: () => photosService.listWithUrls(eventId), staleTime: 30 * 60_000 });
  if (photos.isLoading) return <Loading />;
  if (photos.isError || !photos.data) return <div className="px-6 py-4"><Notice tone="error">{tp.loadError}</Notice></div>;
  const all = photos.data;
  // The database already puts mine first; the two groups keep that order and give the section a name.
  const mine = all.filter((p) => p.mine), rest = all.filter((p) => !p.mine);
  const grid = (list: PhotoWithUrl[], label: string) => (
    <section aria-label={label} className="px-4 pb-4">
      <h3 className="px-2 pb-2 text-base font-medium">{label}</h3>
      <ul className="grid grid-cols-2 gap-2">
        {list.map((p) => <li key={p.id}><Picture photo={p} index={all.indexOf(p) + 1} total={all.length} race={race} /></li>)}
      </ul>
    </section>
  );
  return (
    <div className="pt-2">
      {mine.length > 0 && grid(mine, tp.mineHeading)}
      {rest.length > 0 && grid(rest, mine.length > 0 ? tp.allHeading : tp.sheetTitle)}
    </div>
  );
}

function Picture({ photo, index, total, race }: { photo: RacePhoto & { url: string | null }; index: number; total: number; race: string }) {
  const { t } = useAppLang();
  const tp = t.res.photos;
  const alt = fmt(photo.mine ? tp.altMine : tp.alt, { n: index, total, race });
  return photo.url
    ? <img src={photo.url} alt={alt} loading="lazy" className="aspect-[4/3] w-full rounded-xl bg-muted object-cover" />
    : <div role="img" aria-label={alt} className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-muted p-2 text-center text-sm text-muted-foreground">{tp.noLink}</div>;
}
