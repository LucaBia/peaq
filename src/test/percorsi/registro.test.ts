import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appDict } from "@/lib/app/i18n";

/**
 * Ogni azione che il database scrive nel registro attività (`log_activity('…')` negli script di docs/sql) deve avere
 * la sua etichetta in Admin › Registro attività, in italiano e in inglese: senza, il pannello mostra il codice grezzo.
 * Le azioni composte nel database («club.request_» + esito, «content_report.» + stato) sono elencate a mano qui sotto.
 */
const dir = join(process.cwd(), "docs/sql");
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const fisse = [...sql.matchAll(/log_activity\('([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1] ?? "").filter((a) => a && !a.endsWith("_"));
const aScelta = [...sql.matchAll(/log_activity\(case[^;]*?;/g)].flatMap((m) => [...m[0].matchAll(/then '([a-z_]+\.[a-z_]+)'|else '([a-z_]+\.[a-z_]+)'/g)].map((x) => x[1] ?? x[2] ?? ""));
const composte = ["club.request_accepted", "club.request_rejected", "club.request_already_in_club", "content_report.reviewed", "content_report.dismissed", "content_report.open"];
// Azioni di funzioni sostituite da script successivi (la conferma del blocco 10 è diventata «presence.*» nel 12).
const vecchie = new Set(["pilot.confirm", "pilot.cancel", "pilot.change_start", "event.confirm", "event.change_start"]);
const azioni = [...new Set([...fisse, ...aScelta, ...composte])].filter((a) => a && !vecchie.has(a)).sort();

describe("registro attività · ogni azione del database ha la sua etichetta", () => {
  it("trova le azioni negli script", () => { expect(azioni.length).toBeGreaterThan(60); });
  for (const lang of ["it", "en"] as const) {
    it(`etichette in ${lang}`, () => {
      const labels = appDict[lang].admin.activity.actions as Record<string, string>;
      expect(azioni.filter((a) => !labels[a])).toEqual([]);
    });
  }
});
