import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { athleteService } from "@/lib/app/athlete";
import { useAppLang } from "@/lib/app/i18n";
import { rankingsService } from "@/lib/app/rankings";
import { Notice, OptionList, SearchBox, Sheet } from "./ui";

export type RankCity = { id: string; name: string };

/**
 * «Città della classifica» (Figma E4 · Scelta città): picks the city whose ranking is shown. It only changes what the
 * athlete looks at: their own city, the one they are ranked in, stays the one of Dati personali. The athlete's city is
 * always the first of the list; right after it come the cities where the athlete is a guest (raced there in the last
 * 6 months, docs/sql/31), whose ranking has them with the «Ospite» mark.
 */
export function RankingCitySheet({ open, onOpenChange, home, value, onSelect }: {
  open: boolean; onOpenChange: (o: boolean) => void; home: RankCity | null; /** The id of the city shown now. */ value: string | null; onSelect: (c: RankCity) => void;
}) {
  const { t } = useAppLang();
  const [q, setQ] = useState("");
  const cities = useQuery({ queryKey: ["cities", q], queryFn: () => athleteService.searchCities(q), enabled: open });
  const guestOf = useQuery({ queryKey: ["ranking", "guest-cities"], queryFn: () => rankingsService.guestCities(), enabled: open });
  const typed = (name: string) => !q.trim() || name.toLowerCase().includes(q.trim().toLowerCase());
  const guest = (guestOf.data ?? []).filter((c) => c.id !== home?.id && typed(c.name));
  const found = (cities.data ?? []).filter((c) => c.id !== home?.id && !guest.some((g) => g.id === c.id)).map((c) => ({ value: c.id, label: c.name, sub: c.region ?? undefined }));
  const mine = [
    ...(home && typed(home.name) ? [{ value: home.id, label: home.name, sub: t.rank.cityMine }] : []),
    ...guest.map((c) => ({ value: c.id, label: c.name, sub: t.persone31.guestCity })),
  ];
  const pick = (id: string) => { const name = id === home?.id ? home.name : guest.find((c) => c.id === id)?.name ?? cities.data?.find((c) => c.id === id)?.name; if (name) onSelect({ id, name }); onOpenChange(false); setQ(""); };
  return (
    <Sheet open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setQ(""); }} title={t.rank.cityTitle}>
      <SearchBox value={q} onChange={setQ} placeholder={t.ob.p.searchCity} />
      {cities.isLoading ? <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-muted-foreground" aria-label={t.common.loading} /></div>
        : cities.isError && !cities.data ? <>{mine.length > 0 && <OptionList options={mine} value={value} onSelect={pick} />}<div className="px-sheet pt-2"><Notice tone="error">{t.common.networkError}</Notice></div></>
        : <OptionList options={[...mine, ...found]} value={value} onSelect={pick} />}
      <p className="px-sheet pb-2 pt-3 text-body-sm text-muted-foreground">{t.rank.cityNote}</p>
    </Sheet>
  );
}
