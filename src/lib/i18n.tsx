import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAppLang } from "@/lib/app/i18n";

export type Lang = "it" | "en";

const it = {
  meta: { title: "PEAQ — Gare di corsa e bici, divise per lega", description: "Gare di corsa e bici divise per lega, a Milano e Padova. Un pettorale tuo per sempre, un rating per sport e una lega che decide con chi parti. Crea il tuo pettorale." },
  nav: { how: "Come funziona", leagues: "Leghe", stages: "Tappe", clubs: "Club", races: "Gare", login: "Accedi", cta: "Crea il pettorale", app: "Apri l'app", download: "Scarica l'app", menu: "Apri menu", close: "Chiudi menu", lang: "Cambia lingua" },
  hero: {
    eyebrow: "Corsa e bici · Milano e Padova", title: "Gareggia nella tua lega.\nPuntando alla vetta.",
    sub: "PEAQ organizza gare di corsa e bici divise per lega. Hai un pettorale tuo per sempre e un rating che sale quando batti chi è più forte.",
    cta: "Crea il tuo pettorale", cta2: "Come funziona",
    maker: { title: "Prova il tuo pettorale", name: "Nome utente", namePh: "il tuo nome", shuffle: "Cambia numero", league: "Lega", note: "È un'anteprima. Il numero vero lo scegli alla registrazione, da 101 a 999, ed è tuo per sempre." },
  },
  how: {
    eyebrow: "Come funziona", title: "Dal pettorale\nalla classifica",
    steps: [
      { t: "Crea il tuo pettorale", d: "Scegli un numero da 101 a 999. È tuo per sempre e prende il colore della tua lega." },
      { t: "Iscriviti a una gara", d: "Gare brevi di corsa e bici nella tua città. Ti iscrivi dall'app in pochi tocchi." },
      { t: "Parti con la tua lega", d: "Al via sei con chi va come te. Nessuno resta solo in fondo, nessuno vince senza faticare." },
      { t: "Sali in classifica", d: "Dopo ogni gara cambiano il rating, la lega e la tua posizione in città." },
    ],
  },
  screens: {
    eyebrow: "L'app", title: "Tre schede,\ntutto qui", title4: "Quattro schede,\ntutto qui", sub: "Sono le schermate vere dell'app, con atleti di esempio.", one: "Schermata dell'app PEAQ",
    items: [{ t: "Profilo", d: "Il tuo pettorale, il rating, la lega e la Tappa." }, { t: "Classifiche", d: "La montagna della tua città, da salire lega dopo lega." }, { t: "Eventi", d: "Trovi una gara, ti iscrivi e confermi la presenza." }, { t: "Club", d: "Entri nel club degli amici o crei il tuo, e scalate insieme la classifica." }],
    clubs: ["Ci troviamo il martedì sera sull'argine. Tutti i passi sono benvenuti.", "Lunghi la domenica mattina, poi caffè. Aperto a tutti.", "Ripetute in pista il giovedì: si parte per lega."],
    sticky: "Crea il pettorale",
  },
  sports: { title: "Corsa e bici.\nUn rating per ognuna.", text: "Puoi gareggiare in tutte e due: hai un rating e una lega separati per sport.", run: "Corsa", bike: "Bici", runMeta: "Rating corsa", bikeMeta: "Rating bici" },
  leagues: {
    eyebrow: "Rating e leghe", title: "Sei leghe,\ndalla Valle a PEAQ", sub: "Il rating va da 0 a 1000 e decide la tua lega. Sposta il cursore e guarda dove saresti.",
    rating: "Rating", range: "Rating {r}", you: "Tu",
    facts: [
      { t: "Sali se batti chi è più forte", d: "Sali quando arrivi davanti a chi ha un rating più alto, scendi quando arrivi dietro a chi ne ha uno più basso." },
      { t: "Conta la posizione, non il tempo", d: "Così ogni percorso è equo, in salita come in pianura." },
    ],
    // Tolto dal sito l'11 dicembre (si può rimettere in «facts»).
    factsLater: [{ t: "Promozioni protette", d: "Dopo una promozione hai tre gare senza poter retrocedere." }],
  },
  stages: {
    eyebrow: "Tappe e premi", title: "Più gareggi,\npiù sblocchi", sub: "Ogni gara ti dà XP. La Tappa sale e non scende mai, e le Tappe sbloccano premi.",
    stage: "Tappa", earnTitle: "Come guadagni XP",
  },
  raceDay: {
    eyebrow: "Il giorno di gara", title: "Tutto nell'app,\ndal briefing ai risultati",
    steps: [
      { t: "Lobby", d: "Da 24 ore prima: briefing, griglie di partenza per lega e chat tra gli iscritti." },
      { t: "Check-in con il QR", d: "Arrivi, mostri il QR dell'app allo staff e ritiri il pettorale." },
      { t: "Partenza per lega", d: "Si parte divisi per lega, una dopo l'altra." },
      { t: "Risultati", d: "Posizione, rating e XP arrivano nell'app dopo la gara." },
    ],
    rules: ["Iscrizioni aperte 4 settimane prima", "Annulli gratis fino a 48 ore prima", "Lista d'attesa: se si libera un posto hai fino a 12 ore per prenderlo", "Rimborso se la gara viene annullata"],
  },
  rank: {
    eyebrow: "Classifiche", title: "La classifica\ndella tua città", sub: "Una classifica per sport in ogni città. Segui gli amici e guarda chi hai davanti.",
    sample: "Dati di esempio", sport: "Sport", run: "Corsa", bike: "Bici", you: "Tu", toPass: "{n} punti per superare {name}",
  },
  community: {
    eyebrow: "Club e amici", title: "Più bello\nin compagnia",
    sub: "Crea il tuo club o entra in quello degli amici. Da tre membri entra nella classifica della città.",
    maker: {
      title: "Prova il tuo club", name: "Nome del club", namePh: "Il tuo club", color: "Colore", city: "Padova", run: "Corsa",
      members: "Membri", less: "Un membro in meno", more: "Un membro in più", member1: "1 membro", memberN: "{n} membri", captain: "Tu sei il capitano",
      missing1: "Ancora 1 membro e il club entra in classifica", missingN: "Ancora {n} membri e il club entra in classifica", ranked: "{r}° club a Padova",
      note: "È un'anteprima. Il club vero lo crei nell'app, scheda Club.",
    },
    tabsLabel: "Cosa c'è in un club",
    tabs: {
      board: { t: "Bacheca", d: "Capitano e vice scrivono ai membri. Dopo ogni gara arriva il riepilogo del club.",
        post: "Martedì alle 19 ritrovo al ponte delle Chiuse. Chi viene?", postBy: "Capitano · oggi", recap: "4 di noi al traguardo, 2 podi", recapPts: "+40 punti club" },
      events: { t: "Uscite", d: "Allenamenti insieme, solo per i membri. Non contano per il rating.",
        outing: "Lento sull'argine", when: "Mar 19:00 · 8 km · 6:00/km", going: "6 vengono", members: "Solo membri" },
      rank: { t: "Classifica", d: "Contano i migliori cinque rating dei membri, più 10 punti per ogni gara finita negli ultimi 6 mesi.",
        under: "Sotto i 3 membri: non ancora in classifica", you: "Tu" },
    },
    clubs: ["Argine Runners", "Bassanello Crew", "Portello Track"],
    club: { t: "Club", d: "Crea il tuo club o entra in quello degli amici. Da tre membri il club entra in classifica: contano i migliori cinque rating e ogni gara finita.", items: ["Capitano, vice e membri", "Bacheca del club", "Uscite riservate ai membri"] },
    invite: { t: "Invita un amico", d: "Hai un link personale. Quando il tuo amico finisce la prima gara tu ricevi una gara gratis e 100 XP, lui ha la prima gara a metà prezzo.", you: "Tu", friend: "Amico", youGet: "Gara gratis · +100 XP", friendGets: "Prima gara a metà prezzo", note: "Fino a tre gare gratis all'anno." },
  },
  first: {
    eyebrow: "Prima gara", title: "Gara pilota", place: "Le Chiuse, Padova", invite: "Su invito", date: "Domenica 31 gennaio 2027 · 15:30",
    text: "Una staffetta a squadre sull'argine: cinque squadre da cinque, un giro a testa, dai più veloci ai più lenti. Vince la squadra, e ognuno ha il suo tempo.",
    facts: ["5 squadre da 5", "Un giro da 2,4 km", "Via alle 16:05", "Vale per il rating"],
    cities: "Poi le gare aperte a tutti, a partire da", city1: "Milano", city2: "Padova",
  },
  final: { title: "Il tuo pettorale\nti aspetta", sub: "Crea l'account, scegli il numero e sei pronto per la prima gara.", cta: "Crea il tuo pettorale", have: "Hai già un account?", login: "Accedi" },
  marquee: { pause: "Pausa", play: "Riprendi", label: "Scorrimento delle leghe" },
  footer: { tagline: "Reach your peaq", privacy: "Privacy", terms: "Termini", cookie: "Cookie", rights: "Tutti i diritti riservati.", adults: "Per atleti dai 18 anni in su." },
};

const en: typeof it = {
  meta: { title: "PEAQ — Running and cycling races, split by league", description: "Running and cycling races split by league, in Milan and Padua. A bib that is yours for good, a rating per sport and a league that decides who you start with. Create your bib." },
  nav: { how: "How it works", leagues: "Leagues", stages: "Stages", clubs: "Clubs", races: "Races", login: "Log in", cta: "Create your bib", app: "Open the app", download: "Download the app", menu: "Open menu", close: "Close menu", lang: "Change language" },
  hero: {
    eyebrow: "Running and cycling · Milan and Padua", title: "Race in your league.\nAiming for the peak.",
    sub: "PEAQ organises running and cycling races split by league. You get a bib that is yours for good and a rating that goes up when you beat stronger athletes.",
    cta: "Create your bib", cta2: "How it works",
    maker: { title: "Try your bib", name: "Username", namePh: "your name", shuffle: "Change number", league: "League", note: "This is a preview. You choose your real number when you sign up, from 101 to 999, and it is yours for good." },
  },
  how: {
    eyebrow: "How it works", title: "From your bib\nto the rankings",
    steps: [
      { t: "Create your bib", d: "Choose a number from 101 to 999. It is yours for good and takes the colour of your league." },
      { t: "Register for a race", d: "Short running and cycling races in your city. You register from the app in a few taps." },
      { t: "Start with your league", d: "At the start you are with people at your level. Nobody is left alone at the back, nobody wins without a fight." },
      { t: "Climb the rankings", d: "After every race your rating, your league and your position in the city change." },
    ],
  },
  screens: {
    eyebrow: "The app", title: "Three tabs,\nthat's all", title4: "Four tabs,\nthat's all", sub: "These are the real screens of the app, with sample athletes.", one: "PEAQ app screen",
    items: [{ t: "Profile", d: "Your bib, your rating, your league and your Stage." }, { t: "Rankings", d: "The mountain of your city, to climb league after league." }, { t: "Events", d: "Find a race, register and confirm you'll be there." }, { t: "Clubs", d: "Join your friends' club or create your own, and climb the rankings together." }],
    clubs: ["We meet on Tuesday evenings on the riverbank. Every pace is welcome.", "Long runs on Sunday mornings, then coffee. Open to all.", "Track repeats on Thursdays: we start by league."],
    sticky: "Create your bib",
  },
  sports: { title: "Running and cycling.\nA rating for each.", text: "You can race in both: you have a separate rating and league for each sport.", run: "Running", bike: "Cycling", runMeta: "Running rating", bikeMeta: "Cycling rating" },
  leagues: {
    eyebrow: "Rating and leagues", title: "Six leagues,\nfrom Valle to PEAQ", sub: "Your rating goes from 0 to 1000 and decides your league. Move the slider and see where you would be.",
    rating: "Rating", range: "Rating {r}", you: "You",
    facts: [
      { t: "You go up when you beat stronger athletes", d: "You go up when you finish ahead of someone with a higher rating, and down when you finish behind someone with a lower one." },
      { t: "Position counts, not time", d: "So every course is fair, uphill or flat." },
    ],
    factsLater: [{ t: "Protected promotions", d: "After a promotion you get three races with no relegation." }],
  },
  stages: {
    eyebrow: "Stages and prizes", title: "The more you race,\nthe more you unlock", sub: "Every race gives you XP. Your Stage goes up and never comes down, and Stages unlock prizes.",
    stage: "Stage", earnTitle: "How you earn XP",
  },
  raceDay: {
    eyebrow: "Race day", title: "All in the app,\nfrom briefing to results",
    steps: [
      { t: "Lobby", d: "From 24 hours before: briefing, start grids by league and a chat for everyone registered." },
      { t: "QR check-in", d: "You arrive, show the app's QR to the staff and collect your bib." },
      { t: "Start by league", d: "Leagues start separately, one after the other." },
      { t: "Results", d: "Position, rating and XP arrive in the app after the race." },
    ],
    rules: ["Registration opens 4 weeks before", "Free cancellation up to 48 hours before", "Waiting list: if a spot opens you have up to 12 hours to take it", "Refund if the race is cancelled"],
  },
  rank: {
    eyebrow: "Rankings", title: "Your city's\nrankings", sub: "One ranking per sport in every city. Follow your friends and see who is ahead of you.",
    sample: "Sample data", sport: "Sport", run: "Running", bike: "Cycling", you: "You", toPass: "{n} points to pass {name}",
  },
  community: {
    eyebrow: "Clubs and friends", title: "Better\ntogether",
    sub: "Create your club or join your friends'. From three members it enters the city rankings.",
    maker: {
      title: "Try your club", name: "Club name", namePh: "Your club", color: "Colour", city: "Padua", run: "Running",
      members: "Members", less: "One member less", more: "One member more", member1: "1 member", memberN: "{n} members", captain: "You are the captain",
      missing1: "1 more member and the club enters the rankings", missingN: "{n} more members and the club enters the rankings", ranked: "Club no. {r} in Padua",
      note: "This is a preview. You create the real club in the app, Clubs tab.",
    },
    tabsLabel: "What's in a club",
    tabs: {
      board: { t: "Board", d: "The captain and the vice-captain write to the members. After every race the club gets its recap.",
        post: "Tuesday at 7 pm we meet at the Chiuse bridge. Who's coming?", postBy: "Captain · today", recap: "4 of us at the finish, 2 podiums", recapPts: "+40 club points" },
      events: { t: "Outings", d: "Training together, for members only. They don't count for the rating.",
        outing: "Easy run on the riverbank", when: "Tue 7:00 pm · 8 km · 6:00/km", going: "6 going", members: "Members only" },
      rank: { t: "Rankings", d: "The best five ratings of the members count, plus 10 points for every race finished in the last 6 months.",
        under: "Under 3 members: not ranked yet", you: "You" },
    },
    clubs: ["Argine Runners", "Bassanello Crew", "Portello Track"],
    club: { t: "Clubs", d: "Create your club or join your friends'. From three members the club enters the rankings: the best five ratings count, and so does every race finished.", items: ["Captain, vice-captain and members", "Club board", "Outings for members only"] },
    invite: { t: "Invite a friend", d: "You have a personal link. When your friend finishes their first race you get a free race and 100 XP, and they get their first race at half price.", you: "You", friend: "Friend", youGet: "Free race · +100 XP", friendGets: "First race at half price", note: "Up to three free races a year." },
  },
  first: {
    eyebrow: "First race", title: "Pilot race", place: "Le Chiuse, Padua", invite: "Invite only", date: "Sunday 31 January 2027 · 3:30 pm",
    text: "A team relay on the riverbank: five teams of five, one lap each, from the fastest to the slowest. The team wins, and everyone gets their own time.",
    facts: ["5 teams of 5", "One 2.4 km lap", "Start at 4:05 pm", "Counts for your rating"],
    cities: "Then races open to everyone, starting from", city1: "Milan", city2: "Padua",
  },
  final: { title: "Your bib\nis waiting", sub: "Create your account, choose your number and you are ready for your first race.", cta: "Create your bib", have: "Already have an account?", login: "Log in" },
  marquee: { pause: "Pause", play: "Resume", label: "Leagues ticker" },
  footer: { tagline: "Reach your peaq", privacy: "Privacy", terms: "Terms", cookie: "Cookies", rights: "All rights reserved.", adults: "For athletes aged 18 and over." },
};

export const dict = { it, en };
export type Dict = typeof it;

const Ctx = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({ lang: "it", t: it, setLang: () => {} });

/** The landing follows the app's language (same "peaq-lang" choice), so the pieces shared with the app switch together. */
export function LangProvider({ children }: { children: ReactNode }) {
  const app = useAppLang();
  // Same rule as the app (saved choice, else the phone's language, never written until chosen): it follows the app's value.
  const [lang, setLangState] = useState<Lang>("it");
  useEffect(() => { setLangState(app.lang); }, [app.lang]);
  useEffect(() => {
    document.title = dict[lang].meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", dict[lang].meta.description);
  }, [lang]);
  const setLang = (l: Lang) => { setLangState(l); app.setLang(l); };
  return <Ctx.Provider value={{ lang, t: dict[lang], setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
