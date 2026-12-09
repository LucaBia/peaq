import { describe, expect, it } from "vitest";
import type { DocumentRow } from "./athlete";
import { certSport, docState, latestDoc, todayIso } from "./documents";
import { membershipProblem, normalizeTaxCode, TAX_CODE_RE } from "./membership";
import { handleProblem } from "@/lib/admin/membership";

const doc = (over: Partial<DocumentRow>): DocumentRow => ({
  id: "d", user_id: "io", doc_type: "medical_certificate", organization: null, card_number: null, expires_on: null, storage_path: null,
  status: "pending", reviewed_by: null, reviewed_at: null, review_note: null, created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", ...over,
}) as DocumentRow;

describe("documenti · certificato per sport e stato", () => {
  it("un certificato senza sport (caricato prima del blocco 28) vale come atletica", () => {
    expect(certSport(doc({}))).toBe("run");
    expect(certSport(doc({ sport: "bike" }))).toBe("bike");
  });

  it("per ogni sport si guarda l'ultimo caricato; la tessera è a parte", () => {
    const docs = [
      doc({ id: "a", created_at: "2026-01-01T00:00:00Z", status: "approved" }),
      doc({ id: "b", created_at: "2026-06-01T00:00:00Z", sport: "run" }),
      doc({ id: "c", created_at: "2026-03-01T00:00:00Z", sport: "bike" }),
      doc({ id: "t", doc_type: "membership_card", created_at: "2026-07-01T00:00:00Z" }),
    ];
    expect(latestDoc(docs, "medical_certificate", "run")?.id).toBe("b");
    expect(latestDoc(docs, "medical_certificate", "bike")?.id).toBe("c");
    expect(latestDoc(docs, "membership_card")?.id).toBe("t");
    expect(latestDoc([], "membership_card")).toBeNull();
  });

  it("approvato ma con la data passata è scaduto, anche se l'admin non l'ha ancora segnato", () => {
    const oggi = "2026-12-08";
    expect(docState(null, oggi)).toBe("none");
    expect(docState(doc({ status: "approved", expires_on: "2027-03-14" }), oggi)).toBe("approved");
    expect(docState(doc({ status: "approved", expires_on: "2026-12-08" }), oggi)).toBe("approved");
    expect(docState(doc({ status: "approved", expires_on: "2026-12-07" }), oggi)).toBe("expired");
    expect(docState(doc({ status: "expired" }), oggi)).toBe("expired");
    expect(docState(doc({ status: "rejected" }), oggi)).toBe("rejected");
    expect(docState(doc({ status: "pending", expires_on: "2027-03-14" }), oggi)).toBe("pending");
  });

  it("senza scadenza (dal sito vecchio) non vale: va caricato di nuovo, approvato o no (P80, deciso il 9 dicembre)", () => {
    const oggi = "2026-12-08";
    expect(docState(doc({ status: "approved", expires_on: null }), oggi)).toBe("no_expiry");
    expect(docState(doc({ status: "pending", expires_on: null }), oggi)).toBe("no_expiry");
    expect(docState(doc({ doc_type: "membership_card", status: "approved", expires_on: null }), oggi)).toBe("no_expiry");
    // Rifiutato o scaduto resta com'è: dice già di caricarlo di nuovo.
    expect(docState(doc({ status: "rejected", expires_on: null }), oggi)).toBe("rejected");
    expect(docState(doc({ status: "expired", expires_on: null }), oggi)).toBe("expired");
  });

  it("oggi è il giorno in Italia", () => {
    expect(todayIso(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09");
  });
});

describe("tessera PEAQ · controlli del modulo (gli stessi del database)", () => {
  const ok = { fullName: "Ada Provetta", birthPlace: "Padova", taxCode: "rssmra 80a01 h501u", address: "Via Roma 1, 35100 Padova" };
  it("il codice fiscale si scrive come si vuole: spazi e minuscole vanno bene", () => {
    expect(normalizeTaxCode(ok.taxCode)).toBe("RSSMRA80A01H501U");
    expect(TAX_CODE_RE.test("RSSMRA80A01H501U")).toBe(true);
    // Omocodia: le cifre possono diventare lettere (L…V).
    expect(TAX_CODE_RE.test("RSSMRA80A01H50MU")).toBe(true);
    expect(TAX_CODE_RE.test("RSSMRA80A01H501")).toBe(false);
    expect(TAX_CODE_RE.test("1SSMRA80A01H501U")).toBe(false);
  });

  it("dice il primo campo che manca, nell'ordine della pagina", () => {
    expect(membershipProblem(ok, "1990-05-14")).toBeNull();
    expect(membershipProblem({ ...ok, fullName: "  A " }, "1990-05-14")).toBe("name");
    expect(membershipProblem(ok, null)).toBe("dob");
    expect(membershipProblem({ ...ok, birthPlace: " " }, "1990-05-14")).toBe("place");
    expect(membershipProblem({ ...ok, taxCode: "RSSMRA80" }, "1990-05-14")).toBe("tax");
    expect(membershipProblem({ ...ok, address: "Via" }, "1990-05-14")).toBe("address");
  });

  it("nel pannello: «fatta» chiede il numero, «rifiutata» il motivo", () => {
    expect(handleProblem("done", { cardNumber: " ", reason: "" })).toBe("needNumber");
    expect(handleProblem("done", { cardNumber: "PQ-1", reason: "" })).toBeNull();
    expect(handleProblem("rejected", { cardNumber: "", reason: "  " })).toBe("needReason");
    expect(handleProblem("rejected", { cardNumber: "", reason: "Dati sbagliati" })).toBeNull();
  });
});
