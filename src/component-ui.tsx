import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { api, identity } from "./requests";
import { db, expired, type Connection } from "./store";
import { returnLabel } from "./group";
import { trial } from "./balance";
import type { Component } from "./group";

const link = z.object({
  workspace: z.uuid(),
  group: z.uuid().optional(),
  code: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/),
  name: z.string().min(1).max(160),
  period: z.string().min(1).max(160),
});
type Link = z.infer<typeof link>;

export function ComponentPicker() {
  const button = useRef<HTMLButtonElement>(null);
  const [options, load] = useState<Link[]>([]);
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  useEffect(() => {
    const form = button.current?.form;
    const clear = (e: Event) => {
      if (
        e.target instanceof HTMLInputElement &&
        ["id", "token", "url"].includes(e.target.name)
      ) {
        load([]);
        say("");
      }
    };
    form?.addEventListener("input", clear);
    return () => form?.removeEventListener("input", clear);
  }, []);
  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={busy}
        onClick={async (e) => {
          const form = e.currentTarget.form!;
          const fields = new FormData(form);
          const c = {
            token: String(fields.get("token")),
            url: String(fields.get("url")),
          };
          load([]);
          wait(true);
          say("");
          try {
            if (!c.token)
              throw Error("Enter your server and access token first.");
            const account = await identity(c);
            const now = new FormData(form);
            if (now.get("url") !== c.url || now.get("token") !== c.token)
              return;
            const links = z.array(link).parse(account.componentLinks ?? []);
            load(links);
            if (!links.length)
              say("No component assignments for this account.");
          } catch (e) {
            say(e instanceof Error ? e.message : "Check access.");
          } finally {
            wait(false);
          }
        }}
      >
        Find assigned components
      </button>
      {options.length > 0 && (
        <label>
          Assigned component
          <select
            defaultValue=""
            onChange={(e) => {
              const id = e.currentTarget.form!.elements.namedItem(
                "id",
              ) as HTMLInputElement;
              if (e.target.value) id.value = e.target.value;
            }}
          >
            <option value="">Choose a workspace</option>
            {options.map((l) => (
              <option value={l.workspace} key={l.workspace}>
                {l.code} · {l.name} · {l.period}
              </option>
            ))}
          </select>
        </label>
      )}
      {message && <p role="status">{message}</p>}
    </>
  );
}

export type Scope = { eng: string; connection: Connection; links: Link[] };
export function scopeFor(
  eng: string,
  connection: Connection | null,
): Scope | undefined {
  if (!connection || connection.role !== "manager") return;
  const links = z.array(link).safeParse(connection.componentLinks);
  const assigned = links.success
    ? links.data.filter((l) => l.group === eng)
    : [];
  if (assigned.length) return { eng, connection, links: assigned };
}
async function authorised(s: Scope) {
  const grant = await db.grants.get(s.eng);
  if (
    !grant ||
    expired(grant) ||
    grant.role !== "manager" ||
    !s.connection.session ||
    grant.session !== s.connection.session ||
    grant.origin !== new URL(s.connection.url).origin
  )
    throw Error("Reconnect as the assigned group manager.");
}
async function command(
  s: Scope,
  l: Link,
  action: "create" | "trial",
  instructions?: string,
) {
  await authorised(s);
  const response = await api<unknown>(s.connection, "component", {
    action,
    eng: l.workspace,
    group: s.eng,
    code: l.code,
    instructions,
  });
  await authorised(s);
  return response;
}

export function ComponentSetup({ scope: s }: { scope: Scope }) {
  const [id, set] = useState(s.links[0].workspace),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const l = s.links.find((v) => v.workspace === id);
  return (
    <details className="group">
      <summary>Restricted component workspaces</summary>
      <p>
        Issue instructions into a new, separate file. Assigned component staff
        can read its entire contents. Include only synthetic information
        intended for that team.
      </p>
      <form
        className="accountsEditor"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!l) return;
          const form = e.currentTarget;
          const instructions = String(
            new FormData(form).get("instructions"),
          ).trim();
          if (!instructions)
            return say("Enter instructions for this component.");
          wait(true);
          say("");
          try {
            const created = z
              .object({
                workspace: z.literal(l.workspace),
                code: z.literal(l.code),
              })
              .parse(await command(s, l, "create", instructions));
            (
              form.elements.namedItem("instructions") as HTMLTextAreaElement
            ).value = "";
            say(
              "Workspace created · " +
                created.code +
                ". Assigned staff can now connect through Sync.",
            );
          } catch (e) {
            say(e instanceof Error ? e.message : "Check access.");
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset className="returnFiles" disabled={busy}>
          <legend>Manager setup</legend>
          <label>
            Component assignment
            <select
              value={id}
              onChange={(e) => {
                set(e.target.value);
                say("");
              }}
            >
              {s.links.map((v) => (
                <option key={v.workspace} value={v.workspace}>
                  {v.code} · {v.name} · {v.period}
                </option>
              ))}
            </select>
          </label>
          <label>
            Instructions for {l?.code}
            <textarea key={id} required name="instructions" maxLength={4000} />
          </label>
          <button type="submit">Create restricted workspace</button>
        </fieldset>
        <p role="status">{message}</p>
      </form>
      <p>
        To retrieve a reviewed AUD trial, start or revise the group audit and
        enter the matching component code. Check the period, chart and currency
        before saving.
      </p>
    </details>
  );
}

export async function reviewedTrial(
  s: Scope,
  code: string,
): Promise<NonNullable<Component["data"]>> {
  const l = s.links.find((v) => v.code === code);
  if (!l) throw Error("Check component assignment.");
  const r = z
    .strictObject({
      workspace: z.literal(l.workspace),
      code: z.literal(code),
      trial,
      revision: z.uuid(),
      review: z.uuid(),
      sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .parse(await command(s, l, "trial"));
  const snapshot = {
    workspace: r.workspace,
    period: l.period,
    revision: r.revision,
    review: r.review,
  };
  return {
    trial: r.trial,
    snapshot,
    source: returnLabel(code, snapshot),
    hash: r.sourceHash,
  };
}
