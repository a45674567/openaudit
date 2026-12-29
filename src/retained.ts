import { encode, hash } from "./bytes";
import { openPdf } from "./pdf";
import { event, uuid, type Event } from "./core";

// Deduplicate within the same evidence purpose, keeping uploads local until save.
export async function retainedPdf(
  file: File,
  eng: string,
  actor: string,
  documents: Event[],
  purpose:
    | "contractPages"
    | "claimPages"
    | "communicationPages"
    | "annualPages"
    | "servicePages",
) {
  if (file.size > 20000000) throw Error("Use a PDF up to 20 MB.");
  const raw = new Uint8Array(await file.arrayBuffer()),
    digest = await hash(raw);
  const existing = documents.find(
    (v) =>
      v.payload.kind === "doc" &&
      v.payload.value[purpose] &&
      v.payload.value.hash === digest,
  );
  if (existing) return existing;
  const data = encode(raw),
    pdf = await openPdf(data),
    pages = pdf.numPages;
  await pdf.loadingTask.destroy();
  return event(
    eng,
    {
      kind: "doc",
      value: {
        name: file.name,
        hash: digest,
        data,
        [purpose]: pages,
        engine: "PDF.js",
        supplier: "",
        date: "",
        invoice: "",
        currency: "",
        cents: 0,
        abn: "",
        gst: "",
      },
    },
    uuid(),
    [],
    actor,
  );
}
