// Build for the iPhone app (Capacitor): the same app as a static bundle, with one shell page that starts the router
// on the phone. The website keeps using vite.config.ts. Run it with `bun run build:app` (see scripts/prepara-app.mjs
// and docs/00-per-luca.md, «App per l'App Store»). Same warnings as vite.config.ts: don't add plugins here.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
    spa: { enabled: true },
  },
});
