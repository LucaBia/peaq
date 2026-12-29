/**
 * Router finto per provare una pagina intera (un file di `src/routes/`) senza l'albero delle pagine né l'accesso.
 * La prova lo collega così, in cima:
 *
 *   vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));
 *
 * Poi dice dove «si trova» (`rotta.params`, `rotta.search`, `rotta.context`) e monta `Route.options.component`.
 * `useNavigate` cambia `rotta.search` e ridisegna la pagina, come fa l'indirizzo vero; i link sono semplici `<a>`.
 */
import { useSyncExternalStore, type ComponentType, type ReactNode } from "react";

type Oggetto = Record<string, unknown>;
export const rotta = {
  params: {} as Record<string, string>,
  search: {} as Oggetto,
  context: { user: { id: "io", email: "elena@example.com" } } as Oggetto,
  /** Ogni `navigate` fatto dalla pagina, in ordine. */
  navigazioni: [] as Oggetto[],
};
const ascoltatori = new Set<() => void>();
/** Da chiamare in `beforeEach`. */
export function azzeraRotta(over: Partial<Pick<typeof rotta, "params" | "search" | "context">> = {}) {
  rotta.params = over.params ?? {}; rotta.search = over.search ?? {};
  rotta.context = over.context ?? { user: { id: "io", email: "elena@example.com" } };
  rotta.navigazioni = [];
}
function naviga(dove: Oggetto) {
  rotta.navigazioni.push(dove);
  if (dove["search"] && typeof dove["search"] === "object") { rotta.search = dove["search"] as Oggetto; ascoltatori.forEach((l) => l()); }
  return Promise.resolve();
}
const indirizzo = (to: unknown, params?: Record<string, string>) => String(to ?? "").replace(/\$(\w+)/g, (_, k: string) => params?.[k] ?? k);

function Link({ to, params, search: _search, children, ...resto }: { to?: string; params?: Record<string, string>; search?: unknown; children?: ReactNode } & Oggetto) {
  return <a href={indirizzo(to, params)} {...(resto as Oggetto)}>{children}</a>;
}

/** I link fatti con `createLink` (es. `ButtonLink` di ui.tsx): il loro componente, con l'indirizzo in `href`. */
function createLink(Comp: ComponentType<Oggetto>) {
  return function LinkCreato({ to, params, search: _s, preload: _p, activeOptions: _a, replace: _r, ...resto }: { to?: string; params?: Record<string, string> } & Oggetto) {
    return <Comp href={indirizzo(to, params)} {...resto} />;
  };
}

export function routerFinto(vero: Oggetto): Oggetto {
  const useSearch = () => useSyncExternalStore((l) => { ascoltatori.add(l); return () => { ascoltatori.delete(l); }; }, () => rotta.search);
  return {
    ...vero,
    Link,
    createLink,
    useNavigate: () => naviga,
    createFileRoute: (path: string) => (options: Oggetto) => ({
      options, fullPath: path, id: path,
      useParams: () => rotta.params, useSearch, useRouteContext: () => rotta.context, useNavigate: () => naviga,
    }),
  };
}
