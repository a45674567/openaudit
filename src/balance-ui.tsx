import {
  profiles,
  parseAccounts,
  sourceKey,
  trialSource,
  opening,
  type Receipt,
} from "./accounts";
import { isFrozen } from "./core";
import { useMemo, useState } from "react";
import { CheckCircle2, FileSpreadsheet, CircleAlert } from "lucide-react";
import { current, money, type Event } from "./core";
import { parseTrial, compare, type Inputs } from "./balance";
import { sheet } from "./files";
import { hash } from "./bytes";
import type { Append, Item } from "./audit";
import { Sign } from "./engagement";

type Import = Pick<Item<"balance">, "source" | "sourceHash" | "trial"> & {
  receipt?: Receipt;
};
function Report({ trial, movements }: Inputs) {
  const result = useMemo(
    () => compare({ trial, movements }),
    [trial, movements],
  );
  const [only, filter] = useState(false),
    [search, find] = useState(""),
    [page, move] = useState(0);
  const rows = result.rows.filter(
    (r) =>
      (!only || r.exception) &&
      r.account.toLowerCase().includes(search.toLowerCase().trim()),
  );
  const start = page * 50;
  return (
    <>
      <div className="balanceLine" role="status">
        {result.exceptions ? <CircleAlert /> : <CheckCircle2 />}
        <strong>
          {result.rows.length} accounts · {result.exceptions - result.controls}{" "}
          account exceptions · {result.controls} control exceptions
        </strong>
      </div>
      <p>
        Opening net {money(result.opening)} · Closing net{" "}
        {money(result.closing)} · Ledger net{" "}
        {money(result.debit - result.credit)}
      </p>
      <p>
        Absolute differences {money(result.absolute)}
        {result.missing > 0 &&
          " · Excludes " + result.missing + " missing trial balance accounts"}
      </p>
      <div className="balanceLine">
        <input
          type="search"
          aria-label="Find account"
          placeholder="Find account"
          value={search}
          onChange={(e) => {
            find(e.target.value);
            move(0);
          }}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => {
              filter(e.target.checked);
              move(0);
            }}
          />
          Exceptions only
        </label>
      </div>
      <div className="ledger">
        <table aria-label="Trial balance comparison">
          <thead>
            <tr>
              {[
                "Account",
                "Result",
                "Difference",
                "Opening",
                "Debits",
                "Credits",
                "Expected",
                "Closing",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 50).map((r) => (
              <tr
                key={r.account}
                className={r.exception ? "discrepancy" : undefined}
              >
                <td>{r.account}</td>
                <td>{r.status}</td>
                {[
                  r.difference,
                  r.opening,
                  r.debit,
                  r.credit,
                  r.expected,
                  r.closing,
                ].map((v, i) => (
                  <td key={i}>{v === null ? "—" : money(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>No accounts match this filter.</p>}
      </div>
      {rows.length > 50 && (
        <div className="balanceLine">
          <button disabled={page === 0} onClick={() => move(page - 1)}>
            Previous
          </button>
          {start + 1}–{Math.min(start + 50, rows.length)} of {rows.length}
          <button
            disabled={start + 50 >= rows.length}
            onClick={() => move(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

type Props = {
  events: Event[];
  append: Append;
  actor: string;
  ledger: Event;
  controls: Inputs["movements"] | string;
};
export function Reconciliation(props: Props) {
  const { events, ledger, controls, append } = props;
  const group = current(events).heads.get(ledger.id) || [];
  // Re-render the editor when revisions change so an incoming revision cannot be superseded unseen.
  return (
    <Editor
      key={[ledger.id, ...group.map((e) => e.id).sort()].join()}
      {...props}
      group={group}
    />
  );
}
function Editor({
  events,
  ledger,
  controls,
  append,
  actor,
  group,
}: Props & { group: Event[] }) {
  const [profile, choose] = useState<keyof typeof profiles | "Standard">(
    "Standard",
  );
  const [input, set] = useState<Import>(),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  if (ledger.payload.kind !== "ledger") return null;
  const l = ledger.payload;
  const blocked = !!(l.imbalances || l.rejected || !l.accepted);
  const conflict = group.length > 1;
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input || typeof controls === "string") return;
    const form = new FormData(e.currentTarget);
    const conclusion = String(form.get("conclusion")).trim();
    const investigation = String(form.get("investigation") ?? "").trim();
    if (
      !conclusion ||
      ((compare({ ...input, movements: controls }).exceptions ||
        input.receipt?.rejected.length ||
        blocked ||
        conflict) &&
        !investigation)
    ) {
      fail("Enter a conclusion and document all exceptions or conflicts.");
      return;
    }
    working(true);
    try {
      await append(
        {
          kind: "balance",
          ledgerHash: l.hash,
          source: input.source,
          sourceHash: input.sourceHash,
          trial: input.trial,
          movements: controls,
          conclusion,
          investigation,
        },
        ledger.id,
        group.map((v) => v.id),
        undefined,
        [],
        input.receipt ? { [sourceKey]: input.receipt } : undefined,
      );
    } finally {
      working(false);
    }
  };
  return (
    <section className="group balance">
      <h2>Trial balance reconciliation</h2>
      <p>
        Compare the same period in AUD. Import a CSV or Excel sheet with
        account, opening and closing columns. Enter debits as positive, credits
        as negative and use 0 for nil balances.
      </p>
      <p>
        Difference = reported closing − (opening + debits − credits). All three
        net controls should be zero.
      </p>
      {blocked && (
        <p role="alert">
          Only accepted ledger rows are included. Investigate rejected rows and
          unbalanced journals separately in Completion.
        </p>
      )}
      {conflict && (
        <p className="conflict">
          Concurrent comparisons. Inspect each result, select or import the
          correct trial balance and document how you reconciled the revisions.
        </p>
      )}
      {typeof controls === "string" && <p role="alert">{controls}</p>}
      {group.map((e) => {
        const p = e.payload;
        if (p.kind !== "balance") return null;
        const same =
          typeof controls !== "string" &&
          JSON.stringify(controls) === JSON.stringify(p.movements);
        return (
          <div key={e.id}>
            <h3>
              {p.source} · {e.by} · {new Date(e.at).toLocaleString()}
            </h3>
            {!same && (
              <p role="alert">
                Saved movements could not be reproduced. Investigate the ledger
                before submitting a new comparison.
              </p>
            )}
            <ReceiptView data={trialSource(e)} />
            <Report trial={p.trial} movements={p.movements} />
            <details>
              <summary>Source fingerprints</summary>
              <p>Trial balance · {p.sourceHash}</p>
              <p>Ledger CSV · {l.sourceHash}</p>
            </details>
            {p.investigation && <p>Investigation · {p.investigation}</p>}
            <p>Conclusion · {p.conclusion}</p>
            {!conflict && same && <Sign {...{ e, actor, events, append }} />}
            <button
              disabled={
                isFrozen(events) || busy || typeof controls === "string"
              }
              onClick={() => {
                fail("");
                set({
                  source: p.source,
                  sourceHash: p.sourceHash,
                  trial: p.trial,
                  receipt: trialSource(e),
                });
              }}
            >
              {conflict ? "Use this trial balance" : "Revise comparison"}
            </button>
          </div>
        );
      })}
      {typeof controls !== "string" && (
        <>
          <label>
            Balance export format
            <select
              disabled={busy}
              value={profile}
              onChange={(e) => {
                choose(e.target.value as typeof profile);
                set(undefined);
                fail("");
              }}
            >
              {["Standard", ...Object.keys(profiles)].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {profile !== "Standard" && (
            <p>
              Expected headings · {profiles[profile].join(", ")}. Use closing
              debit and credit balances, signed opening and prior-year balances.
            </p>
          )}
          <label>
            <span className="balanceLine">
              <FileSpreadsheet />
              {group.length ? "Replace trial balance" : "Import trial balance"}
            </span>
            <input
              type="file"
              accept=".csv,.xlsx"
              disabled={isFrozen(events) || busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                fail("");
                set(undefined);
                working(true);
                try {
                  const records = await sheet(file);
                  const { trial, receipt } =
                    profile === "Standard"
                      ? { trial: parseTrial(records), receipt: undefined }
                      : parseAccounts(profile, records);
                  set({
                    source: file.name,
                    sourceHash: await hash(
                      new Uint8Array(await file.arrayBuffer()),
                    ),
                    trial,
                    receipt,
                  });
                } catch (err) {
                  fail(String(err));
                } finally {
                  working(false);
                }
              }}
            />
          </label>
          {input && (
            <div key={input.sourceHash}>
              <h3>Preview · {input.source}</h3>
              <ReceiptView data={input.receipt} />
              {opening(events).length > 0 && (
                <Opening events={events} trial={input.trial} />
              )}
              <Report trial={input.trial} movements={controls} />
              <form onSubmit={save}>
                <label>
                  Exceptions, investigation and corrective work
                  <textarea
                    name="investigation"
                    maxLength={10000}
                    required={
                      !!compare({ ...input, movements: controls }).exceptions ||
                      !!input.receipt?.rejected.length ||
                      blocked ||
                      conflict
                    }
                  />
                </label>
                <label>
                  Reconciliation conclusion
                  <textarea name="conclusion" maxLength={10000} required />
                </label>
                <button className="primary" disabled={isFrozen(events) || busy}>
                  Submit reconciliation for review
                </button>
                <button
                  type="button"
                  disabled={isFrozen(events) || busy}
                  onClick={() => {
                    set(undefined);
                    fail("");
                  }}
                >
                  Cancel
                </button>
              </form>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function ReceiptView({ data }: { data?: Receipt }) {
  if (!data) return null;
  return (
    <details>
      <summary>
        {data.profile} · {data.prior.length} prior balances ·{" "}
        {data.rejected.length} rejected
      </summary>
      <p>
        Explain all rejected lines before submitting. Correct the source where
        appropriate.
      </p>
      {data.rejected.map((v) => (
        <p key={v.line}>
          Line {v.line} · {v.reason} · {v.cells.join(" / ")}
        </p>
      ))}
      <div className="ledger">
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Prior closing</th>
            </tr>
          </thead>
          <tbody>
            {data.prior.map((r) => (
              <tr key={r.account}>
                <td>{r.account}</td>
                <td>{money(BigInt(r.prior))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
function Opening({
  trial,
  events,
}: {
  trial: Inputs["trial"];
  events: Event[];
}) {
  const prior = opening(events),
    now = new Map(trial.map((r) => [r.account, r.opening]));
  const changed = prior.filter((r) => now.get(r.account) !== r.prior);
  return (
    <details>
      <summary>
        Opening comparison · {changed.length} changed or missing prior accounts
      </summary>
      {changed.map((r) => (
        <p key={r.account}>
          {r.account} · prior {money(BigInt(r.prior))} · opening{" "}
          {now.has(r.account) ? money(BigInt(now.get(r.account)!)) : "missing"}
        </p>
      ))}
    </details>
  );
}
