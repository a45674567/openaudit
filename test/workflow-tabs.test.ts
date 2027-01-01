import assert from "node:assert/strict";
import test from "node:test";
import { sections, toolGroups, workflowFor } from "../src/workflows.ts";

test("each audit tool belongs to one tab and remains reachable from every workflow", () => {
  const tools = sections.flatMap((s) => s.items.map(([name]) => name));
  assert.equal(tools.length, 30);
  assert.equal(new Set(tools).size, tools.length);
  for (const tool of tools) {
    const groups = toolGroups(tool);
    assert.equal(groups[0], workflowFor(tool));
    assert.equal(new Set(groups).size, sections.length);
    assert.ok(groups[0].items.some(([name]) => name === tool));
  }
  assert.equal(workflowFor("Sampling").title, "Analyse");
  assert.equal(workflowFor("Quality").title, "Review");
  assert.throws(() => workflowFor("Deleted tool"), /Unknown workspace/);
});
