import { isFrozen } from "./core";
import { useEffect, useState } from "react";
import { bytes, encode } from "./bytes";
import { event, type Event } from "./core";
import { extractionKey } from "./extraction";
import { inspectPdf } from "./pdf";
import { vaultMessage, vaultHeaders, save, type Connection } from "./store";
type Request = {
  id: string;
  title: string;
  recipient: string;
  due: string;
  name?: string;
  status: string;
  submission?: string;
  reminders?: { by: string; at: string }[];
  rejections?: { reason: string; by: string; at: string; name: string }[];
};
type Identity = {
  device?: string;
  deviceAdmin?: boolean;
  reservations?: boolean;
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
    [pending, P] = useState(false);
  const send = <T,>(action: string, data = {}) =>
    api<T>(c!, "requests", { eng, action, ...data });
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
  return (
    <>
      {!client && (
        <>
          <h2>Client requests</h2>
          <p>
            Clients use {new URL(c.url).origin}/#client with a separate client
            token.
          </p>
          {!isFrozen(events) && c.role !== "reviewer" && (
            <form
              className="group"
              onSubmit={(f) => {
                f.preventDefault();
                const form = f.currentTarget,
                  fields = Object.fromEntries(new FormData(form));
                run(async () => {
                  await send("request", fields);
                  form.reset();
                });
              }}
            >
              <label>
                Client account name
                <input required name="recipient" maxLength={200} />
              </label>
              <label>
                Requested document
                <input required name="title" maxLength={200} />
              </label>
              <label>
                Due date
                <input type="date" required name="due" />
              </label>
              <button disabled={pending} className="primary">
                Create request
              </button>
            </form>
          )}
        </>
      )}
      <button disabled={pending} onClick={() => run(async () => {})}>
        Refresh
      </button>
      {error && <p role="alert">{error}</p>}
      {pending && <p role="status">Processing request…</p>}
      {!requests.length && <p>No requests.</p>}
      {requests.map((r) => (
        <div className="group" key={r.id}>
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
          {!client && r.status === "Requested" && (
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
              {r.reminders?.map((v) => (
                <p key={v.at}>
                  Logged by {v.by} · {v.at}
                </p>
              ))}
              {!isFrozen(events) && c.role !== "reviewer" && (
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
              )}
            </details>
          )}
          {client && r.status === "Requested" && (
            <label>
              Upload 1–10 PDFs, up to 20 MB combined
              <input
                disabled={pending}
                type="file"
                accept=".pdf"
                multiple
                onChange={(f) => {
                  const files = Array.from(f.target.files || []);
                  f.target.value = "";
                  if (!files.length) return;
                  run(async () => {
                    if (
                      files.length > 10 ||
                      files.reduce((n, f) => n + f.size, 0) > 20000000
                    )
                      throw Error(
                        "Limit submissions to 10 PDFs and 20 MB combined.",
                      );
                    await send("submit", {
                      id: r.id,
                      files: await Promise.all(
                        files.map(async (file) => ({
                          name: file.name,
                          data: encode(
                            new Uint8Array(await file.arrayBuffer()),
                          ),
                        })),
                      ),
                    });
                  });
                }}
              />
            </label>
          )}
          {!client &&
            !isFrozen(events) &&
            c.role !== "reviewer" &&
            r.status === "Submitted" && (
              <>
                <button
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      type Upload = { name: string; data: string };
                      const response = await send<
                        { files?: Upload[]; submission?: string } & Upload
                      >("download", { id: r.id });
                      if (response.submission !== r.submission)
                        throw Error("Submission changed. Refresh first.");
                      const batch: Event[] = [];
                      for (const file of response.files ?? [response]) {
                        const { value, info } = await inspectPdf(
                          new File([bytes(file.data)], file.name),
                        );
                        if (
                          !events.some(
                            (e) =>
                              e.payload.kind === "doc" &&
                              e.payload.value.hash === value.hash,
                          )
                        ) {
                          const v = event(eng, {
                            kind: "doc",
                            value: { ...value, request: r.id },
                          });
                          v.extensions = { [extractionKey]: info };
                          batch.push(v);
                        }
                      }
                      if (batch.length) await save(batch, events);
                      await send("accept", {
                        id: r.id,
                        submission: r.submission,
                      });
                    })
                  }
                >
                  Import into evidence
                </button>
                <details>
                  <summary>Return submission</summary>
                  <form
                    onSubmit={(f) => {
                      f.preventDefault();
                      const reason = new FormData(f.currentTarget).get(
                        "reason",
                      );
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
        </div>
      ))}
    </>
  );
}
