/** Il router finto delle prove sa disegnare anche i link fatti con `createLink` (come `ButtonLink`). */
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ButtonLink } from "@/components/app/ui";
import { mostraPagina } from "./aiuti";

vi.mock("@tanstack/react-router", async (vero) => (await import("@/test/routerFinto")).routerFinto(await vero()));

describe("Router finto", () => {
  it("ButtonLink diventa un link con l'indirizzo, senza router vero", () => {
    mostraPagina(<ButtonLink to="/app/events/$eventId" params={{ eventId: "night" }} variant="ghost">Torna alla gara</ButtonLink>);
    expect(screen.getByRole("link", { name: "Torna alla gara" })).toHaveAttribute("href", "/app/events/night");
  });
});
