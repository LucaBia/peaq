import { describe, expect, it } from "vitest";
import { appTabs, currentTab } from "./tabs";

/** Quale voce della barra in basso è accesa su ogni pagina dell'app (decisione di Giovanni del 10 dicembre: quarta voce «Club»). */
describe("barra in basso · voce accesa", () => {
  it("quattro voci nell'ordine Profilo · Eventi · Classifiche · Club; senza i club restano le prime tre", () => {
    expect(appTabs(true)).toEqual(["/app", "/app/events", "/app/rankings", "/app/club"]);
    expect(appTabs(false)).toEqual(["/app", "/app/events", "/app/rankings"]);
  });

  it("«Club»: la radice della scheda, «Scopri i club», la pagina di un club e le sue pagine, la creazione e l'invito", () => {
    for (const p of ["/app/club", "/app/club/", "/app/club/discover", "/app/clubs/k1", "/app/clubs/k1/manage", "/app/clubs/k1/requests", "/app/clubs/k1/post",
      "/app/clubs/k1/edit", "/app/clubs/k1/report", "/app/clubs/k1/outings/new", "/app/clubs/k1/outings/o1", "/app/clubs/k1/outings/o1/edit", "/app/clubs/new", "/app/clubs/invite/abcdef0123"]) {
      expect(currentTab(p, true), p).toBe("/app/club");
    }
  });

  it("«Classifiche» resta accesa sulla classifica degli atleti e su quella dei club", () => {
    for (const p of ["/app/rankings", "/app/clubs", "/app/clubs/"]) expect(currentTab(p, true), p).toBe("/app/rankings");
  });

  it("«Eventi» sulle pagine delle gare; «Profilo» su tutto il resto, come prima", () => {
    for (const p of ["/app/events", "/app/events/e1", "/app/events/e1/lobby"]) expect(currentTab(p, true), p).toBe("/app/events");
    for (const p of ["/app", "/app/", "/app/settings", "/app/athletes/u1", "/app/races", "/app/leagues/valle", "/app/stage"]) expect(currentTab(p, true), p).toBe("/app");
    // Un indirizzo che comincia allo stesso modo ma è un'altra pagina non accende «Club» né «Eventi».
    expect(currentTab("/app/clubhouse", true)).toBe("/app");
    expect(currentTab("/app/eventsfoo", true)).toBe("/app");
  });

  it("con i club chiusi (CLUBS_OPEN spento) la voce non c'è, e le loro pagine accendono «Classifiche» come prima", () => {
    expect(currentTab("/app/clubs/k1", false)).toBe("/app/rankings");
    expect(currentTab("/app/club", false)).toBe("/app/rankings");
    expect(currentTab("/app/clubs", false)).toBe("/app/rankings");
  });
});
