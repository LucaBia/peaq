/**
 * Places typed by hand that look like a typo, start by start: the same place given twice, or a place missing from 1..N.
 * Nothing is refused: in the calculation two equal places are a tie (half a point each, and both get the podium XP),
 * which can be what the admin meant. The panel shows the list and asks before saving.
 */
export type PlaceEntry = { group: number | null; name: string; place: number | null };
export type PlaceIssue =
  | { kind: "repeated"; group: number | null; place: number; names: string[] }
  | { kind: "missing"; group: number | null; place: number };

export function placeIssues(entries: PlaceEntry[]): PlaceIssue[] {
  const out: PlaceIssue[] = [];
  const groups = [...new Set(entries.map((e) => e.group))];
  for (const group of groups) {
    const placed = entries.filter((e) => e.group === group && e.place != null && e.place > 0) as (PlaceEntry & { place: number })[];
    const byPlace = new Map<number, string[]>();
    for (const e of placed) byPlace.set(e.place, [...(byPlace.get(e.place) ?? []), e.name]);
    const max = Math.max(0, ...byPlace.keys());
    for (let k = 1; k <= max; k++) {
      const names = byPlace.get(k);
      if (names && names.length > 1) out.push({ kind: "repeated", group, place: k, names });
      // After a tie the places it takes are skipped on purpose (1, 2, 2, 4): k is missing unless the tie just before covers it.
      if (!names) {
        const before = Math.max(0, ...[...byPlace.keys()].filter((p) => p < k));
        if (before + (byPlace.get(before)?.length ?? 1) <= k) out.push({ kind: "missing", group, place: k });
      }
    }
  }
  return out;
}
