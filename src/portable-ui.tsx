import { useState } from "react";
import { FileCheck2 } from "lucide-react";
import { inspectArchive, verifyCopy } from "./archive";
import { hash } from "./bytes";
import { download } from "./files";

async function prepare(file: File) {
  const { events, version } = await inspectArchive(file, true);
  const root = events.find((e) => e.payload.kind === "eng")!.payload;
  if (root.kind !== "eng") throw Error("Missing engagement");
  const source = await hash(new Uint8Array(await file.arrayBuffer()));
  const data = await verifyCopy(events);
  const attachments = events.flatMap(({ payload: p }) => {
    if (p.kind === "doc") return [{ name: p.value.name, hash: p.value.hash }];
    if (p.kind === "ledger") return [{ name: p.source, hash: p.hash }];
    return [];
  });
  return {
    name: root.name,
    period: root.period,
    version,
    source,
    data,
    output: await hash(data),
    events: events.length,
    attachments,
    parents: events.reduce((n, e) => n + e.parents.length, 0),
  };
}

export function PortableCheck() {
  const [result, setResult] = useState<Awaited<ReturnType<typeof prepare>>>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="portableCheck">
      <p>
        Check a synthetic file on this device without adding it to the
        workspace. The app reopens a 2.0 copy and compares the history and
        original attachments.
      </p>
      <label>
        Choose an unencrypted .audit file
        <input
          type="file"
          accept=".audit"
          disabled={busy}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            if (!file) {
              setResult(undefined);
              return;
            }
            setError("");
            setResult(undefined);
            setBusy(true);
            try {
              setResult(await prepare(file));
            } catch (err) {
              setError("File check failed. " + String(err).slice(0, 300));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {busy && <p role="status">Checking history, attachments and copy…</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <section className="group">
            <strong role="status">
              <FileCheck2 size={19} aria-hidden="true" /> Verified 2.0 copy
            </strong>
            <h3>
              {result.name} · {result.period}
            </h3>
            <dl>
              <dt>Source format</dt>
              <dd>{result.version}</dd>
              <dt>Events</dt>
              <dd>{result.events}</dd>
              <dt>Revision links</dt>
              <dd>{result.parents}</dd>
              <dt>Attachments</dt>
              <dd>{result.attachments.length}</dd>
            </dl>
            <details>
              <summary>Compare SHA-256 fingerprints</summary>
              <p>Original file</p>
              <code>{result.source}</code>
              <p>Verified copy</p>
              <code>{result.output}</code>
              {result.attachments.map((item, i) => (
                <div key={i}>
                  <p>{item.name}</p>
                  <code>{item.hash}</code>
                </div>
              ))}
            </details>
          </section>
          <p>
            Save to a new location and keep the original. This check cannot
            establish authorship or audit sufficiency.
          </p>
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                await download(
                  "Verified-2.0-" + result.output.slice(0, 12) + ".audit",
                  result.data,
                );
              } catch (err) {
                setError("Could not save the copy. " + String(err));
              }
            }}
          >
            Save 2.0 copy
          </button>
        </>
      )}
    </div>
  );
}
