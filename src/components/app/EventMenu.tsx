import { siteOrigin } from "@/lib/app/platform";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { AppEvent } from "@/lib/app/events";
import { fmt, useAppLang } from "@/lib/app/i18n";
import { komootTour, komootTourUrl } from "@/lib/app/komoot";
import { cn } from "@/lib/utils";
import { CalendarSheet } from "./AddToCalendar";
import { SUPPORT_EMAIL } from "./Settings";
import { Sheet } from "./ui";

const row = "flex min-h-row w-full flex-col justify-center border-b px-sheet py-2.5 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

function Item({ title, sub, danger }: { title: string; sub: string; danger?: boolean }): ReactNode {
  return <><span className={cn("text-card-title font-medium", danger && "text-destructive")}>{title}</span><span className="text-body-sm text-muted-foreground">{sub}</span></>;
}

/**
 * The "…" menu of a race (Figma «C – Menu evento»): share the link, add it to the calendar (only with a date: Google
 * Calendar or an .ics file for the iPhone, docs/sql/30), open the route in Komoot, report a problem by email and, for
 * who is signed up, cancel (the page opens its own cancel sheet).
 */
export function EventMenu({ event: e, open, onOpenChange, cancel }: {
  event: AppEvent; open: boolean; onOpenChange: (o: boolean) => void;
  /** Set when I can cancel my place from here. */
  /** `free`: a paid race, still before its cancel deadline (the sub line then says it is free until then). */
  cancel?: { label: string; onClick: () => void; free?: boolean | undefined } | undefined;
}) {
  const { t } = useAppLang();
  const [calendar, setCalendar] = useState(false);
  const tour = e.route ? komootTour(e.route) : null;
  const share = async () => {
    onOpenChange(false);
    const url = `${siteOrigin()}/app/events/${e.id}`;
    // The phone's own share sheet where there is one; elsewhere (or if it refuses) the link is copied.
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: e.title, url }); return; } catch (err) { if ((err as { name?: string } | null)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast(t.ev.menuCopied); } catch { toast(fmt(t.ev.menuCopyFail, { url })); }
  };
  return (
    <>
    <Sheet open={open} onOpenChange={onOpenChange} title={e.title}>
      <div className="border-t">
        <button type="button" onClick={() => void share()} className={row}><Item title={t.ev.menuShare} sub={t.ev.menuShareSub} /></button>
        {e.startsAt && <button type="button" onClick={() => { onOpenChange(false); setCalendar(true); }} className={row}><Item title={t.gare30.calendar.add} sub={t.gare30.calendar.addSub} /></button>}
        {tour && <a href={komootTourUrl(tour)} target="_blank" rel="noopener noreferrer" onClick={() => onOpenChange(false)} className={row}><Item title={t.ev.menuKomoot} sub={t.ev.menuKomootSub} /></a>}
        {/* The phone opens its mail app; where there is none nothing happens, so the address is also said out loud (as in Help). */}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(fmt(t.ev.menuReportSubject, { race: e.title }))}`}
          onClick={() => { onOpenChange(false); toast(fmt(t.help.mailToast, { email: SUPPORT_EMAIL })); }} className={row}><Item title={t.ev.menuReport} sub={t.ev.menuReportSub} danger /></a>
        {cancel && <button type="button" onClick={() => { onOpenChange(false); cancel.onClick(); }} className={row}><Item title={cancel.label} sub={cancel.free ? t.ev.menuCancelFree : t.ev.menuCancelSub} danger /></button>}
      </div>
    </Sheet>
    <CalendarSheet event={e} open={calendar} onOpenChange={setCalendar} />
    </>
  );
}
