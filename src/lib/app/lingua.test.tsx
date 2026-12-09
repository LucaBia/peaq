import { afterEach, describe, expect, it } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { LangProvider, useLang } from "@/lib/i18n";
import { AppLangProvider, detectLang, pickLang, useAppLang } from "./i18n";

/** Lingua alla prima apertura (9 dicembre): la scelta salvata vince, altrimenti la lingua del telefono. */
describe("pickLang", () => {
  it("la scelta salvata vince sempre", () => {
    expect(pickLang("it", ["en-US"])).toBe("it");
    expect(pickLang("en", ["it-IT"])).toBe("en");
  });
  it("senza scelta: inglese se la prima lingua del telefono comincia con en", () => {
    expect(pickLang(null, ["en-GB", "it"])).toBe("en");
    expect(pickLang(undefined, ["EN"])).toBe("en");
    expect(pickLang(null, [], "en-US")).toBe("en");
    expect(pickLang(null, undefined, "en")).toBe("en");
  });
  it("senza scelta: italiano per tutto il resto", () => {
    expect(pickLang(null, ["it-IT"])).toBe("it");
    expect(pickLang(null, ["fr-FR", "en"])).toBe("it");
    expect(pickLang(null, [], "de")).toBe("it");
    expect(pickLang(null, undefined, undefined)).toBe("it");
    expect(pickLang("xx", ["it"])).toBe("it");
  });
});

describe("lingua del telefono nei provider", () => {
  const telefono = (languages: string[]) => {
    Object.defineProperty(window.navigator, "languages", { configurable: true, get: () => languages });
    Object.defineProperty(window.navigator, "language", { configurable: true, get: () => languages[0] });
  };
  afterEach(() => { cleanup(); localStorage.clear(); telefono(["it-IT", "it"]); document.documentElement.lang = ""; });

  function Mostra() {
    const a = useAppLang(), l = useLang();
    return <div><p>app:{a.lang}</p><p>landing:{l.lang}</p><button onClick={() => a.setLang("it")}>scegli it</button></div>;
  }
  const monta = () => render(<AppLangProvider><LangProvider><Mostra /></LangProvider></AppLangProvider>);

  it("telefono inglese e nessuna scelta: app, landing, html lang e titolo passano all'inglese, senza scrivere la chiave", () => {
    telefono(["en-US"]);
    expect(detectLang()).toBe("en");
    monta();
    expect(screen.getByText("app:en")).toBeTruthy();
    expect(screen.getByText("landing:en")).toBeTruthy();
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toMatch(/^PEAQ — Running and cycling races/);
    expect(localStorage.getItem("peaq-lang")).toBeNull();
  });

  it("la scelta con l'interruttore vince sul telefono e si salva", () => {
    telefono(["en-US"]);
    monta();
    fireEvent.click(screen.getByText("scegli it"));
    expect(screen.getByText("app:it")).toBeTruthy();
    expect(localStorage.getItem("peaq-lang")).toBe("it");
    cleanup();
    monta();
    expect(screen.getByText("app:it")).toBeTruthy();
  });

  it("telefono italiano: resta italiano e non scrive niente", () => {
    monta();
    expect(screen.getByText("app:it")).toBeTruthy();
    expect(localStorage.getItem("peaq-lang")).toBeNull();
  });
});
