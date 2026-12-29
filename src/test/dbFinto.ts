/**
 * Database finto per la «prova completa» dell'interfaccia (src/test/percorsi/*.test.tsx).
 *
 * Prende il posto del client Supabase (`@/integrations/supabase/client`): niente rete, niente database vero.
 * Ogni file di prova lo collega così, in cima:
 *
 *   vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("@/test/dbFinto")).supabase }));
 *
 * Poi la prova dice cosa risponde il database (`quandoRpc`, `tabella`, `cartella`) e alla fine controlla cosa
 * l'app gli ha chiesto (`chiamate`, `scritture`): nome della funzione e argomenti, come li vedrebbe Luca.
 * Una funzione a cui la prova non ha dato una risposta dà un errore con il suo nome, così non passa inosservata.
 */
type Args = Record<string, unknown> | undefined;
type Risposta = unknown;
type Riga = Record<string, unknown>;
type Esito = { data: unknown; error: { message: string } | null };

const stato = {
  funzioni: new Map<string, Risposta>(),
  tabelle: new Map<string, Riga[]>(),
  cartelle: new Map<string, string[]>(),
  rpc: [] as { fn: string; args: Args }[],
  scritture: [] as { tabella: string; azione: "insert" | "upsert" | "update" | "delete"; valori: unknown }[],
  rimossi: [] as string[],
  sessione: null as unknown,
  offline: false,
};

/** Da chiamare in `beforeEach`: nessuna risposta pronta, nessuna chiamata registrata. */
export function azzeraDb() {
  stato.funzioni.clear(); stato.tabelle.clear(); stato.cartelle.clear();
  stato.rpc.length = 0; stato.scritture.length = 0; stato.rimossi.length = 0; stato.sessione = null; stato.offline = false;
}
/** Come senza rete: da qui in poi ogni funzione e ogni tabella risponde con un errore (`false` per tornare in linea). */
export function senzaConnessione(si = true) { stato.offline = si; }
const NIENTE_RETE = { data: null, error: { message: "Failed to fetch" } };
/** Cosa risponde una funzione del database: un valore, oppure una funzione degli argomenti (che può lanciare `erroreDb`). */
export function quandoRpc(fn: string, risposta: (args: Record<string, unknown>) => unknown): void;
export function quandoRpc(fn: string, risposta: unknown): void;
export function quandoRpc(fn: string, risposta: Risposta) { stato.funzioni.set(fn, risposta); }
/** L'errore di una funzione del database, con il codice che l'app sa spiegare ("taken", "closed", …). */
export const erroreDb = (codice: string) => () => { throw new Error(codice); };
/** Le righe che una tabella restituisce alle letture. */
export function tabella(nome: string, righe: Riga[]) { stato.tabelle.set(nome, righe); }
/** I file di una cartella dello spazio dei documenti (per «Elimina account»). */
export function cartella(nome: string, file: string[]) { stato.cartelle.set(nome, [...file]); }
/** Gli argomenti di ogni chiamata a una funzione del database, in ordine. */
export const chiamate = (fn: string) => stato.rpc.filter((c) => c.fn === fn).map((c) => c.args);
/** I nomi di tutte le funzioni chiamate, in ordine. */
export const funzioniChiamate = () => stato.rpc.map((c) => c.fn);
/** Le scritture fatte direttamente su una tabella (poche: quasi tutto passa dalle funzioni). */
export const scritture = (nome: string) => stato.scritture.filter((s) => s.tabella === nome);
/** I file tolti dallo spazio dei documenti. */
export const fileRimossi = () => [...stato.rimossi];

async function rpc(fn: string, args?: Args): Promise<Esito> {
  stato.rpc.push({ fn, args });
  if (stato.offline) return NIENTE_RETE;
  if (!stato.funzioni.has(fn)) return { data: null, error: { message: `funzione_non_prevista_dalla_prova:${fn}` } };
  const r = stato.funzioni.get(fn);
  try { return { data: typeof r === "function" ? await (r as (a: Record<string, unknown>) => unknown)(args ?? {}) : r, error: null }; }
  catch (e) { return { data: null, error: { message: (e as Error).message } }; }
}

/** Una lettura o scrittura su una tabella: accetta qualsiasi filtro in catena e risponde quando la si aspetta. */
function from(nome: string) {
  const filtri: ((r: Riga) => boolean)[] = [];
  let una = false, scrittura = false;
  const esito = (): Esito => {
    if (stato.offline) return NIENTE_RETE;
    if (scrittura) return { data: una ? {} : [], error: null };
    const righe = (stato.tabelle.get(nome) ?? []).filter((r) => filtri.every((f) => f(r)));
    return { data: una ? righe[0] ?? null : righe, error: null };
  };
  const q: Record<string, unknown> = {
    // Un filtro conta solo se la riga finta ha quella colonna: le prove scrivono solo le colonne che servono.
    eq: (col: string, v: unknown) => { filtri.push((r) => !(col in r) || r[col] === v); return catena; },
    ilike: (col: string, v: string) => { const s = v.replace(/%/g, "").toLowerCase(); filtri.push((r) => !(col in r) || String(r[col]).toLowerCase().includes(s)); return catena; },
    maybeSingle: () => { una = true; return catena; },
    single: () => { una = true; return catena; },
    then: (ok: (e: Esito) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(esito()).then(ok, ko),
  };
  for (const azione of ["insert", "upsert", "update", "delete"] as const) {
    q[azione] = (valori?: unknown) => { scrittura = true; stato.scritture.push({ tabella: nome, azione, valori }); return catena; };
  }
  const catena: Record<string, unknown> = new Proxy(q, { get: (t, k: string) => t[k] ?? (() => catena) });
  return catena;
}

const storage = {
  from: (_spazio: string) => ({
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://db-finto.test/${path}` } }),
    list: async (nome: string) => ({ data: (stato.cartelle.get(nome) ?? []).map((name) => ({ name })), error: null }),
    remove: async (paths: string[]) => {
      stato.rimossi.push(...paths);
      for (const [nome, file] of stato.cartelle) stato.cartelle.set(nome, file.filter((f) => !paths.includes(`${nome}/${f}`)));
      return { data: [], error: null };
    },
    upload: async () => ({ data: {}, error: null }),
    createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://db-finto.test/firmato/${path}`, error: null })), error: null }),
  }),
};

export const supabase = {
  rpc, from, storage,
  auth: { getSession: async () => ({ data: { session: stato.sessione } }), signOut: async () => ({ error: null }) },
};
