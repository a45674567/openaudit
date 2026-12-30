import { z } from "zod";
import { current, type Event, uuid } from "./core.ts";
import { binderKey } from "./accounts.ts";
import { paper } from "./pilot.ts";
import {
  designKey,
  designSchema,
  renderDesign,
  type Design,
} from "./methods.ts";
import { financialAt, financialSources } from "./financial.ts";
import { basisSchema, sourcesKey } from "./verification.ts";
import { identity } from "./quality.ts";
import { readiness } from "./audit.ts";

export const controlKey = "org.openaudit.design-update";
const control = z.strictObject({
  series: z.uuid(),
  edition: z.int().positive(),
  base: z.uuid().nullable(),
  reason: z.string().trim().max(1500),
  imported: z.boolean(),
});
const template = z.strictObject({
  format: z.literal("openaudit-template-1"),
  series: z.uuid(),
  edition: z.int().positive(),
  body: designSchema.shape.body,
  condition: designSchema.shape.condition,
});
export type Template = z.infer<typeof template>;
const schema = designSchema.strict();

function metadata(e: Event) {
  const d = schema.parse(e.extensions?.[designKey]);
  const c = control.optional().parse(e.extensions?.[controlKey]);
  return { d, c };
}
function head(events: Event[], e: Event) {
  const group = current(events).heads.get(e.target);
  if (group?.length !== 1 || group[0].id !== e.id)
    throw Error(
      "Choose the current workpaper. Resolve competing revisions in Workpapers first.",
    );
}
export function designInfo(events: Event[], e: Event) {
  if (e.payload.kind !== "paper") throw Error("Expected a designed workpaper.");
  const { d, c } = metadata(e);
  const source = d.caption
    ? financialAt(events, basisSchema.parse(e.extensions?.[sourcesKey]))
    : undefined;
  const generated = renderDesign(d, source).trim();
  const actual = e.payload.procedure.trim();
  const suffix = actual.startsWith(generated + "\n")
    ? actual.slice(generated.length + 1)
    : "";
  const local = [d.local, suffix].filter(Boolean).join("\n");
  return {
    d,
    c,
    source,
    generated,
    manual: actual !== generated && (!suffix || local.length > 2000),
    appended: !!suffix && local.length <= 2000,
    next: {
      ...d,
      title: e.payload.title,
      local: local.length <= 2000 ? local : d.local,
      version: d.version + 1,
    },
  };
}

// A portable template deliberately excludes the local heading, caption,
// supporting evidence, reviewer identities, approvals and rendered numbers.
export function templateFile(events: Event[], e: Event): Template {
  head(events, e);
  const { d, c } = metadata(e);
  if (
    e.payload.kind !== "paper" ||
    !e.payload.ready ||
    !events.some(
      (v) =>
        v.eng === e.eng &&
        v.target === e.target &&
        v.payload.kind === "review" &&
        v.payload.revision === e.id &&
        v.payload.text.trim() &&
        identity(v.by) &&
        identity(e.by) &&
        identity(v.by) !== identity(e.by),
    ) ||
    readiness(events).invalid.has(e.target)
  )
    throw Error("Only a current reviewed design can be exported.");
  if (
    d.caption &&
    !financialSources(events).some((s) =>
      same(s.basis, e.extensions?.[sourcesKey]),
    )
  )
    throw Error("Check the financial source.");
  return {
    format: "openaudit-template-1",
    series: c?.series ?? e.target,
    edition: c?.edition ?? d.version,
    body: d.body,
    condition: d.condition,
  };
}
export function parseTemplate(text: string, old?: Event): Template {
  if (new TextEncoder().encode(text).length > 32768)
    throw Error("Template exceeds 32 KB.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw Error("Choose a valid template JSON file.");
  }
  const result = template.safeParse(raw);
  if (
    !result.success ||
    /[{}]/.test(
      result.data.body.replace(/\{(current|prior|movement|caption)\}/g, ""),
    )
  )
    throw Error("Unsupported template format or financial field.");
  const f = result.data;
  if (old) {
    const { d, c } = metadata(old);
    if (
      f.series !== (c?.series ?? old.target) ||
      f.edition <= (c?.edition ?? d.version)
    )
      throw Error("Choose a newer edition of this template series.");
  }
  return f;
}

export function designDraft(
  events: Event[],
  input: Design,
  selection: string,
  old?: Event,
  reason = "",
  incoming?: Template,
  reconciled = false,
) {
  if (old) head(events, old);
  const prev = old && designInfo(events, old);
  const p = old?.payload.kind === "paper" ? old.payload : undefined;
  if (p?.response)
    throw Error(
      "This procedure is controlled by the risk programme. Reconcile its link in Workpapers first.",
    );
  if (prev?.manual && !reconciled)
    throw Error(
      "Reconcile the edited procedure with this preview before saving.",
    );
  if (old && !reason.trim()) throw Error("Explain this revision.");
  const imported = incoming && parseTemplate(JSON.stringify(incoming), old);
  const d = schema.parse({
    ...input,
    ...(imported ? { body: imported.body, condition: imported.condition } : {}),
    version: (prev?.d.version ?? 0) + 1,
  });
  const source = d.caption
    ? financialSources(events).find((s) => s.basis.join("/") === selection)
    : undefined;
  const procedure = renderDesign(d, source);
  const changed =
    prev && (d.body !== prev.d.body || d.condition !== prev.d.condition);
  const info = control.parse({
    series: imported?.series ?? prev?.c?.series ?? old?.target ?? uuid(),
    edition:
      imported?.edition ??
      (prev ? (prev.c?.edition ?? prev.d.version) + (changed ? 1 : 0) : 1),
    base: old?.id ?? null,
    reason,
    imported: !!imported,
  });
  const extensions: NonNullable<Event["extensions"]> = {
    [binderKey]: "Designed documents",
    ...old?.extensions,
    [designKey]: d,
    [controlKey]: info,
  };
  delete extensions["org.openaudit.paper-resolution"];
  if (source) extensions[sourcesKey] = source.basis;
  else delete extensions[sourcesKey];
  return {
    payload: {
      ...(p ?? paper(d.title, procedure)),
      title: d.title,
      procedure,
      ready: false,
    },
    target: old?.target,
    parents: old ? [old.id] : [],
    extensions,
  };
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function validateDesign(
  events: Event[],
  e: Event,
  byId: Map<string, Event>,
) {
  const { d, c } = metadata(e);
  if (!c || e.payload.kind !== "paper")
    throw Error("Expected a controlled design.");
  const parents = e.parents.map((id) => byId.get(id));
  const origin =
    c.base === null
      ? !e.parents.length
      : e.parents.length === 1 && c.base === e.parents[0];
  if (
    parents.some(
      (v) =>
        !v ||
        v.eng !== e.eng ||
        v.target !== e.target ||
        v.payload.kind !== "paper" ||
        v.id === e.id,
    )
  )
    throw Error("Invalid design ancestry.");
  if (!origin) {
    // Workpaper edits can change the procedure and conclusions but must retain
    // the selected version's exact calculation inputs and template.
    if (
      !parents.some(
        (v) =>
          v &&
          same(v.extensions?.[controlKey], e.extensions?.[controlKey]) &&
          same(v.extensions?.[designKey], e.extensions?.[designKey]) &&
          same(v.extensions?.[sourcesKey], e.extensions?.[sourcesKey]),
      )
    )
      throw Error("Changed workpaper template metadata.");
    return;
  }
  const prev = parents[0] && metadata(parents[0]);
  if (
    d.version !== (prev?.d.version ?? 0) + 1 ||
    e.payload.ready ||
    e.payload.title !== d.title ||
    e.payload.response
  )
    throw Error("Invalid design draft.");
  if (prev) {
    const edition = prev.c?.edition ?? prev.d.version;
    const changed = d.body !== prev.d.body || d.condition !== prev.d.condition;
    if (
      !c.reason ||
      c.series !== (prev.c?.series ?? e.target) ||
      (c.imported
        ? c.edition <= edition
        : c.edition !== edition + (changed ? 1 : 0))
    )
      throw Error("Invalid template edition.");
  } else if (!c.imported && c.edition !== 1)
    throw Error("Invalid first edition.");
  const ids = e.extensions?.[sourcesKey];
  if (!!d.caption !== (ids !== undefined))
    throw Error("Check design source links.");
  const source = d.caption
    ? financialAt(events, basisSchema.parse(ids), byId)
    : undefined;
  if (renderDesign(d, source) !== e.payload.procedure)
    throw Error("Calculated design differs from the stored workpaper.");
}
