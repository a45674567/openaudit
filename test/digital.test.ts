import { test } from "node:test";
import assert from "node:assert/strict";
import { accountBasis } from "../src/accounts-pack.ts";
import { digitalAccounts } from "../src/digital.ts";
import { checkDigitalFacts, checkTaxonomy } from "../src/digital-check.ts";
import { fixture } from "./quality-fixture.ts";

test("the training taxonomy follows reviewed captions and exact values for both periods", async () => {
  const { log, report, review, eng } = await fixture();
  log.push(report, review(report));
  const basis = accountBasis(log);
  const source = digitalAccounts(basis, eng);
  assert.doesNotThrow(() => checkTaxonomy(basis, source.taxonomy));
  assert.throws(
    () =>
      checkTaxonomy(
        basis,
        source.taxonomy.replace("monetaryItemType", "stringItemType"),
      ),
    /taxonomy/,
  );
  assert.throws(
    () =>
      checkTaxonomy(
        {
          ...basis,
          facts: basis.facts.map((r, i) =>
            i ? r : { ...r, label: "Other caption" },
          ),
        },
        source.taxonomy,
      ),
    /taxonomy/,
  );
  const facts = source.dictionary.flatMap(({ concept, periodType }, i) => [
    { concept, context: "Current" + periodType, value: basis.facts[i].current },
    { concept, context: "Prior" + periodType, value: basis.facts[i].prior },
  ]);
  const compare = (rows: typeof facts) => checkDigitalFacts(basis, rows);
  assert.equal(compare([...facts].reverse()).differences, 0);
  assert.throws(() => compare([...facts, facts[0]]), /Duplicate/);
  assert.throws(() => compare(facts.slice(1)), /Missing/);
  assert.throws(
    () => compare([{ ...facts[0], context: "Other" }, ...facts.slice(1)]),
    /Unexpected/,
  );
  assert.throws(
    () => compare([{ ...facts[0], value: "1.001" }, ...facts.slice(1)]),
    /decimal/,
  );
  const large = {
    ...basis,
    facts: basis.facts.map((r, i) =>
      i ? r : { ...r, prior: "90071992547409.92" },
    ),
  };
  const delta = checkDigitalFacts(
    large,
    facts.map((r, i) => (i === 1 ? { ...r, value: "90071992547409.93" } : r)),
  );
  assert.equal(delta.differences, 1);
  assert.equal(delta.rows[1].difference, "0.01");
  assert.equal(delta.rows[1].period, "Prior");
  assert.equal(delta.rows[1].label, basis.facts[0].label);
});
