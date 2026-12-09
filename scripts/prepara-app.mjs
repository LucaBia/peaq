// Prepara la cartella che Capacitor copia dentro l'app per iPhone: `.output/app`, con `index.html`.
// Uso: `bun run build:app` (costruisce con vite.config.app.ts e poi esegue questo file).
// La costruzione statica lascia in `.output/public` la pagina-guscio `_shell.html`: Capacitor vuole `index.html`.
// Non entrano nell'app i file che servono solo al sito (intestazioni di Cloudflare, robots, modelli delle email).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const from = join(process.cwd(), ".output", "public");
const to = join(process.cwd(), ".output", "app");
const shell = join(from, "_shell.html");

if (!existsSync(shell)) {
  console.error("Manca .output/public/_shell.html: esegui prima `vite build -c vite.config.app.ts` (lo fa `bun run build:app`).");
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
const soloSito = new Set(["_shell.html", "_headers", "robots.txt", "email"]);
cpSync(from, to, { recursive: true, filter: (src) => src === from || !soloSito.has(src.slice(from.length + 1).split(/[\\/]/)[0]) });
writeFileSync(join(to, "index.html"), readFileSync(shell));

console.log("Pronta la cartella .output/app (webDir di Capacitor).");
