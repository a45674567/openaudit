import type { Letter, Confirmation } from "../src/confirmations.ts";
import { event, uuid } from "../src/core.ts";
import { hash, encode } from "../src/bytes.ts";
export async function caseFixture(eng = uuid()) {
  const request: Letter = {
    kind: "letter",
    side: "Debtor",
    mode: "Positive",
    party: "Sample",
    address: "party@example.invalid",
    replyTo: "audit@example.invalid",
    asOf: "2026-06-30",
    due: "2026-07-15",
    book: "125060",
    verification: "Callback",
    selection: "Existence",
    negativeBasis: "",
    essential: false,
  };
  const letter = event(eng, request, uuid(), [], "Alex");
  const raw = new TextEncoder().encode("Synthetic test evidence");
  const doc = event(
    eng,
    {
      kind: "doc",
      value: {
        confirmationPages: 2,
        engine: "PDF.js",
        name: "source.pdf",
        data: encode(raw),
        hash: await hash(raw),
        supplier: "",
        invoice: "",
        date: "",
        currency: "",
        cents: 0,
        abn: "",
        gst: "",
      },
    },
    uuid(),
    [],
    "Alex",
  );
  const data: Confirmation = {
    kind: "confirmation",
    sent: "2026-07-01",
    dispatch: "Track 123",
    followUp: "",
    outcome: "Direct reply",
    received: "2026-07-10",
    confirmed: "120000",
    reliability: "Callback",
    alternatives: "",
    conclusion: "Agreed",
    reconciliation: [{ amount: "-5060", reason: "In transit" }],
    evidence: [{ role: "Direct reply", revision: doc.id, page: 2 }],
    paper: null,
    ready: true,
  };
  const result = event(eng, data, letter.id, [], "Alex");
  return { eng, letter, request, doc, result, data };
}
