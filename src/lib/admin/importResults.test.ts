import { describe, expect, it } from "vitest";
import { decodeCsv, detectColumns, detectSeparator, importDrafts, importTemplateCsv, matchImport, parseCsv, parseOutcome, parseTime, timeLabel, type ImportAthlete } from "./importResults";

const athlete = (n: number, username: string, wave: number | null = 1): ImportAthlete => ({ user_id: `u${n}`, username, bib_number: n, wave_number: wave });
const race = [athlete(101, "ElenaB"), athlete(102, "MarcoT"), athlete(103, "LucaF"), athlete(204, "SaraM", 2), athlete(205, "PaoloV", 2)];

describe("decodeCsv", () => {
  it("reads UTF-8 and drops the BOM", () => {
    expect(decodeCsv(new TextEncoder().encode("﻿pettorale;posto\n101;1"))).toBe("pettorale;posto\n101;1");
  });
  it("falls back to Windows-1252 (Excel in Italian)", () => {
    // "città" with the à as the single byte 0xE0: not valid UTF-8.
    expect(decodeCsv(new Uint8Array([0x63, 0x69, 0x74, 0x74, 0xe0]))).toBe("città");
  });
});

describe("parseCsv", () => {
  it("finds the separator from the first line", () => {
    expect(detectSeparator("a;b;c\n1,5;2;3")).toBe(";");
    expect(detectSeparator("a,b,c\n1;2,3")).toBe(",");
    expect(detectSeparator("a\tb\n1\t2")).toBe("\t");
    expect(detectSeparator('"a;b;c",d\n')).toBe(",");
    expect(detectSeparator("pettorale\n101")).toBe(";");
  });
  it("splits lines and cells, trims, skips empty lines, with any line ending", () => {
    expect(parseCsv("pettorale; posto \r\n101;1\r\n\r\n102;2\n;\n103;3\r")).toEqual([["pettorale", "posto"], ["101", "1"], ["102", "2"], ["103", "3"]]);
  });
  it("reads quoted cells with separators, quotes and new lines inside", () => {
    expect(parseCsv('nome_utente,esito\n"Rossi, Marco","detto ""il lampo"""\n"due\nrighe",ok')).toEqual([["nome_utente", "esito"], ["Rossi, Marco", 'detto "il lampo"'], ["due\nrighe", "ok"]]);
    expect(parseCsv('"101";"";"1"')).toEqual([["101", "", "1"]]);
  });
  it("drops the BOM and keeps a last line without a line ending", () => {
    expect(parseCsv("﻿a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("")).toEqual([]);
  });
  it("reads back the template it writes", () => {
    const table = parseCsv(importTemplateCsv(race));
    // A classic race has the time too: with only the times filled in, the places come from them.
    expect(table[0]).toEqual(["pettorale", "nome_utente", "esito", "posto", "tempo"]);
    expect(table[1]).toEqual(["101", "ElenaB", "", "", ""]);
    expect(table).toHaveLength(6);
    expect(matchImport(parseCsv(importTemplateCsv(race).replace('"101";"ElenaB";"";"";""', '"101";"ElenaB";"";"";"9:41"')), race).placesFromTime).toBe(true);
    expect(parseCsv(importTemplateCsv(race, { elimination: true }))[0]).toEqual(["pettorale", "nome_utente", "esito", "posto", "giro"]);
  });
});

describe("detectColumns, parseOutcome, parseTime", () => {
  it("knows the Italian and English names of the columns", () => {
    expect(detectColumns(["Pettorale", "Nome utente", "Esito", "Posizione", "Tempo"])).toEqual({ bib: 0, username: 1, status: 2, place: 3, time: 4 });
    expect(detectColumns(["bib_number", "full_name", "status", "chip_time", "lap"])).toEqual({ bib: 0, status: 2, time: 3, lap: 4 });
    expect(detectColumns(["nome", "atleta"])).toEqual({});
  });
  it("reads the outcome in both languages", () => {
    expect(parseOutcome("Arrivato")).toBe("finished");
    expect(parseOutcome("DNF")).toBe("dnf");
    expect(parseOutcome("non partito")).toBe("dns");
    expect(parseOutcome("Squalificata")).toBe("dsq");
    expect(parseOutcome("boh")).toBeNull();
  });
  it("reads times and refuses what is not a time", () => {
    expect(parseTime("9:41")).toBe(581_000);
    expect(parseTime("09:41,3")).toBe(581_300);
    expect(parseTime("1:02:15")).toBe(3_735_000);
    expect(parseTime("9'41\"")).toBe(581_000);
    expect(parseTime("941")).toBeNull();
    expect(parseTime("9:75")).toBeNull();
    expect(parseTime("0:00")).toBeNull();
  });
});

describe("matchImport", () => {
  const run = (csv: string, opts?: { elimination?: boolean }) => matchImport(parseCsv(csv), race, opts);

  it("matches by bib, takes the outcome and the place", () => {
    const r = run("pettorale;esito;posto\n101;arrivato;2\n#102;finished;1°\n103;dnf;\n204;dns;7");
    expect(r.error).toBeNull();
    expect(r.ok.map((x) => [x.athlete!.username, x.status, x.place])).toEqual([["ElenaB", "finished", 2], ["MarcoT", "finished", 1], ["LucaF", "dnf", null], ["SaraM", "dns", null]]);
    expect(r.missing.map((a) => a.username)).toEqual(["PaoloV"]);
    expect(r.placesFromTime).toBe(false);
  });
  it("matches by username when there is no bib, without minding capitals or @", () => {
    const r = run("nome_utente,posto\n@elenab,1\nMARCOT,2");
    expect(r.ok.map((x) => [x.athlete!.user_id, x.status, x.place])).toEqual([["u101", "finished", 1], ["u102", "finished", 2]]);
  });
  it("says what is wrong with a line and leaves it out", () => {
    const r = run("pettorale;nome_utente;esito;posto\n999;;arrivato;1\n101;MarcoT;arrivato;1\n102;MarcoT;arrivato;2\n102;;arrivato;3\n103;;boh;\n204;;arrivato;primo\n;;arrivato;4\n205;;;");
    expect(r.rows.map((x) => [x.line, x.issue])).toEqual([[2, "notRegistered"], [3, "mismatch"], [4, null], [5, "duplicate"], [6, "badStatus"], [7, "badPlace"], [8, "noAthlete"], [9, "noOutcome"]]);
    expect(r.ok).toHaveLength(1);
    expect(r.missing.map((a) => a.bib_number)).toEqual([101, 103, 204, 205]);
  });
  it("a line left out does not hide a good line of the same athlete below", () => {
    const r = run("pettorale;esito;posto\n101;boh;1\n101;arrivato;1");
    expect(r.rows.map((x) => x.issue)).toEqual(["badStatus", null]);
  });
  it("works out the places from the times, start by start, when the file has no places", () => {
    const r = run("pettorale;tempo\n101;9:41\n102;9:30\n103;9:41\n204;12:00\n205;11:00");
    expect(r.placesFromTime).toBe(true);
    expect(r.ok.map((x) => [x.athlete!.bib_number, x.place])).toEqual([[101, 2], [102, 1], [103, 2], [204, 2], [205, 1]]);
  });
  it("keeps the places of the file when it has both places and times, and never ranks by time in an elimination race", () => {
    expect(run("pettorale;posto;tempo\n101;2;9:00\n102;1;9:30").ok.map((x) => x.place)).toEqual([2, 1]);
    const el = run("pettorale;tempo\n101;9:41\n102;9:30", { elimination: true });
    expect(el.placesFromTime).toBe(false);
    expect(el.ok.map((x) => x.place)).toEqual([null, null]);
  });
  it("refuses a time it can't read", () => {
    expect(run("pettorale;tempo\n101;veloce").rows[0]!.issue).toBe("badTime");
  });
  it("with the times only, an outcome written instead of the time is the outcome (the pilot relay: «NP», «ritirato»)", () => {
    const r = run("pettorale;tempo\n101;9:41\n102;NP\n103;ritirato\n204;non partito");
    expect(r.rows.map((x) => [x.athlete!.bib_number, x.status, x.place, x.issue])).toEqual([[101, "finished", 1, null], [102, "dns", null, null], [103, "dnf", null, null], [204, "dns", null, null]]);
    expect(r.placesFromTime).toBe(true);
    // An outcome in its own column wins: the word in the time column is then just a time that can't be read.
    expect(run("pettorale;esito;tempo\n101;arrivato;NP").rows[0]!.issue).toBe("badTime");
  });
  it("writes back a time as it was read, for the preview", () => {
    expect([timeLabel(parseTime("9:41")!), timeLabel(parseTime("0:09:41")!), timeLabel(parseTime("9:12,4")!), timeLabel(parseTime("1:02:15")!), timeLabel(parseTime("09:41:00")!)])
      .toEqual(["9:41", "9:41", "9:12.4", "1:02:15", "9:41:00"]);
  });
  it("stops when the file has no lines or no usable columns", () => {
    expect(run("pettorale;posto").error).toBe("empty");
    expect(run("").error).toBe("empty");
    expect(run("nome;posto\nElena;1").error).toBe("noWho");
    expect(run("pettorale;note\n101;ciao").error).toBe("noResult");
  });
});

describe("importDrafts", () => {
  it("fills the form of a classic race", () => {
    const r = matchImport(parseCsv("pettorale;esito;posto;giro\n101;arrivato;1;4\n102;ritirato;;2"), race);
    expect(importDrafts(r)).toEqual({ u101: { status: "finished", place: "1", lap: "" }, u102: { status: "dnf", place: "", lap: "" } });
    expect(importDrafts(r, { missingAsDns: true })["u205"]).toEqual({ status: "dns", place: "", lap: "" });
  });
  it("who is missing from the file: «Ritirato» if the staff marked it, nothing if checked in, «Non partito» otherwise", () => {
    const day = [{ ...athlete(101, "ElenaB"), registration_status: "checked_in" }, { ...athlete(102, "MarcoT"), registration_status: "checked_in" }, { ...athlete(103, "LucaF"), registration_status: "confirmed" }, { ...athlete(204, "SaraM", 2), registration_status: "checked_in" }];
    // ElenaB is in the file; MarcoT withdrew; LucaF never checked in; SaraM checked in but the timing missed her.
    const r = matchImport(parseCsv("pettorale;esito;posto\n101;arrivato;1"), day);
    expect(importDrafts(r, { missingAsDns: true, withdrawn: new Set(["u102"]) })).toEqual({
      u101: { status: "finished", place: "1", lap: "" }, u102: { status: "dnf", place: "", lap: "" }, u103: { status: "dns", place: "", lap: "" },
    });
    // A line of the template left empty is «missing» too: checked in, it stays without an outcome.
    const vuota = matchImport(parseCsv("pettorale;esito;posto\n101;arrivato;1\n204;;"), day);
    expect(importDrafts(vuota, { missingAsDns: true })["u204"]).toBeUndefined();
  });
  it("in a race with elimination keeps the podium place or the lap, never both", () => {
    const r = matchImport(parseCsv("pettorale;esito;posto;giro\n101;arrivato;1;9\n102;arrivato;;7\n103;ritirato;;3"), race, { elimination: true });
    expect(importDrafts(r, { elimination: true })).toEqual({ u101: { status: "finished", place: "1", lap: "" }, u102: { status: "finished", place: "", lap: "7" }, u103: { status: "dnf", place: "", lap: "3" } });
  });
});
