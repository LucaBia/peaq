/**
 * Accessibilità dei pezzi comuni dell'app (ui.tsx e l'interruttore di components/ui): nomi letti ad alta voce, ruoli,
 * stati e fogli. Le pagine li usano tutti, quindi qui basta provarli una volta.
 */
import { useState } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Switch } from "@/components/ui/switch";
import { mostra, mostraPagina } from "@/test/aiuti";
import { ReportReasonForm } from "./ReportReason";
import { AppFrame, ButtonLink, Checkbox, Field, Loading, OptionList, PasswordInput, SelectButton, Sheet } from "./ui";

function SceltaCitta() {
  const [aperto, setAperto] = useState(false);
  const [citta, setCitta] = useState<string | null>(null);
  return (
    <AppFrame>
      <Field id="city" label="Città"><SelectButton id="city" placeholder="Scegli" value={citta ?? undefined} onClick={() => setAperto(true)} /></Field>
      <Sheet open={aperto} onOpenChange={setAperto} title="Scegli la città">
        <OptionList options={[{ value: "Milano", label: "Milano" }, { value: "Padova", label: "Padova" }]} value={citta} onSelect={(v) => { setCitta(v); setAperto(false); }} />
      </Sheet>
    </AppFrame>
  );
}

describe("Componenti comuni", () => {
  it("il campo a scelta dice l'etichetta e il valore, e apre un foglio con un elenco che ha un nome", async () => {
    mostraPagina(<SceltaCitta />);
    const campo = screen.getByRole("button", { name: "Città Scegli" });
    expect(campo).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(campo);
    const foglio = await screen.findByRole("dialog", { name: "Scegli la città" });
    // Niente descrizione nascosta che ripeta il titolo.
    expect(foglio).not.toHaveAttribute("aria-describedby");
    const elenco = within(foglio).getByRole("listbox", { name: "Scegli la città" });
    fireEvent.click(within(elenco).getByRole("option", { name: "Padova" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Città Padova" })).toBeInTheDocument();
  });

  it("nell'elenco del foglio ci si sposta con le frecce, e Tab si ferma una volta sola", async () => {
    const opzioni = ["Milano", "Padova", "Verona"].map((v) => ({ value: v, label: v }));
    mostraPagina(<AppFrame><Sheet open onOpenChange={() => {}} title="Città"><OptionList options={opzioni} value="Padova" onSelect={() => {}} /></Sheet></AppFrame>);
    const elenco = await screen.findByRole("listbox", { name: "Città" });
    const [milano, padova, verona] = within(elenco).getAllByRole("option");
    expect([milano, padova, verona].map((o) => o!.tabIndex)).toEqual([-1, 0, -1]);
    padova!.focus();
    fireEvent.keyDown(padova!, { key: "ArrowDown" });
    expect(verona).toHaveFocus();
    fireEvent.keyDown(verona!, { key: "ArrowDown" });
    expect(verona).toHaveFocus();
    fireEvent.keyDown(verona!, { key: "Home" });
    expect(milano).toHaveFocus();
    fireEvent.keyDown(milano!, { key: "End" });
    expect(verona).toHaveFocus();
  });

  it("il motivo della segnalazione si sceglie anche con le frecce", () => {
    mostraPagina(<ReportReasonForm name="MarcoT" onSend={() => {}} />);
    const gruppo = screen.getByRole("radiogroup", { name: "Cosa non va?" });
    const [offese, spam] = within(gruppo).getAllByRole("radio");
    expect(offese!.tabIndex).toBe(0);
    offese!.focus();
    fireEvent.keyDown(offese!, { key: "ArrowDown" });
    expect(spam).toHaveFocus();
    expect(spam).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "Invia segnalazione" })).toBeEnabled();
  });

  it("il caricamento si annuncia con una parola, non solo con la rotella", () => {
    mostraPagina(<Loading page />);
    expect(screen.getByRole("status")).toHaveTextContent("Caricamento…");
  });

  it("il foglio si chiude con Esc", async () => {
    const chiudi = vi.fn();
    mostraPagina(<AppFrame><Sheet open onOpenChange={chiudi} title="Genere"><p>dentro</p></Sheet></AppFrame>);
    const foglio = await screen.findByRole("dialog", { name: "Genere" });
    fireEvent.keyDown(foglio, { key: "Escape" });
    expect(chiudi).toHaveBeenCalledWith(false);
  });

  it("la casella ha il nome del suo testo e si spunta", () => {
    function Prova() { const [ok, setOk] = useState(false); return <AppFrame><Checkbox id="ok" checked={ok} onChange={setOk}>Accetto i Termini</Checkbox></AppFrame>; }
    mostraPagina(<Prova />);
    const casella = screen.getByRole("checkbox", { name: "Accetto i Termini" });
    fireEvent.click(casella);
    expect(casella).toBeChecked();
  });

  it("la password si mostra con «Mostra» scritto nel campo, come in Figma", () => {
    mostraPagina(<AppFrame><Field id="pw" label="Password"><PasswordInput id="pw" /></Field></AppFrame>);
    const campo = screen.getByLabelText("Password") as HTMLInputElement;
    expect(campo.type).toBe("password");
    const mostra = screen.getByRole("button", { name: "Mostra password" });
    expect(mostra).toHaveTextContent("Mostra");
    fireEvent.click(mostra);
    expect(campo.type).toBe("text");
    expect(screen.getByRole("button", { name: "Nascondi password" })).toHaveTextContent("Nascondi");
  });

  it("il link con l'aspetto del pulsante è un link solo, senza un pulsante dentro", async () => {
    await mostra(<AppFrame><main><ButtonLink to="/app/events">Trova una gara</ButtonLink><ButtonLink to="/app" variant="outline">Indietro</ButtonLink></main></AppFrame>);
    const link = screen.getByRole("link", { name: "Trova una gara" });
    expect(link).toHaveAttribute("href", "/app/events");
    expect(link.className).toContain("rounded-full");
    expect(within(link).queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Indietro" }).className).toContain("border-foreground");
  });

  it("l'interruttore è uno «switch» con lo stato, e prende il nome dalla sua riga", () => {
    function Prova() { const [on, setOn] = useState(false); return <label htmlFor="news">Novità<Switch id="news" checked={on} onCheckedChange={setOn} /></label>; }
    mostraPagina(<Prova />);
    const interruttore = screen.getByRole("switch", { name: "Novità" });
    expect(interruttore).toHaveAttribute("aria-checked", "false");
    fireEvent.click(interruttore);
    expect(interruttore).toHaveAttribute("aria-checked", "true");
  });
});
