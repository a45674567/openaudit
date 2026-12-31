import type { AccountBasis } from "./accounts-pack.ts";
import type { Pack } from "./digital.ts";
import { digitalAccounts } from "./digital.ts";
import { decimal } from "./core.ts";
import { toCents } from "./balance.ts";
import { hash } from "./bytes.ts";

type Fact = { concept: string; context: string; value: string };

// Only accept the exact local schema generated from these reviewed lines.
// Never load a schema, linkbase or other resource indicated by a returned file.
export function checkTaxonomy(basis: Pack, raw: string) {
  const expected = digitalAccounts(basis, basis.engagement);
  if (raw !== expected.taxonomy)
    throw Error(
      "Training taxonomy differs from the reviewed statement definitions. Use the original training.xsd for this report.",
    );
  return expected;
}
export function checkDigitalFacts(basis: Pack, supplied: Fact[]) {
  const { dictionary } = digitalAccounts(basis, basis.engagement);
  const values = new Map<string, string>();
  for (const f of supplied) {
    const key = f.concept + " · " + f.context;
    if (values.has(key)) throw Error("Duplicate fact · " + key);
    values.set(key, f.value);
  }
  const keys = new Set(
    dictionary.flatMap((d) =>
      ["Current", "Prior"].map((p) => d.concept + " · " + p + d.periodType),
    ),
  );
  for (const key of values.keys())
    if (!keys.has(key)) throw Error("Unexpected concept or period · " + key);
  const rows = dictionary.flatMap((d, i) =>
    ["Current", "Prior"].map((period) => {
      const context = period + d.periodType;
      const observed = values.get(d.concept + " · " + context);
      if (observed === undefined)
        throw Error("Missing fact · " + d.concept + " · " + context);
      const line = basis.facts[i];
      const expected = period === "Current" ? line.current : line.prior;
      const difference = decimal(
        BigInt(toCents(observed)) - BigInt(toCents(expected)),
      );
      return {
        ...d,
        period,
        context,
        expected,
        observed,
        difference,
        note: line.note,
      };
    }),
  );
  return {
    rows,
    differences: rows.filter((r) => r.difference !== "0.00").length,
  };
}

function instance(raw: string) {
  if (/<!|<\?/.test(raw))
    throw Error(
      "Use the exported instance without XML declarations, comments or directives.",
    );
  const xml = new DOMParser().parseFromString(raw, "application/xml");
  const root = xml.documentElement;
  if (root.localName !== "xbrl" || xml.querySelector("parsererror"))
    throw Error("Expected a well-formed training XBRL instance.");
  const facts: Fact[] = [];
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) {
      node.remove();
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE)
      throw Error("Unexpected content in the training instance.");
    const fact = node as Element;
    if (fact.namespaceURI !== "urn:openaudit:training:2026") continue;
    const context = fact.getAttribute("contextRef");
    if (
      !context ||
      fact.children.length ||
      fact.attributes.length !== 3 ||
      fact.getAttribute("unitRef") !== "AUD" ||
      fact.getAttribute("decimals") !== "2"
    )
      throw Error(
        "Check the context, AUD unit and two decimals for " +
          fact.localName +
          ".",
      );
    facts.push({
      concept: fact.localName,
      context,
      value: fact.textContent.trim(),
    });
    fact.remove();
  }
  return { root, facts };
}
export async function compareDigital(
  basis: AccountBasis,
  xsd: File,
  xbrl: File,
) {
  if (!xsd.size || !xbrl.size || xsd.size > 5_000_000 || xbrl.size > 5_000_000)
    throw Error("Select two nonempty training files of at most 5 MB each.");
  const [schema, xml] = await Promise.all([
    xsd.arrayBuffer(),
    xbrl.arrayBuffer(),
  ]);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const expected = checkTaxonomy(basis, decoder.decode(schema));
  const parsed = instance(decoder.decode(xml));
  // Compare the entire non-fact document, including namespace bindings,
  // local schema reference, synthetic entity, periods and unit definitions.
  if (!parsed.root.isEqualNode(instance(expected.instance).root))
    throw Error(
      "Check the training schema reference, namespaces, entity, periods and AUD unit. Keep the exported structure.",
    );
  return {
    scope: "Synthetic OpenAudit training comparison only",
    engagement: basis.engagement,
    report: basis.report,
    period: basis.period,
    source: basis.source,
    sourceHash: basis.sourceHash,
    taxonomyHash: await hash(new Uint8Array(schema)),
    instanceHash: await hash(new Uint8Array(xml)),
    ...checkDigitalFacts(basis, parsed.facts),
  };
}
