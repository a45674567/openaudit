import { event, uuid } from "../src/core.ts";
import { encode, hash } from "../src/bytes.ts";
import { fixture } from "./quality-fixture.ts";
import {
  representationSchema,
  initialRepresentations,
  integrity,
  forms,
  representationTarget,
  validateRepresentations,
  type Representations,
} from "../src/representations.ts";
export async function representationFixture(
  f?: Awaited<ReturnType<typeof fixture>>,
) {
  f ??= await fixture();
  const { eng, paper, review, report } = f;
  const data = new TextEncoder().encode("%PDF-1.7\nSynthetic fixture");
  const pdf = event(
    eng,
    {
      kind: "doc",
      value: {
        data: encode(data),
        hash: await hash(data),
        name: "signed.pdf",
        engine: "test",
        supplier: "",
        invoice: "",
        date: "",
        currency: "",
        cents: 0,
        gst: "",
        abn: "",
        representationPages: 2,
      },
    },
    uuid(),
    [],
    "Alex",
  );
  const log = [...f.log, pdf];
  const p: Representations = {
    ...initialRepresentations(),
    ready: true,
    periodEnd: f.p.periodEnd,
    reportDate: f.p.reportDate,
    framework: f.p.framework,
    periods: "2026 and 2025",
    auditor: "A & B <Partners>",
    management: "Casey, Director",
    authority: "Competence checked",
    terms: "Matched",
    other: "Considered",
    sent: "2026-09-01",
    due: "2026-09-10",
    dispatch: "Sent by hand",
    integrity: integrity[1],
    reliability: "Internal assessment",
    timing: "Report date",
    implications: "No modification indicated",
    conclusion: "Agreed",
    paper: paper.id,
    sources: [
      {
        doc: pdf.id,
        form: forms[0],
        signed: "2026-09-10",
        received: "2026-09-10",
        signers: "Casey",
        basis: "Checked originals",
      },
    ],
  };
  p.clauses = p.clauses.map((c) => ({
    ...c,
    status: "Provided",
    doc: pdf.id,
    page: 2,
    assessment: "Corroborated",
  }));
  const register = event(eng, p, representationTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, representations: register.id },
    report.target,
    [report.id],
    "Alex",
  );
  const work = [
    ...log,
    report,
    review(report),
    register,
    review(register),
    linked,
    review(linked),
  ];
  const check = (v: Representations) =>
    validateRepresentations(
      { ...register, payload: representationSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, log, p, pdf, register, linked, work, check };
}
