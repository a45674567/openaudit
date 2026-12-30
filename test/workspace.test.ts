import test from "node:test";
import assert from "node:assert/strict";
import { pageLines, percentBox } from "../src/page-text.ts";

test("embedded text keeps reading order and page coordinates without widening highlights across columns", () => {
  const a = percentBox(3, [5, 10, 10, 5]),
    b = percentBox(3, [16, 10, 14, 5]);
  const lines = pageLines([
    { text: "  Total ", box: a, end: false },
    { text: "AUD", box: b, end: false },
    { text: "23.10", box: percentBox(3, [70, 10, 20, 5]), end: true },
    { text: "Next", box: a, end: true },
    { text: "Last", box: a, end: false },
    { text: "", end: true },
  ]);
  assert.deepEqual(
    lines.map((v) => v.text),
    ["Total AUD", "23.10", "Next", "Last"],
  );
  assert.equal(lines[0].box?.page, 3);
  assert.ok(Math.abs(lines[0].box!.w - 0.25) < 1e-10);
  assert.deepEqual(lines[1].box, percentBox(3, [70, 10, 20, 5]));
  assert.deepEqual(a, percentBox(3, [5, 10, 10, 5]));
});
test("an unpositioned fragment never creates an invented evidence box", () => {
  const a = percentBox(1, [10, 10, 10, 10]);
  const [mixed] = pageLines([
    { text: "Hidden", end: false },
    { text: "position", box: a, end: true },
  ]);
  assert.equal(mixed.text, "Hidden position");
  assert.equal(mixed.box, undefined);
  assert.deepEqual(pageLines([]), []);
});
test("manual evidence coordinates must fit the page", () => {
  for (const input of [
    [0, 0, 0, 1],
    [-1, 1, 1, 1],
    [0, 90, 1, 11],
    [1, 0, 100, 1],
    [0, 0, NaN, 1],
    [0, 0, 1],
    [],
  ])
    assert.throws(() => percentBox(1, input));
  assert.deepEqual(percentBox(2, [0, 0, 100, 100]), {
    page: 2,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  });
});
