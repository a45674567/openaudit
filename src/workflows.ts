// Navigation, keyboard tabs and desktop shells share these workflow groups.
// The first tool in each group is its entry point in a new engagement.
export const sections = [
  {
    title: "Plan",
    items: [
      ["Planning", "book"],
      ["Risks", "exclamationmark.shield"],
      ["Laws and regulations", "building.columns"],
      ["Litigation and claims", "briefcase"],
      ["Related parties", "person.2.circle"],
      ["Service organisations", "building.2.crop.circle"],
    ],
  },
  {
    title: "Evidence",
    items: [
      ["Workbench", "rectangle.split.2x1"],
      ["Documents", "doc.on.doc"],
      ["Requests", "tray"],
      ["Confirmations", "envelope"],
      ["Exceptions", "exclamationmark.triangle"],
    ],
  },
  {
    title: "Analyse",
    items: [
      ["Analytics", "chart.bar"],
      ["Analytical procedures", "chart.line.uptrend.xyaxis"],
      ["Lead schedules", "tablecells"],
      ["Sampling", "list.number"],
      ["Research", "magnifyingglass"],
    ],
  },
  {
    title: "Workpapers",
    items: [
      ["Workpapers", "doc.text"],
      ["Estimates", "function"],
      ["Group audit", "square.stack.3d.up"],
      ["Misstatements", "plusminus"],
    ],
  },
  {
    title: "Report",
    items: [
      ["Reporting", "doc.richtext"],
      ["Finalisation", "calendar"],
      ["Representations", "signature"],
      ["Governance", "person.3"],
    ],
  },
  {
    title: "Review",
    items: [
      ["Reviews", "checklist"],
      ["Quality", "person.2.fill"],
      ["Completion", "checkmark.seal"],
      ["File assembly", "archivebox"],
      ["Activity", "clock.arrow.circlepath"],
      ["Firm quality", "building.2"],
    ],
  },
] as const;
export type Workflow = (typeof sections)[number]["title"];
export type Destination = (typeof sections)[number]["items"][number][0];
export const destinations = new Set<string>(
  sections.flatMap((s) => s.items.map(([name]) => name)),
);

export function workflowFor(view: string) {
  const group = sections.find(({ items }) =>
    items.some(([tool]) => tool === view),
  );
  if (!group) throw Error("Unknown workspace tool");
  return group;
}
export function toolGroups(view: string) {
  const current = workflowFor(view);
  return [current, ...sections.filter((group) => group !== current)];
}
