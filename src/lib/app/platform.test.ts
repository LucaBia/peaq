import { afterEach, describe, expect, it } from "vitest";
import { PUBLIC_URL, isNativeApp, nativeQrScanner, setNativeQrScanner, siteOrigin } from "./platform";

const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
afterEach(() => { delete w.Capacitor; setNativeQrScanner(null); });

describe("sito o app", () => {
  it("nel browser non è l'app, e i link usano l'indirizzo della pagina", () => {
    expect(isNativeApp()).toBe(false);
    expect(siteOrigin()).toBe(window.location.origin);
  });

  it("il sito aperto con Capacitor nel browser (anteprima) non è l'app", () => {
    w.Capacitor = { isNativePlatform: () => false };
    expect(isNativeApp()).toBe(false);
    expect(siteOrigin()).toBe(window.location.origin);
  });

  it("dentro l'app i link che escono dal telefono puntano al sito pubblico", () => {
    w.Capacitor = { isNativePlatform: () => true };
    expect(isNativeApp()).toBe(true);
    expect(siteOrigin()).toBe(PUBLIC_URL);
    expect(PUBLIC_URL).toMatch(/^https:\/\/[^/]+$/);
  });

  it("il lettore del QR del telefono si registra una volta e si può togliere", async () => {
    expect(nativeQrScanner()).toBeNull();
    setNativeQrScanner(async () => "PEAQ:abc123");
    expect(await nativeQrScanner()?.()).toBe("PEAQ:abc123");
    setNativeQrScanner(null);
    expect(nativeQrScanner()).toBeNull();
  });
});
