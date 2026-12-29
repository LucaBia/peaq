/**
 * Aiuti comuni alla «prova completa» (src/test/percorsi/*.test.tsx): come mostrare una schermata e i dati di esempio
 * che servono a più prove. Solo per i test.
 */
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import type { AppEvent } from "@/lib/app/events";
import { AppLangProvider } from "@/lib/app/i18n";
import type { Registration } from "@/lib/app/registration";

// jsdom non ha ResizeObserver, che gli interruttori (Radix Switch) usano appena compaiono: qui basta che esista.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
// Né `scrollIntoView`, che la chat della lobby chiama a ogni nuovo messaggio.
Element.prototype.scrollIntoView ??= () => {};

/**
 * Un importo come lo scrive l'app in italiano («10,00 €»), con uno spazio normale al posto di quello che non va a capo:
 * così si confronta con il testo che Testing Library legge dalla pagina.
 */
export const eur = (centesimi: number) => (centesimi / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" }).replace(/\s/g, " ");
/** Il nome esatto di un pulsante o di un link, qualunque tipo di spazio contenga (per `getByRole(..., { name })`). */
export const nome = (testo: string) => new RegExp(`^${testo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s")}$`);

/** Un archivio delle letture senza nuovi tentativi: un errore del database finto si vede subito. */
export const nuoveLetture = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

/**
 * Mostra una schermata dentro un router (i suoi link ne hanno bisogno), con la lingua (italiano) e l'archivio delle
 * letture. `pagina: false` per ciò che non ha un `<main>` (una barra, un foglio che si apre da solo).
 */
export async function mostra(ui: ReactNode, opts: { pagina?: boolean } = {}) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}</> }), history: createMemoryHistory({ initialEntries: ["/"] }) });
  const r = render(<QueryClientProvider client={nuoveLetture()}><AppLangProvider><RouterProvider router={router as never} /></AppLangProvider></QueryClientProvider>);
  if (opts.pagina !== false) await screen.findByRole("main");
  return r;
}

/** Per le pagine provate con il router finto (src/test/routerFinto.tsx): solo lingua e archivio delle letture. */
export function mostraPagina(ui: ReactNode) {
  return render(<QueryClientProvider client={nuoveLetture()}><AppLangProvider>{ui}</AppLangProvider></QueryClientProvider>);
}

const ORA = 3_600_000;
/** Un momento a `ore` da adesso (negativo: nel passato). */
export const tra = (ore: number) => new Date(Date.now() + ore * ORA).toISOString();

/** Una gara di corsa a pagamento (10 €), lontana nel futuro: «in programma» in qualsiasi giorno girino le prove. */
export const gara = (over: Partial<AppEvent> = {}): AppEvent => ({
  id: "0b9d3f1e-5a44-4c1e-9c57-1f2e3d4c5b6a", title: "Night 10K", discipline: "run", startsAt: "2031-01-14T18:15:00Z", location: "Milano", description: null, capacity: 60, image: "x.jpg",
  inviteOnly: false, free: false, priceCents: 1000, format: "classic", lapM: null, laps: null, distanceM: 10000, meetingPoint: null, briefing: null, route: null,
  signup: "register", signupOpen: true, waves: [], ...over,
});

/** La mia situazione in una gara con iscrizione completa: iscrizioni aperte adesso, rimborso possibile ancora per giorni. */
export const iscrizione = (over: Partial<Registration> = {}): Registration => ({
  status: null, league: null, taken: 34, capacity: 60, priceCents: 1000, myPriceCents: null, halfCredits: 0, freeCredits: 0,
  opensAt: tra(-24 * 7), closesAt: tra(24 * 20), refundUntil: tra(24 * 19), offeredUntil: null, waitingPosition: null,
  paymentStatus: null, paymentUrl: null, emergencyName: null, emergencyPhone: null, ...over,
});
