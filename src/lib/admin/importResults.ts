import type { Outcome } from "./results";

/**
 * Results from a file (Figma «Admin» F5b). The file is a CSV with one line per athlete: who (bib or username), the
 * outcome, the place. Everything here is pure: text in, rows matched to the athletes of the race out. Nothing is saved
 * from here: the matched rows fill the results form, and the admin still presses «Salva e calcola» and «Pubblica»
 * (the calculation stays the one of the database).
 *
 * A time column is read only to put the finishers of a start in order when the file has no places: the times are not
 * kept anywhere (athletes never see the times of others).
 */

/** The bytes of a file as text: UTF-8 (the BOM is dropped), else Windows-1252, which is what Excel in Italian writes. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

const SEPARATORS = [";", ",", "\t"] as const;
/** The separator the first line uses most, outside quotes; ";" when it has none (a file with one column). */
export function detectSeparator(text: string): string {
  let quoted = false;
  const count: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch in count) count[ch]! += 1;
  }
  return SEPARATORS.reduce((best, s) => (count[s]! > count[best]! ? s : best), ";" as string);
}

/**
 * The cells of a CSV, line by line. A cell in quotes can hold the separator, a new line and "" for one quote.
 * Lines with nothing in them are skipped; cells are trimmed. `separator` is found from the first line when not given.
 */
export function parseCsv(text: string, separator?: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const sep = separator ?? detectSeparator(src);
  const out: string[][] = [];
  let row: string[] = [], cell = "", quoted = false, wasQuoted = false;
  const endCell = () => { row.push(wasQuoted ? cell : cell.trim()); cell = ""; wasQuoted = false; };
  const endRow = () => { endCell(); if (row.some((c) => c !== "")) out.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell.trim() === "") { quoted = true; wasQuoted = true; cell = ""; }
    else if (ch === sep) endCell();
    else if (ch === "\n") endRow();
    else if (ch === "\r") { if (src[i + 1] === "\n") i++; endRow(); }
    else if (!wasQuoted) cell += ch;
  }
  if (cell !== "" || row.length > 0) endRow();
  return out.map((r) => r.map((c) => c.trim()));
}

export type ImportColumn = "bib" | "username" | "status" | "place" | "lap" | "time";
/** The names a column can have in the first line, in Italian and English, without accents, spaces or capitals. */
const HEADERS: Record<ImportColumn, string[]> = {
  bib: ["pettorale", "bib", "bib_number", "numero", "numero_pettorale", "numero_di_gara", "dorsale"],
  // Not «nome» or «atleta»: in a timing file those hold first and last name, which never match a username.
  username: ["nome_utente", "username", "utente", "nickname"],
  status: ["esito", "stato", "status", "risultato"],
  place: ["posto", "posizione", "place", "position", "pos", "arrivo", "classifica", "rank"],
  lap: ["giro", "giro_di_uscita", "giro_uscita", "giri", "giri_fatti", "lap", "eliminated_lap"],
  time: ["tempo", "tempo_giro", "tempo_del_giro", "tempo_finale", "time", "chip_time", "finish_time"],
};
const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Which cell of a line holds what, read from the first line of the file. A column named twice counts once (the first). */
export function detectColumns(header: string[]): Partial<Record<ImportColumn, number>> {
  const out: Partial<Record<ImportColumn, number>> = {};
  header.forEach((h, i) => {
    const k = key(h);
    for (const col of Object.keys(HEADERS) as ImportColumn[]) if (out[col] === undefined && HEADERS[col].includes(k)) out[col] = i;
  });
  return out;
}

const OUTCOMES: Record<Outcome, string[]> = {
  finished: ["finished", "finisher", "fin", "f", "ok", "arrivato", "arrivata", "finito", "classificato", "classificata"],
  dnf: ["dnf", "ritirato", "ritirata", "rit", "ritiro"],
  dns: ["dns", "non_partito", "non_partita", "np", "assente"],
  dsq: ["dsq", "dq", "sq", "squalificato", "squalificata"],
};
/** The outcome written in a cell, in Italian or English; null when the word is not one of them. */
export function parseOutcome(cell: string): Outcome | null {
  const k = key(cell);
  return (Object.keys(OUTCOMES) as Outcome[]).find((o) => OUTCOMES[o].includes(k)) ?? null;
}

/** A time as a stopwatch writes it (9:41, 09:41.3, 1:02:15, 9'41") in milliseconds; null when it is not a time. */
export function parseTime(cell: string): number | null {
  const s = cell.trim().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/^(\d+)'\s*(\d{1,2}(?:[.,]\d+)?)"?$/, "$1:$2");
  const m = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?(?:[.,](\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const [a, b, c] = [Number(m[1]), Number(m[2]), m[3] === undefined ? null : Number(m[3])];
  if (b > 59 || (c !== null && c > 59)) return null;
  const seconds = c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  const ms = seconds * 1000 + (m[4] ? Math.round(Number(`0.${m[4]}`) * 1000) : 0);
  return ms > 0 ? ms : null;
}

const whole = (cell: string, max: number) => { const s = cell.trim().replace(/[°º.]$/, ""); return /^\d{1,4}$/.test(s) && Number(s) > 0 && Number(s) <= max ? Number(s) : null; };

/** Why a line of the file is left out. */
export type ImportIssue =
  | "noAthlete"      // neither bib nor username on the line
  | "notRegistered"  // nobody in the race has this bib or username
  | "mismatch"       // the bib is of one athlete, the username of another
  | "duplicate"      // the athlete is already on a line above
  | "badStatus"      // the outcome is not a word we know
  | "badPlace"       // place or lap is not a whole number
  | "badTime"        // the time can't be read
  | "noOutcome";     // no outcome, no place, no lap, no time
/** An athlete of the race, as the results form knows it. */
/** An athlete of the race; `registration_status` ("checked_in", …) tells who was there on race day. */
export type ImportAthlete = { user_id: string; username: string | null; bib_number: number | null; wave_number: number | null; registration_status?: string | null };
export type ImportRow = {
  /** Line in the file, counting the first line (the names of the columns) as 1. */
  line: number; bib: string; username: string;
  athlete: ImportAthlete | null; status: Outcome | null; place: number | null; lap: number | null; timeMs: number | null;
  issue: ImportIssue | null;
};
export type ImportError = "empty" | "noWho" | "noResult";
export type ImportResult = {
  /** Set when the file can't be used at all: no lines, no column for the athlete, no column for the result. */
  error: ImportError | null;
  columns: Partial<Record<ImportColumn, number>>;
  rows: ImportRow[];
  /** The lines that will fill the form: matched to an athlete, with nothing wrong. */
  ok: ImportRow[];
  /** Athletes of the race the file doesn't name. */
  missing: ImportAthlete[];
  /** True when the places were worked out from the times (the file has times and no places). */
  placesFromTime: boolean;
};

/**
 * Matches the lines of a file to the athletes of the race. The bib wins over the username: a line with both must name
 * the same athlete. In a race with elimination the place is only the podium and the lap is where the athlete went out,
 * as in the form; the time is not used there.
 */
export function matchImport(table: string[][], athletes: ImportAthlete[], opts: { elimination?: boolean } = {}): ImportResult {
  const empty: ImportResult = { error: "empty", columns: {}, rows: [], ok: [], missing: athletes, placesFromTime: false };
  const [header, ...lines] = table;
  if (!header || lines.length === 0) return empty;
  const columns = detectColumns(header);
  if (columns.bib === undefined && columns.username === undefined) return { ...empty, error: "noWho", columns };
  if (columns.status === undefined && columns.place === undefined && columns.lap === undefined && columns.time === undefined) return { ...empty, error: "noResult", columns };

  const byBib = new Map(athletes.filter((a) => a.bib_number != null).map((a) => [a.bib_number!, a]));
  const byName = new Map(athletes.filter((a) => a.username).map((a) => [a.username!.toLowerCase(), a]));
  const at = (line: string[], col: ImportColumn) => (columns[col] === undefined ? "" : line[columns[col]!] ?? "");
  const seen = new Set<string>();

  const rows = lines.map((line, i): ImportRow => {
    const bib = at(line, "bib").replace(/^#/, "").trim(), username = at(line, "username").replace(/^@/, "").trim();
    const row: ImportRow = { line: i + 2, bib, username, athlete: null, status: null, place: null, lap: null, timeMs: null, issue: null };
    const fail = (issue: ImportIssue): ImportRow => ({ ...row, issue });
    if (!bib && !username) return fail("noAthlete");
    const named = username ? byName.get(username.toLowerCase()) ?? null : null;
    const athlete = bib ? (/^\d{1,4}$/.test(bib) ? byBib.get(Number(bib)) ?? null : null) : named;
    if (!athlete) return fail("notRegistered");
    row.athlete = athlete;
    if (bib && username && athlete.username?.toLowerCase() !== username.toLowerCase()) return fail("mismatch");
    if (seen.has(athlete.user_id)) return fail("duplicate");

    const statusCell = at(line, "status"), placeCell = at(line, "place"), lapCell = at(line, "lap"), timeCell = at(line, "time");
    if (statusCell && !parseOutcome(statusCell)) return fail("badStatus");
    // A file with the times only says what happened in the time column («non partito», «NP», «ritirato»): that is the
    // outcome, not a time that can't be read. An outcome in its own column always wins.
    const timeWord = !statusCell && timeCell && parseTime(timeCell) === null ? parseOutcome(timeCell) : null;
    const status = statusCell ? parseOutcome(statusCell) : timeWord ?? (placeCell || lapCell || timeCell ? "finished" : null);
    if (!status) return fail("noOutcome");
    row.status = status;
    // Like the form: a place only for who finished, a lap for who finished or retired; the rest of the line is ignored.
    if (status === "finished" && placeCell) { row.place = whole(placeCell, 999); if (row.place === null) return fail("badPlace"); }
    if ((status === "finished" || status === "dnf") && lapCell) { row.lap = whole(lapCell, 999); if (row.lap === null) return fail("badPlace"); }
    if (status === "finished" && timeCell && !timeWord) { row.timeMs = parseTime(timeCell); if (row.timeMs === null) return fail("badTime"); }
    seen.add(athlete.user_id);
    return row;
  });

  const ok = rows.filter((r) => r.issue === null);
  // Times → places, start by start, only when the file gives no place at all: equal times share the place.
  const finishers = ok.filter((r) => r.status === "finished");
  const placesFromTime = !opts.elimination && finishers.length > 0 && finishers.every((r) => r.place === null) && finishers.some((r) => r.timeMs !== null);
  if (placesFromTime) {
    for (const r of finishers) {
      if (r.timeMs === null) continue;
      const group = finishers.filter((x) => x.athlete!.wave_number === r.athlete!.wave_number && x.timeMs !== null);
      r.place = 1 + group.filter((x) => x.timeMs! < r.timeMs!).length;
    }
  }
  return { error: null, columns, rows, ok, missing: athletes.filter((a) => !seen.has(a.user_id)), placesFromTime };
}

/**
 * A time as the import preview shows it to the admin, to check how the file was read: "9:41", "9:12.4", "1:02:15".
 * Only on screen: times are never saved.
 */
export function timeLabel(ms: number): string {
  const tenths = Math.round(ms / 100), s = Math.floor(tenths / 10), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  const rest = `${String(s % 60).padStart(2, "0")}${tenths % 10 ? `.${tenths % 10}` : ""}`;
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

/** What the results form holds for one athlete (strings, as in its inputs). */
export type ImportDraft = { status: Outcome | ""; place: string; lap: string };
/**
 * The outcome given to an athlete the file doesn't name, from what race day says: «Ritirato» for who the staff marked
 * withdrawn (docs/sql/30), nothing for who checked in (they were there: the admin chooses), «Non partito» for the others.
 */
export const missingOutcome = (a: ImportAthlete, withdrawn?: ReadonlySet<string> | null): "dnf" | "dns" | null =>
  withdrawn?.has(a.user_id) ? "dnf" : a.registration_status === "checked_in" ? null : "dns";

/**
 * The matched lines as entries of the results form, by athlete. With `missingAsDns` the athletes the file doesn't name
 * get `missingOutcome` (who checked in without a «Ritirato» stays as in the form); otherwise they are all left as they are.
 */
export function importDrafts(result: ImportResult, opts: { elimination?: boolean; missingAsDns?: boolean; withdrawn?: ReadonlySet<string> | null | undefined } = {}): Record<string, ImportDraft> {
  const out: Record<string, ImportDraft> = {};
  for (const r of result.ok) {
    // In a race with elimination the form keeps either the podium place or the lap, never both: the place wins.
    const lap = r.lap !== null && !(opts.elimination && r.place !== null) ? String(r.lap) : "";
    out[r.athlete!.user_id] = { status: r.status!, place: r.place !== null ? String(r.place) : "", lap: opts.elimination ? lap : "" };
  }
  if (opts.missingAsDns) for (const a of result.missing) {
    const status = missingOutcome(a, opts.withdrawn);
    if (status) out[a.user_id] = { status, place: "", lap: "" };
  }
  return out;
}

const csvCell = (v: string | number | null) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
/**
 * The file to fill in: one line per athlete of the race with bib and username, the outcome and the place left empty.
 * A classic race also has the time: who has only times (the pilot relay, timed lap by lap) writes them and leaves the
 * places empty, and the places come from the times. Made for Excel in Italian, like the other downloads of the panel:
 * ";" between the columns and a BOM in front.
 */
export function importTemplateCsv(athletes: ImportAthlete[], opts: { elimination?: boolean } = {}): string {
  const head = ["pettorale", "nome_utente", "esito", "posto", opts.elimination ? "giro" : "tempo"];
  const lines = [...athletes]
    .sort((a, b) => (a.bib_number ?? Number.MAX_SAFE_INTEGER) - (b.bib_number ?? Number.MAX_SAFE_INTEGER))
    .map((a) => [a.bib_number, a.username, "", "", ""].map(csvCell).join(";"));
  return `﻿${[head.join(";"), ...lines].join("\r\n")}`;
}
