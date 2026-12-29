import { rpc, type DbFunction } from "@/lib/app/rpc";
import { detectLang } from "@/lib/app/i18n";

/**
 * The phone's address for push notifications (docs/sql/51). The website never calls this: the iPhone app does, once
 * Apple has given it a token and the athlete has said yes to notifications:
 *
 *   PushNotifications.addListener("registration", ({ value }) => void pushDevices.register(value));
 *
 * The token is kept on the phone too, so that signing out can take it off the account. Neither call ever throws:
 * notifications are an extra, and the app must work the same without them (App Store rule 4.5.4).
 */
const KEY = "peaq-push-token";
const stored = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };

export const pushDevices = {
  /** Saves (or refreshes) this phone for the signed-in athlete. True when the database took it. */
  async register(token: string, platform: "ios" | "android" = "ios"): Promise<boolean> {
    const t = token.trim();
    if (!t) return false;
    try {
      const { error } = await rpc("register_push_device" as DbFunction, { _token: t, _platform: platform, _locale: detectLang() });
      if (error) return false;
      try { localStorage.setItem(KEY, t); } catch { /* no storage: sign-out just won't find it */ }
      return true;
    } catch { return false; }
  },
  /** Takes this phone off the account, before signing out: the next person on this phone gets no notification of mine. */
  async unregister(): Promise<void> {
    const t = stored();
    if (!t) return;
    try { await rpc("unregister_push_device" as DbFunction, { _token: t }); } catch { /* offline: the next sign-in moves the token anyway */ }
    try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
  },
};
