import { siteOrigin } from "@/lib/app/platform";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { calendarEntry, downloadIcs, googleCalendarUrl } from "@/lib/app/calendar";
import type { AppEvent } from "@/lib/app/events";
import { useAppLang } from "@/lib/app/i18n";
import { Sheet } from "./ui";

const row = "flex min-h-row w-full items-center justify-between gap-3 border-b px-sheet py-2.5 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/**
 * «Aggiungi al calendario» (Figma C5 and the "…" menu): Google Calendar in a new tab, or the .ics file for the iPhone
 * calendar, made here in the browser. Only for a race with a date: `calendarEntry` is null otherwise.
 */
export function CalendarSheet({ event: e, open, onOpenChange }: { event: AppEvent; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useAppLang();
  const tc = t.gare30.calendar;
  const entry = typeof window === "undefined" ? null : calendarEntry(e, siteOrigin(), { details: tc.details, schedule: tc.schedule });
  if (!entry) return null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={tc.add}>
      <div className="border-t">
        <a href={googleCalendarUrl(entry)} target="_blank" rel="noopener noreferrer" onClick={() => onOpenChange(false)} className={row}>
          <span className="flex flex-col"><span className="text-card-title font-medium">{tc.google}</span><span className="text-body-sm text-muted-foreground">{tc.googleSub}</span></span>
          <ExternalLink className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </a>
        <button type="button" onClick={() => { downloadIcs(entry, e.id); onOpenChange(false); }} className={row}>
          <span className="flex flex-col"><span className="text-card-title font-medium">{tc.ics}</span><span className="text-body-sm text-muted-foreground">{tc.icsSub}</span></span>
          <CalendarPlus className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </div>
    </Sheet>
  );
}
