import { match, norm, type Row, type Doc } from "./core.ts";

export function transactionIndex(rows: Row[]) {
  const text = rows.map((r) =>
    (r.invoice + " " + r.supplier + " " + r.description).toLowerCase(),
  );
  return (search: string) => {
    const q = search.toLowerCase();
    return q ? rows.filter((_, i) => text[i].includes(q)) : rows;
  };
}

// Rows and documents are immutable within one engagement revision.
export function rankInvoices(docs: Doc[]) {
  const prepared = docs.map((d) => ({
    d,
    invoice: norm(d.invoice),
    supplier: norm(d.supplier),
  }));
  type Match = { d: Doc } & ReturnType<typeof match>;
  const recent = new Map<Row, Match[]>();
  return (row: Row) => {
    const cached = recent.get(row);
    if (cached) return cached;
    const keys = {
      invoice: norm(row.invoice),
      supplier: norm(row.supplier),
      description: norm(row.description),
    };
    const results = prepared
      .map((p) => ({ d: p.d, ...match(row, p.d, keys, p) }))
      .sort((a, b) => b.score - a.score);
    // Bound retained matches even for a large document collection.
    if (docs.length <= 10000) {
      if (
        recent.size >= Math.min(8, Math.floor(10000 / Math.max(docs.length, 1)))
      )
        recent.delete(recent.keys().next().value!);
      recent.set(row, results);
    }
    return results;
  };
}
