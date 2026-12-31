import type { AccountBasis } from "./accounts-pack.ts";
import { toCents } from "./balance.ts";
import { z } from "zod";
export type Pack = Pick<
  AccountBasis,
  "engagement" | "period" | "unit" | "facts"
>;
type Fact = Pack["facts"][number];
const ns = "urn:openaudit:training:2026";
const encode = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const days = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export function yearBefore(v: string) {
  const s = String(Number(v.slice(0, 4)) - 1) + v.slice(4);
  return z.iso.date().safeParse(s).success ? s : s.slice(0, 8) + "28";
}
export function digitalAccounts(d: Pack, entity: string) {
  if (
    !d.period ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(entity) ||
    !z.iso.date().safeParse(d.period).success ||
    d.period < "1902-01-01" ||
    d.unit !== "AUD"
  )
    throw Error("Supply an annual period and synthetic identifier.");
  const end = d.period,
    prior = yearBefore(end),
    old = yearBefore(prior);
  const contexts: string[] = [];
  for (const [id, opening, closing] of [
    ["Current", prior, end],
    ["Prior", old, prior],
  ]) {
    for (const kind of ["Instant", "Duration"]) {
      const period =
        kind === "Instant"
          ? "<instant>" + closing + "</instant>"
          : "<startDate>" +
            days(opening, 1) +
            "</startDate><endDate>" +
            closing +
            "</endDate>";
      contexts.push(
        '<context id="' +
          id +
          kind +
          '"><entity><identifier scheme="urn:openaudit:synthetic">' +
          entity +
          "</identifier></entity><period>" +
          period +
          "</period></context>",
      );
    }
  }
  const statements = [
    "Financial position",
    "Changes in equity",
    "Cash flows",
    "Profit or loss and other comprehensive income",
  ];
  const labels = new Set<string>(),
    items: string[] = [],
    definitions: string[] = [];
  const dictionary = d.facts.map((f: Fact, i) => {
    const key = JSON.stringify([f.statement, f.label, f.total]);
    if (
      !statements.includes(f.statement) ||
      labels.has(key) ||
      !f.label.trim() ||
      f.line !== i + 1
    )
      throw Error("Ambiguous or unknown statement line.");
    labels.add(key);
    const concept = "Line" + f.line,
      kind = f.statement === "Financial position" ? "Instant" : "Duration";
    definitions.push(
      '<xs:element name="' +
        concept +
        '" id="oa_' +
        concept +
        '" substitutionGroup="xbrli:item" type="xbrli:monetaryItemType" xbrli:periodType="' +
        kind.toLowerCase() +
        '" nillable="true"><xs:annotation><xs:documentation>' +
        encode(f.statement + " · " + f.label) +
        "</xs:documentation></xs:annotation></xs:element>",
    );
    for (const [period, value] of [
      ["Current", f.current],
      ["Prior", f.prior],
    ]) {
      toCents(value);
      items.push(
        "<oa:" +
          concept +
          ' contextRef="' +
          period +
          kind +
          '" unitRef="AUD" decimals="2">' +
          value +
          "</oa:" +
          concept +
          ">",
      );
    }
    return {
      concept,
      periodType: kind,
      label: f.label,
      statement: f.statement,
    };
  });
  if (statements.some((s) => !d.facts.some((f) => f.statement === s)))
    throw Error("Supply all four statements.");
  const instance =
    '<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:oa="' +
    ns +
    '" xmlns:iso4217="http://www.xbrl.org/2003/iso4217" xmlns:link="http://www.xbrl.org/2003/linkbase" xmlns:xlink="http://www.w3.org/1999/xlink"><link:schemaRef xlink:type="simple" xlink:href="training.xsd"/>' +
    contexts.join("") +
    '<unit id="AUD"><measure>iso4217:AUD</measure></unit>' +
    items.join("") +
    "</xbrl>";
  const taxonomy =
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xbrli="http://www.xbrl.org/2003/instance" targetNamespace="' +
    ns +
    '" elementFormDefault="qualified"><xs:import namespace="http://www.xbrl.org/2003/instance" schemaLocation="xbrl-instance-2003-12-31.xsd"/>' +
    definitions.join("") +
    "</xs:schema>";
  return { instance, taxonomy, dictionary };
}
