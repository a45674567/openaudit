import { isFrozen } from "./core";
import { useEffect, useState } from "react";
import { bytes, encode, hash } from "./bytes";
import { type Event } from "./core";
import { download } from "./files";
import { requestList, declaration, type Receipt } from "./intake";
import { inspectPdf } from "./pdf";
import { vaultMessage, vaultHeaders, sync, type Connection } from "./store";
type Request = {
  id: string;
  title: string;
  recipient: string;
  due: string;
  name?: string;
  status: string;
  submission?: string;
  locked?: boolean;
  requireAcknowledgement?: boolean;
  files?: Receipt["files"];
  acknowledgement?: Receipt["acknowledgement"];
  messages?: { by: string; at: string; text: string; role: string }[];
  received?: string;
  receivedBy?: string;
  reminders?: { by: string; at: string }[];
  rejections?: { reason: string; by: string; at: string; name: string }[];
};
type Identity = {
  componentLinks?: unknown;
  device?: string;
  deviceAdmin?: boolean;
  reservations?: boolean;
  atomicIntake?: boolean;
  hardened?: boolean;
  name: string;
  role: string;
  engagements: string[];
};
export async function api<T>(
  c: Connection,
  route: string,
  body: object,
): Promise<T> {
  const server = new URL(c.url);
  if (
    server.protocol !== "https:" &&
    !(
      server.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(server.hostname)
    )
  )
    throw Error("HTTPS required");
  const res = await fetch(server.origin + "/api/" + route, {
    method: "POST",
    headers: {
      ...vaultHeaders(),
      Authorization: "Bearer " + c.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (res.status === 428) throw Error(vaultMessage);
  if (res.status === 409 && route === "component") {
    const detail = await res.json();
    throw Error(
      detail.occupied
        ? "This workspace is occupied. Check the existing file before continuing."
        : detail.pending
          ? "A single reconciled trial with an independent review of its current revision and a clean ledger is required."
          : "Check that the component workspace exists and its assignment is unchanged.",
    );
  }
  if (!res.ok && route === "requests") {
    const detail = await res.json().catch(() => ({}));
    if (detail?.duplicate)
      throw Error(
        "A PDF is already in evidence. No files were imported. Request a replacement without duplicates.",
      );
    if (detail?.recipient)
      throw Error(
        "Enter the exact name of a client assigned to this engagement.",
      );
    if (res.status === 409)
      throw Error(
        "Refresh the request. The submission may have changed, a limit was reached or the engagement is locked.",
      );
  }
  if (!res.ok)
    throw Error(
      "Request failed (" +
        res.status +
        "). Check your account, connection and file.",
    );
  return res.json();
}
export const identity = (c: Connection) => api<Identity>(c, "profile", {});
export function Client() {
  const [login, set] = useState<{ c: Connection; user: Identity }>(),
    [eng, change] = useState(""),
    [err, E] = useState("");
  return (
    <div className="content">
      <h2>OpenAudit · Client requests</h2>
      {login ? (
        <>
          <div className="heading">
            <strong>{login.user.name}</strong>
            <button
              onClick={() => {
                set(undefined);
                change("");
              }}
            >
              Sign out
            </button>
          </div>
          <label>
            Engagement
            <select value={eng} onChange={(e) => change(e.target.value)}>
              {login.user.engagements.map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </label>
          <Requests key={eng} eng={eng} c={login.c} client events={[]} />
        </>
      ) : (
        <form
          className="group"
          onSubmit={async (f) => {
            f.preventDefault();
            const c = {
              url: location.origin,
              token: String(new FormData(f.currentTarget).get("token")),
            };
            try {
              const user = await identity(c);
              if (user.role !== "client" || !user.engagements.length)
                throw Error("Client account required");
              set({ c, user });
              change(user.engagements[0]);
            } catch (e) {
              E(String(e));
            }
          }}
        >
          <label>
            Client access token
            <input name="token" required type="password" autoComplete="off" />
          </label>
          {err && <p role="alert">{err}</p>}
          <button className="primary">View requests</button>
        </form>
      )}
    </div>
  );
}
function saveJSON(name: string, value: unknown) {
  return download(
    name + ".json",
    new TextEncoder().encode(JSON.stringify(value, null, 2)),
  );
}
type Upload = { name: string; data: string };
function composerList(text: string) {
  const result = requestList.safeParse({
    format: "org.openaudit.request-list/1",
    titles: text.split("\n").filter((t) => t.trim()),
  });
  if (!result.success)
    throw Error("Enter 1–25 different titles, up to 200 characters each.");
  return result.data;
}
export function Requests({
  eng,
  c,
  client = false,
  events,
}: {
  eng: string;
  c: Connection | null;
  client?: boolean;
  events: Event[];
}) {
  const [requests, set] = useState<Request[]>([]),
    [error, E] = useState(""),
    [pending, P] = useState(false),
    [batch, B] = useState(false),
    [batchId, newBatch] = useState(() => crypto.randomUUID()),
    [titles, T] = useState(
      "Inventory count sheets\nInventory valuation schedule\nCut-off invoices",
    ),
    [search, S] = useState("");
  const staff = !client && !isFrozen(events) && c?.role !== "reviewer";
  const send = <T,>(action: string, data = {}) =>
    api<T>(c!, "requests", { eng, action, ...data });
  async function fetchFiles(r: Request) {
    const response = await send<
      { files?: Upload[]; submission?: string } & Upload
    >("download", { id: r.id });
    if (response.submission !== r.submission)
      throw Error("Submission changed. Refresh first.");
    const files = response.files ?? [response];
    if (r.files) {
      if (files.length !== r.files.length) throw Error("File count changed.");
      for (const [i, file] of files.entries())
        if (
          file.name !== r.files[i].name ||
          (await hash(bytes(file.data))) !== r.files[i].hash
        )
          throw Error("File integrity check failed.");
    }
    return files;
  }
  async function requireIntake() {
    if (!(await identity(c!)).atomicIntake)
      throw Error(
        "Update the firm server to 0.45 or newer before creating requests or accepting files.",
      );
  }
  async function accept(r: Request) {
    await requireIntake();
    const documents = [];
    for (const file of await fetchFiles(r)) {
      const { value, info } = await inspectPdf(
        new File([bytes(file.data)], file.name),
      );
      const { data, ...fields } = value;
      documents.push({ value: fields, info });
    }
    await send("accept", { id: r.id, submission: r.submission, documents });
    try {
      await sync(eng, c!);
    } catch {
      E("Accepted by the firm. Reconnect and sync to load the evidence here.");
    }
  }
  async function refresh() {
    set(await send<Request[]>("list"));
  }
  async function run(fn: () => Promise<void>) {
    try {
      E("");
      P(true);
      await fn();
      await refresh();
    } catch (e) {
      E(String(e));
    } finally {
      P(false);
    }
  }
  useEffect(() => {
    if (c) refresh().catch((e) => E(String(e)));
  }, [eng, c?.url, c?.token]);
  if (!c)
    return (
      <p>
        Connect to your firm server using Local workspace to request documents.
      </p>
    );
  const filtered = requests.filter((r) =>
    [r.title, r.recipient, r.status]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      {!client && (
        <>
          <h2>Client requests</h2>
          <p>
            Clients use {new URL(c.url).origin}/#client with a separate client
            token.
          </p>
          {staff && (
            <form
              className="group"
              onSubmit={(f) => {
                f.preventDefault();
                const form = f.currentTarget,
                  fields = Object.fromEntries(new FormData(form));
                run(async () => {
                  await requireIntake();
                  const payload = {
                    ...fields,
                    requireAcknowledgement:
                      fields.requireAcknowledgement === "on",
                  };
                  if (batch)
                    await send("batch", {
                      ...payload,
                      batch: batchId,
                      titles: composerList(titles).titles,
                    });
                  else await send("request", payload);
                  newBatch(crypto.randomUUID());
                  form.reset();
                });
              }}
            >
              <label>
                Client account name
                <input required name="recipient" maxLength={200} />
              </label>
              <label>
                Request type
                <select
                  value={batch ? "list" : "single"}
                  onChange={(e) => B(e.target.value === "list")}
                >
                  <option value="single">Single document</option>
                  <option value="list">Reusable list</option>
                </select>
              </label>
              {batch ? (
                <>
                  <label>
                    Document titles · one per line
                    <textarea
                      rows={5}
                      required
                      value={titles}
                      onChange={(e) => T(e.target.value)}
                    />
                  </label>
                  <p>
                    Send up to 25 separate requests. Saved lists contain only
                    titles.
                  </p>
                  <div className="heading">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(() =>
                          saveJSON(
                            "synthetic-request-list",
                            composerList(titles),
                          ),
                        )
                      }
                    >
                      Save list
                    </button>
                    <label>
                      Load list
                      <input
                        type="file"
                        accept=".json"
                        disabled={pending}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file)
                            run(async () => {
                              if (file.size > 65536)
                                throw Error("List exceeds 64 KB.");
                              const parsed = requestList.safeParse(
                                JSON.parse(await file.text()),
                              );
                              if (!parsed.success)
                                throw Error(
                                  "Choose an OpenAudit list with 1–25 distinct titles.",
                                );
                              T(parsed.data.titles.join("\n"));
                            });
                        }}
                      />
                    </label>
                  </div>
                </>
              ) : (
                <label>
                  Requested document
                  <input required name="title" maxLength={200} />
                </label>
              )}
              <label>
                Due date
                <input type="date" required name="due" />
              </label>
              <label>
                <input type="checkbox" name="requireAcknowledgement" /> Require
                typed acknowledgement with each upload
              </label>
              <button disabled={pending} className="primary">
                {batch ? "Create request list" : "Create request"}
              </button>
            </form>
          )}
        </>
      )}
      <p>
        Synthetic data only. This portal requires a connection to the firm.
        Refresh to see replies.
      </p>
      <div className="heading">
        <label>
          Find requests
          <input
            type="search"
            placeholder="Title, account or status"
            value={search}
            onChange={(e) => S(e.target.value)}
          />
        </label>
        <button disabled={pending} onClick={() => run(async () => {})}>
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {pending && <p role="status">Processing request…</p>}
      {!requests.length && <p>No requests.</p>}
      {requests.length > 0 && !filtered.length && <p>No matching requests.</p>}
      {filtered.map((r) => (
        <section className="group request-card" aria-label={r.title} key={r.id}>
          <strong>{r.title}</strong>
          <p>
            {r.recipient} · Due {r.due} · {r.status} {r.name}
            {r.status === "Requested" &&
              r.due <
                new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                  .toISOString()
                  .slice(0, 10) && <strong> · Overdue</strong>}
          </p>
          {r.rejections?.map((v, i) => (
            <p key={i}>
              Returned · {v.name} · {v.by} · {v.at.slice(0, 10)} · {v.reason}
            </p>
          ))}
          {r.locked && <p>Closed at filing · read only</p>}
          {r.requireAcknowledgement && (
            <p>
              {r.acknowledgement
                ? "Acknowledged by " + r.acknowledgement.by
                : "Typed acknowledgement required"}
            </p>
          )}
          {r.received && (
            <p>
              Accepted by {r.receivedBy} · {r.received}
            </p>
          )}
          {r.files && (
            <details>
              <summary>Files and receipt · {r.files.length}</summary>
              {r.files.map((file, i) => (
                <div key={file.hash}>
                  <strong>{file.name}</strong>
                  <p>
                    SHA-256 <code>{file.hash}</code>
                  </p>
                  {!client && (
                    <button
                      disabled={pending}
                      onClick={() =>
                        run(async () => {
                          const files = await fetchFiles(r);
                          await download(
                            "synthetic-upload-" + (i + 1) + ".pdf",
                            bytes(files[i].data),
                          );
                        })
                      }
                    >
                      Save PDF {i + 1} for inspection
                    </button>
                  )}
                </div>
              ))}
              <p>
                The receipt includes the shared discussion and return history.
                Save it only in a controlled location.
              </p>
              <button
                disabled={pending}
                onClick={() =>
                  run(() =>
                    saveJSON("request-" + r.id, {
                      format: "org.openaudit.request-receipt/1",
                      eng,
                      request: r,
                    }),
                  )
                }
              >
                Save receipt
              </button>
            </details>
          )}
          <details>
            <summary>Shared discussion · {r.messages?.length || 0}</summary>
            {r.messages?.map((m, i) => (
              <blockquote key={i}>
                <strong>{m.by}</strong> · {m.role} · {m.at}
                <p>{m.text}</p>
              </blockquote>
            ))}
            {!r.locked && (client || staff) && r.status !== "Received" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    text = new FormData(form).get("text");
                  run(async () => {
                    await send("message", {
                      id: r.id,
                      submission: r.submission,
                      text,
                    });
                    form.reset();
                  });
                }}
              >
                <label>
                  Message visible to the client and audit team
                  <textarea name="text" required maxLength={1000} />
                </label>
                <button disabled={pending}>Post message</button>
              </form>
            )}
          </details>
          {r.reminders?.map((v) => (
            <p key={v.at}>
              Logged by {v.by} · Manual reminder · {v.at}
            </p>
          ))}
          {staff && !r.locked && r.status === "Requested" && (
            <details>
              <summary>Prepare reminder</summary>
              <label>
                Review before sending manually
                <textarea
                  readOnly
                  value={
                    "Hello " +
                    r.recipient +
                    ",\nPlease upload the requested synthetic document through the firm portal.\n" +
                    r.title +
                    " · Due " +
                    r.due +
                    "\nPlease do not email records or supply real data."
                  }
                />
              </label>
              <p>One entry per UTC day. Logging does not send a message.</p>
              <button
                disabled={
                  pending ||
                  r.reminders?.some(
                    (v) =>
                      v.at.slice(0, 10) ===
                      new Date().toISOString().slice(0, 10),
                  )
                }
                onClick={() =>
                  run(async () => {
                    await send("remind", { id: r.id });
                  })
                }
              >
                Log manual reminder
              </button>
            </details>
          )}
          {client && !r.locked && r.status === "Requested" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  fields = new FormData(form),
                  files = fields.getAll("files") as File[];
                run(async () => {
                  if (
                    !files.length ||
                    files.length > 10 ||
                    files.reduce((n, f) => n + f.size, 0) > 20000000
                  )
                    throw Error(
                      "Limit submissions to 10 PDFs and 20 MB combined.",
                    );
                  await send("submit", {
                    id: r.id,
                    ...(r.requireAcknowledgement
                      ? {
                          signedBy: fields.get("signedBy"),
                          confirm: fields.has("confirm"),
                        }
                      : {}),
                    files: await Promise.all(
                      files.map(async (file) => ({
                        name: file.name,
                        data: encode(new Uint8Array(await file.arrayBuffer())),
                      })),
                    ),
                  });
                  form.reset();
                });
              }}
            >
              <label>
                Upload 1–10 distinct PDFs, up to 20 MB combined
                <input
                  type="file"
                  name="files"
                  accept=".pdf"
                  multiple
                  required
                  disabled={pending}
                  onChange={(e) => {
                    const form = e.currentTarget.form!;
                    if (
                      !r.requireAcknowledgement &&
                      e.currentTarget.files?.length
                    )
                      form.requestSubmit();
                    else {
                      const check = form.elements.namedItem(
                        "confirm",
                      ) as HTMLInputElement | null;
                      if (check) check.checked = false;
                    }
                  }}
                />
              </label>
              {r.requireAcknowledgement ? (
                <>
                  <label>
                    Type your account name · {r.recipient}
                    <input
                      name="signedBy"
                      required
                      autoComplete="off"
                      maxLength={200}
                    />
                  </label>
                  <label>
                    <input name="confirm" type="checkbox" required />
                    {declaration}
                  </label>
                  <p>
                    Training acknowledgement only. The firm records your
                    account, time and file hashes.
                  </p>
                  <button className="primary" disabled={pending}>
                    Acknowledge and upload
                  </button>
                </>
              ) : (
                <p>Choosing files submits them immediately.</p>
              )}
            </form>
          )}
          {staff && !r.locked && r.status === "Submitted" && (
            <>
              <button
                className="primary"
                disabled={pending}
                onClick={() => run(() => accept(r))}
              >
                Import into evidence
              </button>
              <details>
                <summary>Return submission</summary>
                <form
                  onSubmit={(f) => {
                    f.preventDefault();
                    const reason = new FormData(f.currentTarget).get("reason");
                    run(async () => {
                      await send("reject", {
                        reason,
                        id: r.id,
                        submission: r.submission,
                      });
                    });
                  }}
                >
                  <label>
                    Reason for resubmission
                    <textarea name="reason" required maxLength={500} />
                  </label>
                  <p>
                    The portal keeps the file names and rejection history.
                    Returning removes these uploads from the portal.
                  </p>
                  <button disabled={pending}>Request replacement</button>
                </form>
              </details>
            </>
          )}
        </section>
      ))}
    </>
  );
}
