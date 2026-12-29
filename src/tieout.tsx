import { useState } from "react";
import { date, amount, decimal, money, isFrozen } from "./core";
import { hash } from "./bytes";
import type { Props } from "./engagement";
import { paper } from "./pilot";

type Fact = {
  concept: string;
  context: string;
  period: string;
  entity: string;
  value: number;
  decimals: string;
};
const ns = "http://www.xbrl.org/2003/instance";
export function facts(raw: string) {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw))
    throw Error("Do not include DTDs, entities or stylesheets.");
  const xml = new DOMParser().parseFromString(raw, "application/xml");
  const root = xml.documentElement;
  if (
    root.namespaceURI !== ns ||
    root.localName !== "xbrl" ||
    xml.querySelector("parsererror")
  )
    throw Error("Expected an XBRL instance.");
  const units = new Set<string>(),
    contexts = new Map<string, { entity: string; period: string }>(),
    ids = new Set<string>();
  function value(node: Element, key: string) {
    const set = node.getElementsByTagNameNS(ns, key);
    return set.length === 1 ? set[0].textContent.trim() : "";
  }
  for (const node of root.children) {
    if (node.id && ids.has(node.id)) throw Error("Duplicate instance ID");
    if (node.id) ids.add(node.id);
    if (node.namespaceURI !== ns || !node.id) continue;
    if (node.localName === "unit" && node.children.length === 1) {
      const measure = node.firstElementChild!,
        [prefix, code, extra] = value(node, "measure").split(":");
      if (
        code === "AUD" &&
        !extra &&
        measure.lookupNamespaceURI(prefix) ===
          "http://www.xbrl.org/2003/iso4217"
      )
        units.add(node.id);
    }
    if (node.localName === "context") {
      const entity = value(node, "identifier"),
        instant = date(value(node, "instant")),
        start = date(value(node, "startDate")),
        end = date(value(node, "endDate"));
      if (!entity || (!instant && (!start || !end || start > end))) continue;
      contexts.set(node.id, {
        entity,
        period: instant || start + " to " + end,
      });
    }
  }
  const result: Fact[] = [],
    seen = new Set<string>();
  for (const node of root.children) {
    const context = node.getAttribute("contextRef");
    if (!context || !units.has(node.getAttribute("unitRef") || "")) continue;
    if (!contexts.has(context)) throw Error("Missing or invalid fact context");
    if (node.children.length || !node.namespaceURI || node.namespaceURI === ns)
      continue;
    const concept = "{" + node.namespaceURI + "}" + node.localName;
    const key = JSON.stringify([context, concept]);
    if (seen.has(key)) throw Error("Duplicate fact for the same context");
    seen.add(key);
    if (!/^-?\d+(\.\d{1,2})?$/.test(node.textContent.trim())) continue;
    const decimals = node.getAttribute("decimals");
    if (!decimals || !/^(?:INF|-?\d+)$/.test(decimals)) continue;
    result.push({
      context,
      concept,
      ...contexts.get(context)!,
      value: amount(node.textContent),
      decimals,
    });
  }
  if (!result.length)
    throw Error("No supported AUD facts. Check contexts, units and decimals.");
  return result;
}
export function TieOut({ events, append }: Props) {
  const [source, set] = useState<{ rows: Fact[]; digest: string }>(),
    [status, report] = useState(""),
    [loading, busy] = useState(false);
  return (
    <details className="group">
      <summary>Statement tie-out · XBRL</summary>
      <p>
        Choose a synthetic XML instance. Checks simple AUD facts only, without
        fetching taxonomies. Verify entity, context, dimensions, rounding and
        period manually. Retain the original separately.
      </p>
      <label>
        Local instance
        <input
          type="file"
          disabled={loading}
          accept=".xbrl,.xml"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            set(undefined);
            report("");
            busy(true);
            try {
              if (f.size > 5_000_000) throw Error("Use a file under 5 MB.");
              const data = new Uint8Array(await f.arrayBuffer());
              set({
                rows: facts(
                  new TextDecoder("utf-8", { fatal: true }).decode(data),
                ),
                digest: await hash(data),
              });
            } catch (err) {
              report(String(err));
            } finally {
              busy(false);
            }
          }}
        />
      </label>
      {source && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const form = new FormData(e.currentTarget),
                fact = source.rows[Number(form.get("fact"))],
                ledger = amount(form.get("ledger"));
              const draft = paper(
                "Statement tie-out · " + fact.concept.split("}").at(-1),
                "Compare the disclosed amount, period, unit and entity with the ledger. Check rounding and explain any difference.",
              );
              draft.result = [
                fact.concept,
                fact.entity,
                fact.context,
                fact.period,
                "Decimals " + fact.decimals,
                "Source SHA-256 " + source.digest,
                "Fact AUD " + decimal(fact.value),
                "Ledger AUD " + decimal(ledger),
                "Difference AUD " +
                  decimal(BigInt(ledger) - BigInt(fact.value)),
              ].join("\n");
              void append(draft, undefined, [], () =>
                report("Statement tie-out saved in Workpapers."),
              );
            } catch (err) {
              report(String(err));
            }
          }}
        >
          <label>
            Reported amount
            <select name="fact">
              {source.rows.map((r, i) => (
                <option key={i} value={i}>
                  {r.concept} · {r.context} · {r.entity} · {r.period} ·{" "}
                  {money(r.value)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Comparable ledger amount
            <input name="ledger" required />
          </label>
          <button disabled={isFrozen(events)}>Save statement tie-out</button>
        </form>
      )}
      <p role="status">{status}</p>
    </details>
  );
}
