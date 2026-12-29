import { describe, expect, it } from "vitest";
import { appDict } from "@/lib/app/i18n";

/**
 * Regole che valgono per tutti i testi dell'app (src/lib/app/i18n.tsx), controllate sul dizionario intero:
 * le parole dell'app (CLAUDE.md, «Parole dell'app»), italiano e inglese con le stesse chiavi, pulsanti con la sola
 * iniziale maiuscola. «Un pulsante spento dice cosa manca» è provato schermata per schermata negli altri file di
 * questa cartella (ogni pulsante spento viene cercato con il testo che spiega cosa manca).
 */
type Voce = { chiave: string; testo: string };
/** Tutti i testi di un dizionario, ognuno con il suo percorso («ob.p.need.username», «faq.items.0.q»). */
function voci(nodo: unknown, percorso = ""): Voce[] {
  if (typeof nodo === "string") return [{ chiave: percorso, testo: nodo }];
  if (nodo && typeof nodo === "object") return Object.entries(nodo).flatMap(([k, v]) => voci(v, percorso ? `${percorso}.${k}` : k));
  return [];
}
const it_ = voci(appDict.it), en = voci(appDict.en);
const trovate = (lista: Voce[], regola: RegExp) => lista.filter((v) => regola.test(v.testo)).map((v) => `${v.chiave}: ${v.testo}`);

describe("parole dell'app nei testi italiani", () => {
  it("non si dice «onda»: si parte «per lega»", () => {
    expect(trovate(it_, /\bond[ae]\b/i)).toEqual([]);
  });

  it("non si dice «Livello»: il livello di partecipazione è la «Tappa»", () => {
    // «persone del tuo livello» (quanto vai forte, in minuscolo) è italiano corrente e resta; qui si cerca il termine
    // di gioco: «Livello» con la maiuscola, oppure «livello 3», «livelli sbloccati»…
    expect(trovate(it_, /\bLivell[oi]\b/)).toEqual([]);
    expect(trovate(it_, /\blivell[oi]\s+(\d|\{)/i)).toEqual([]);
    expect(trovate(it_, /\b(nuovo|prossimo|sali(re)? di) livello\b/i)).toEqual([]);
  });

  it("il rating non si chiama «punteggio» (nei club sì: lì è la parola delle regole)", () => {
    // Escluse le chiavi dei club (`club.…`, compreso il pannello admin dei club in `club.admin.…`): il «punteggio
    // club» = migliori 5 rating + 10 punti per gara finita è il nome scritto in docs/01-prodotto-e-regole.md.
    const fuoriDaiClub = it_.filter((v) => !v.chiave.startsWith("club."));
    expect(trovate(fuoriDaiClub, /punteggi[oa]/i)).toEqual([]);
    // E dentro i club «punteggio» c'è davvero, così l'esclusione qui sopra non nasconde un dizionario cambiato.
    expect(trovate(it_.filter((v) => v.chiave.startsWith("club.")), /punteggio/i).length).toBeGreaterThan(0);
  });

  it("le leghe hanno i loro nomi, uguali nelle due lingue, e la Tappa in inglese è «Stage»", () => {
    expect(appDict.it.leagues).toEqual({ valle: "Valle", collina: "Collina", passo: "Passo", cresta: "Cresta", vetta: "Vetta", peaq: "PEAQ" });
    expect(appDict.en.leagues).toEqual(appDict.it.leagues);
    expect(trovate(en, /\bLevel\s+(\d|\{)/)).toEqual([]);
    expect(appDict.en.res.stage).toBe("Stage {n}");
    expect(appDict.it.res.stage).toBe("Tappa {n}");
  });
});

describe("italiano e inglese", () => {
  it("hanno le stesse identiche chiavi (anche dentro gli elenchi)", () => {
    const soloIt = it_.map((v) => v.chiave).filter((k) => !en.some((v) => v.chiave === k));
    const soloEn = en.map((v) => v.chiave).filter((k) => !it_.some((v) => v.chiave === k));
    expect({ soloIt, soloEn }).toEqual({ soloIt: [], soloEn: [] });
    expect(it_.length).toBeGreaterThan(1000);
  });

  it("nessun testo è vuoto, salvo dove lo è in tutte e due le lingue", () => {
    const perChiave = new Map(en.map((v) => [v.chiave, v.testo]));
    // Unica eccezione voluta: l'avviso «questo documento è in italiano», che si mostra solo a chi legge in inglese.
    expect(it_.filter((v) => (v.testo.trim() === "") !== ((perChiave.get(v.chiave) ?? "").trim() === "")).map((v) => v.chiave)).toEqual(["legal.italianOnly"]);
  });

  it("ogni testo ha gli stessi segnaposto nelle due lingue ({n}, {name}, {league}…)", () => {
    const segnaposto = (s: string) => [...new Set(s.match(/\{[a-zA-Z]+\}/g) ?? [])].sort().join(" ");
    const perChiave = new Map(en.map((v) => [v.chiave, v.testo]));
    const diversi = it_.filter((v) => perChiave.has(v.chiave) && segnaposto(v.testo) !== segnaposto(perChiave.get(v.chiave)!))
      .map((v) => `${v.chiave}: it [${segnaposto(v.testo)}] en [${segnaposto(perChiave.get(v.chiave)!)}]`);
    expect(diversi).toEqual([]);
  });
});

describe("le guide dicono le regole di docs/01-prodotto-e-regole.md", () => {
  const g = appDict.it.guide;

  it("premi delle Tappe: gli stessi dieci, alle stesse Tappe", () => {
    expect(g.stage.prizes.map((p) => `${p.s} ${p.t}`)).toEqual([
      "2 Prossima gara a metà prezzo", "3 Iscrizione anticipata di 24 h", "5 Priorità in lista d'attesa", "6 Annulli gratis fino a 24 h prima", "8 Una gara a metà prezzo",
      "10 Maglia PEAQ in regalo", "12 Una gara gratis", "15 Iscrizione anticipata di 48 h", "18 Un'altra gara gratis", "20 Numero di pettorale da 51 a 100",
    ]);
    expect(appDict.en.guide.stage.prizes.map((p) => p.s)).toEqual(g.stage.prizes.map((p) => p.s));
  });

  it("come si guadagnano gli XP (regole versione 4): 100 a gara finita, 5 o 1 per km, 60/40/25 sul podio, 1 per punto di rating fino a 50, i bonus", () => {
    expect(Object.fromEntries(g.stage.earn.map((e) => [e.t, e.v]))).toEqual({
      "Gara finita": "+100", "Ogni km di gara (corsa / bici)": "+5 / +1", "Podio nella tua partenza": "+60 / +40 / +25", "Punti rating guadagnati": "+1 l'uno (max 50)",
      "Prima gara in assoluto": "+100", "Promozione di lega": "+150", "Un amico finisce la prima gara": "+100", "Partito ma non arrivato": "+30",
    });
    expect(appDict.en.guide.stage.earn.map((e) => e.v)).toEqual(g.stage.earn.map((e) => e.v.replace("l'uno", "each")));
  });

  it("protezioni del rating (regole versione 4): 3 gare senza retrocedere, 50 punti sotto la soglia, mai più di 100 sotto la partenza, +5 nelle prime 5 gare con rating", () => {
    const testo = g.rating.items.map((x) => x.d).join(" ");
    expect(testo).toContain("Dopo una promozione non puoi retrocedere per 3 gare");
    expect(testo).toContain("retrocedi solo 50 punti sotto la soglia della lega");
    expect(testo).toContain("non scende mai più di 100 sotto quello di partenza");
    expect(testo).toContain("almeno 5 classificati");
    expect(testo).toContain("Nelle prime 3 gare che muovono il rating si muove più in fretta");
    expect(testo).toContain("Nelle prime 5 hai anche +5 se arrivi al traguardo");
    expect(testo).toContain("il tempo dichiarato si può correggere fino alla tua prima gara");
    expect(testo).toContain("Conta solo la posizione, non il tempo");
  });

  it("i tempi promessi: 12 ore per un posto offerto, lobby da 24 ore prima, messaggi di 500 caratteri", () => {
    expect(appDict.it.reg.waitBody).toContain("avrai fino a 12 ore per prenderlo, mai oltre la chiusura delle iscrizioni");
    expect(appDict.it.inbox.offer).toContain("hai fino a 12 ore");
    expect(appDict.it.lobby.opensTbd).toBe("La lobby apre 24 ore prima del via");
    expect(appDict.it.lobby.errors.tooLong).toContain("500 caratteri");
  });
});

describe("pulsanti con la sola iniziale maiuscola", () => {
  // I testi che sono di sicuro pulsanti: l'ultima parte della chiave dice cosa fanno. Non tutti i pulsanti dell'app
  // (molti hanno chiavi qualsiasi), ma abbastanza da accorgersi se qualcuno comincia a scrivere «Conferma Iscrizione».
  const PULSANTE = /(^|\.)(cta\w*|confirm\w*|cancel(Yes|No)?|save|send|publish|accept|reject|signup|waitlist|decline|leave(Yes|No|Stay)?|payNow|retry|continue|skip|close|back|logout|delete\w*|copy|share\w*|join\w*|ask\w*|createBtn|createCta|unpublish|allFinished|apply|choose|change|template|mark\w+|paidCta|checkIn|undo|scan|enter|pick|find|toEvent|open\w*|goToClub|notNow|showAgain|unblock|report\w*|accept|declineYes|routeShow|routeOpen|showCode|hideCode)$/;
  // Nomi propri e sigle che vogliono la maiuscola anche in mezzo alla frase; «Pagamenti» e «Utenti» sono i nomi di due
  // pagine del pannello («Apri in Pagamenti»).
  const NOMI = ["PEAQ", "QR", "CSV", "XP", "Komoot", "Tappa", "Tappe", "Privacy", "WhatsApp", "Instagram", "Strava", "Google", "Apple", "Pagamenti", "Utenti"];

  it("in italiano: maiuscola solo all'inizio (o dopo un punto), nomi propri a parte", () => {
    // `shareText` non è un pulsante: è la frase che accompagna un link condiviso («… · PEAQ Race»).
    const pulsanti = it_.filter((v) => PULSANTE.test(v.chiave) && !v.chiave.endsWith("shareText") && v.testo.length <= 40 && !/[.?!:]\s/.test(v.testo));
    expect(pulsanti.length).toBeGreaterThan(80);
    const sbagliati = pulsanti.filter((v) => {
      const parole = v.testo.replace(/[«»"'’(){}·]/g, " ").split(/\s+/).filter(Boolean);
      // Tutto maiuscolo («ANNULLA») o una parola dopo la prima con la maiuscola («Conferma Iscrizione»).
      const urlato = v.testo.length > 4 && v.testo === v.testo.toUpperCase() && /[A-Z]{4,}/.test(v.testo) && !NOMI.includes(v.testo);
      return urlato || parole.slice(1).some((p) => /^[A-ZÀ-Ý]/.test(p) && !NOMI.some((n) => p.startsWith(n)));
    }).map((v) => `${v.chiave}: ${v.testo}`);
    expect(sbagliati).toEqual([]);
  });

  it("in italiano: cominciano con la maiuscola", () => {
    const minuscoli = it_.filter((v) => PULSANTE.test(v.chiave) && v.testo.length <= 40 && /^[a-zà-ý]/.test(v.testo)).map((v) => `${v.chiave}: ${v.testo}`);
    expect(minuscoli).toEqual([]);
  });
});
