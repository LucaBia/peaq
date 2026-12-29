/**
 * Rilancia la simulazione e riscrive i risultati: `bun run simula` (oppure `bun scripts/simulazione-rating/esegui.ts`).
 * Scrive in scripts/simulazione-rating/risultati/: tabelle.md (tutte le tabelle del rapporto) e i CSV dei grafici.
 * Non si collega a niente: gira tutto su questo computer, con seme fisso (stessi numeri a ogni lancio).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEME } from "./ipotesi";
import { eseguiTutto } from "./misure";

const cartella = join(dirname(fileURLToPath(import.meta.url)), "risultati");
mkdirSync(cartella, { recursive: true });
const inizio = Date.now();
const { tabelle, csv } = eseguiTutto();
writeFileSync(join(cartella, "tabelle.md"), `# Simulazione rating: tabelle\n\nGenerato da \`bun run simula\` (seme ${SEME}). Non modificare a mano: si riscrive a ogni lancio.\n\n${tabelle}`);
for (const [nome, testo] of Object.entries(csv)) writeFileSync(join(cartella, nome), testo);
console.log(tabelle);
console.log(`Fatto in ${((Date.now() - inizio) / 1000).toFixed(1)} s. File in ${cartella}`);
