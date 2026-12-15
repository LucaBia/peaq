/**
 * Rilancia la simulazione delle sfide tra atleti e riscrive i risultati: `bun run simula:sfide`.
 * Scrive in scripts/simulazione-rating/risultati/: sfide.md (le tabelle) e i CSV sfide-*.csv.
 * Non si collega a niente: gira tutto su questo computer, con seme fisso (stessi numeri a ogni lancio).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEME } from "./ipotesi";
import { eseguiSfide } from "./sfide";

const cartella = join(dirname(fileURLToPath(import.meta.url)), "risultati");
mkdirSync(cartella, { recursive: true });
const inizio = Date.now();
const { tabelle, csv } = eseguiSfide();
writeFileSync(join(cartella, "sfide.md"), `# Simulazione delle sfide tra atleti: tabelle\n\nGenerato da \`bun run simula:sfide\` (seme ${SEME}). Non modificare a mano: si riscrive a ogni lancio.\n\n${tabelle}`);
for (const [nome, testo] of Object.entries(csv)) writeFileSync(join(cartella, nome), testo);
console.log(tabelle);
console.log(`Fatto in ${((Date.now() - inizio) / 1000).toFixed(1)} s. File in ${cartella}`);
