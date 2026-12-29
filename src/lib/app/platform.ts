/**
 * Where the app is running: the website in a browser, or inside the iPhone app (Capacitor). One place for the few
 * things that differ, so the screens never ask "am I native?" on their own. Nothing here needs Capacitor installed:
 * the website simply never sees `window.Capacitor`.
 */

/** The public address of the site, for the links that leave the device (emails, invites, shares). */
export const PUBLIC_URL = (() => {
  const v = String(import.meta.env["VITE_PUBLIC_URL"] ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\/[^/]/.test(v) ? v : "https://peaqrace.com";
})();

/**
 * The page of the app on the App Store (`VITE_APP_STORE_URL`, set in Cloudflare the day the app is published). While
 * it is empty the site sends people to the web app, as today; once it is there the main buttons of the site become
 * «Scarica l'app» and point to it (src/components/peaq/Cta.tsx). Only an apps.apple.com address is accepted.
 */
export const APP_STORE_URL = (() => {
  const v = String(import.meta.env["VITE_APP_STORE_URL"] ?? "").trim();
  return /^https:\/\/apps\.apple\.com\/[^\s]+$/.test(v) ? v : "";
})();

type CapacitorGlobal = { isNativePlatform?: () => boolean };
const capacitor = () => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

/** True inside the iPhone app. Capacitor puts `window.Capacitor` in the page before any of our code runs. */
export const isNativeApp = (): boolean => capacitor()?.isNativePlatform?.() === true;

/**
 * The address to write in a link someone else will open (email confirmation, password reset, share, invite, calendar).
 * In a browser it is the address of the page; inside the app that would be `capacitor://localhost`, which nobody else
 * can open, so it is the public site (the app then opens it through its universal links).
 */
export const siteOrigin = (): string => (isNativeApp() || typeof window === "undefined" ? PUBLIC_URL : window.location.origin);

/**
 * The QR reader of the phone. The website reads QR codes with the browser where it can (`BarcodeDetector`); the web
 * view of an iPhone app can't, so the native shell registers its own reader here, once, at start-up:
 *
 *   setNativeQrScanner(async () => (await BarcodeScanner.scan()).barcodes[0]?.rawValue ?? null);
 *
 * It resolves with the text of the code, or null when the staff closes the camera without reading one; it rejects
 * when the camera can't be used (permission refused).
 */
export type NativeQrScanner = () => Promise<string | null>;
let qrScanner: NativeQrScanner | null = null;
export const setNativeQrScanner = (scan: NativeQrScanner | null) => { qrScanner = scan; };
export const nativeQrScanner = (): NativeQrScanner | null => qrScanner;
