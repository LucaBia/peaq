import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/app/rpc", () => ({ rpc: (...a: unknown[]) => rpc(...a) }));

import { pushDevices } from "./push";

beforeEach(() => { rpc.mockReset(); localStorage.clear(); });

describe("telefono per le notifiche push", () => {
  it("registra il telefono e lo ricorda, per toglierlo all'uscita", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await pushDevices.register("  token-di-apple  ")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("register_push_device", expect.objectContaining({ _token: "token-di-apple", _platform: "ios" }));
    await pushDevices.unregister();
    expect(rpc).toHaveBeenLastCalledWith("unregister_push_device", { _token: "token-di-apple" });
    rpc.mockClear();
    await pushDevices.unregister();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sul sito (nessun telefono registrato) l'uscita non chiama il database", async () => {
    await pushDevices.unregister();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("se il database rifiuta o manca la rete non lancia errori e non ricorda niente", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "invalid_token" } });
    expect(await pushDevices.register("x")).toBe(false);
    rpc.mockRejectedValue(new Error("offline"));
    expect(await pushDevices.register("token-di-apple")).toBe(false);
    rpc.mockClear();
    await pushDevices.unregister();
    expect(rpc).not.toHaveBeenCalled();
    expect(await pushDevices.register("   ")).toBe(false);
  });
});
