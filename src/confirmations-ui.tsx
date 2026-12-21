import { useState, useMemo } from "react";
import {
  ArrowLeft,
  Download,
  FileText,
  Mail,
  Plus,
  Trash2,
} from "lucide-react";
import { money, decimal, event, uuid, type Event } from "./core";
import { toCents } from "./balance";
import { readiness } from "./audit";
import { Sign, type Props } from "./engagement";
import {
  confirmationIssue,
  confirmationSchema,
  difference,
  letterSchema,
  outcomes,
  roles,
  type Letter,
  type Confirmation,
  type Evidence,
} from "./confirmations";
import { letterFile } from "./letter";
import { download } from "./files";
import { hash, encode } from "./bytes";
import { openPdf } from "./pdf";
import { save } from "./store";
import { Viewer } from "./viewer";

type Case = ReturnType<typeof readiness>["requests"][number];
type Screen = Props & {
  canPrepare: boolean;
  openPaper: (target: string) => void;
};
const zero: Confirmation = {
  kind: "confirmation",
  sent: null,
  dispatch: "",
  followUp: "",
  outcome: "Awaiting reply",
  received: null,
  confirmed: null,
  reliability: "",
  alternatives: "",
  conclusion: "",
  reconciliation: [],
  evidence: [],
  paper: null,
  ready: false,
};
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const short = (id: string) => id.slice(0, 8).toUpperCase();
function RequestForm({
  cancel,
  create,
}: {
  cancel: () => void;
  create: (l: Letter) => void;
}) {
  const [negative, choose] = useState(false),
    [error, fail] = useState("");
  return (
    <>
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <h2>New confirmation</h2>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            read = (name: string) => String(form.get(name) ?? "").trim();
          try {
            const parsed = letterSchema.safeParse({
              kind: "letter",
              party: read("party"),
              side: read("side"),
              address: read("address"),
              replyTo: read("replyTo"),
              verification: read("verification"),
              selection: read("selection"),
              asOf: read("asOf"),
              due: read("due"),
              book: toCents(read("book")),
              mode: negative ? "Negative" : "Positive",
              negativeBasis: read("negativeBasis"),
              essential: form.has("essential"),
            });
            if (!parsed.success) return fail(parsed.error.issues[0].message);
            create(parsed.data);
          } catch (e) {
            fail(msg(e));
          }
        }}
      >
        <section className="group">
          <h3>Counterparty</h3>
          <div className="riskGrid">
            <label>
              Account type
              <select name="side">
                <option>Debtor</option>
                <option>Creditor</option>
              </select>
            </label>
            <label>
              Request type
              <select
                name="mode"
                onChange={(e) => choose(e.target.value === "Negative")}
              >
                <option>Positive</option>
                <option>Negative</option>
              </select>
            </label>
          </div>
          <label>
            Confirming party
            <input name="party" required maxLength={160} />
          </label>
          <label>
            Verified recipient address
            <input name="address" required maxLength={160} />
          </label>
          <label>
            Auditor return address
            <input name="replyTo" required maxLength={160} />
          </label>
          <div className="riskGrid">
            <label>
              Balance date
              <input name="asOf" type="date" required />
            </label>
            <label>
              Reply due
              <input name="due" type="date" required />
            </label>
            <label>
              Book balance · AUD
              <input name="book" required inputMode="decimal" />
            </label>
          </div>
          <small>
            Enter normal debtor and creditor balances as positive amounts. Use a
            negative value for a reversed balance.
          </small>
        </section>
        <section className="group">
          <h3>Auditor control · ASA 505</h3>
          <label>
            Selection rationale and assertions
            <textarea name="selection" required maxLength={5000} />
          </label>
          <label>
            How did you verify the recipient and maintain control?
            <textarea name="verification" required maxLength={5000} />
          </label>
          {negative ? (
            <>
              <label>
                Basis for a negative confirmation
                <textarea name="negativeBasis" required maxLength={5000} />
              </label>
              <small>
                Consider low assessed risk, effective controls, many small
                similar balances, few expected exceptions and whether recipients
                will act. Silence is not agreement.
              </small>
            </>
          ) : (
            <label className="check">
              <input type="checkbox" name="essential" />A direct positive
              response is essential
            </label>
          )}
        </section>
        <small>
          Creating a request fixes its terms. Download the letter and arrange
          delivery independently. No message will be sent.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Create request</button>
      </form>
    </>
  );
}
function portalRequest(events: Event[], digest: string) {
  for (const { payload } of events)
    if (
      payload.kind === "doc" &&
      payload.value.hash === digest &&
      payload.value.request
    )
      return payload.value.request;
}

function Sources({
  initialRole = "Direct reply",
  evidence,
  events,
  update,
}: {
  initialRole?: Evidence["role"];
  evidence: Evidence[];
  events: Event[];
  update?: (links: Evidence[]) => void;
}) {
  const [preview, show] = useState<Evidence>(),
    [id, select] = useState(""),
    [role, choose] = useState<Evidence["role"]>(initialRole),
    [page, go] = useState("1"),
    [error, fail] = useState(""),
    [busy, loading] = useState(false);
  const docs = events.flatMap((e) =>
    e.payload.kind === "doc" && e.payload.value.confirmationPages
      ? [{ e, doc: e.payload.value }]
      : [],
  );
  const selected = docs.find((x) => x.e.id === id),
    source = docs.find((x) => x.e.id === preview?.revision);
  const previewDoc = useMemo(
    () => source && { ...source.doc, id: source.e.target },
    [source?.e],
  );
  function link(ref: Evidence) {
    const saved = docs.find((x) => x.e.id === ref.revision);
    if (
      ref.role === "Direct reply" &&
      saved &&
      portalRequest(events, saved.doc.hash)
    )
      return fail("A client portal file cannot establish direct receipt.");
    if (
      evidence.some((r) => r.page === ref.page && r.revision === ref.revision)
    )
      return fail("This page is already linked.");
    if (evidence.length >= 20) return fail("Link up to 20 evidence pages.");
    fail("");
    update?.([...evidence, ref]);
    show(ref);
  }
  async function attach(file: File) {
    fail("");
    loading(true);
    try {
      if (file.size > 20000000) throw Error("Maximum PDF size is 20 MB.");
      const raw = new Uint8Array(await file.arrayBuffer()),
        digest = await hash(raw);
      const existing = docs.find((x) => x.doc.hash === digest);
      if (existing) {
        select(existing.e.id);
        go("1");
        link({ revision: existing.e.id, page: 1, role });
        return;
      }
      const request = portalRequest(events, digest);
      if (role === "Direct reply" && request)
        throw Error("A client portal file cannot establish direct receipt.");
      const data = encode(raw),
        pdf = await openPdf(data);
      const pages = pdf.numPages;
      await pdf.loadingTask.destroy();
      const record = event(events[0].eng, {
        kind: "doc",
        value: {
          name: file.name,
          hash: digest,
          data,
          ...(request ? { request } : {}),
          confirmationPages: pages,
          engine: "PDF.js",
          supplier: "",
          invoice: "",
          date: "",
          cents: 0,
          currency: "",
          abn: "",
          gst: "",
        },
      });
      await save([record]);
      select(record.id);
      go("1");
      link({ revision: record.id, page: 1, role });
    } catch (e) {
      fail(msg(e));
    } finally {
      loading(false);
    }
  }
  return (
    <>
      <h3>Source evidence</h3>
      {update && (
        <>
          <small>
            Use Direct reply only for written responses received directly from
            the confirming party. PDF imports are saved immediately. Removing a
            link keeps the original.
          </small>
          <label>
            Evidence role
            <select
              name="role"
              value={role}
              onChange={(e) => choose(e.target.value as Evidence["role"])}
            >
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Import and link PDF
            <input
              type="file"
              accept=".pdf"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) attach(f);
              }}
            />
          </label>
          {busy && <p role="status">Opening evidence…</p>}
          {!!docs.length && (
            <div className="riskGrid">
              <label>
                Saved PDF
                <select
                  value={id}
                  onChange={(e) => {
                    select(e.target.value);
                    go("1");
                  }}
                >
                  <option value="">Select a document</option>
                  {docs.map((x) => (
                    <option key={x.e.id} value={x.e.id}>
                      {x.doc.name} · {short(x.e.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Evidence page
                <input
                  type="number"
                  min={1}
                  max={selected?.doc.confirmationPages}
                  value={page}
                  onChange={(e) => go(e.target.value)}
                />
              </label>
              <button
                disabled={busy || !selected}
                onClick={() => {
                  const n = Number(page);
                  if (
                    !Number.isInteger(n) ||
                    n < 1 ||
                    n > (selected?.doc.confirmationPages ?? 0)
                  )
                    return fail("Choose a page in this PDF.");
                  link({ revision: id, page: n, role });
                }}
              >
                Link page
              </button>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {evidence.map((r, i) => {
        const x = docs.find((d) => d.e.id === r.revision);
        return (
          <div key={r.revision + r.page} className="balanceLine">
            <button
              className="doc"
              disabled={!x}
              onClick={() => show(preview === r ? undefined : r)}
            >
              <FileText />
              {r.role} · {x?.doc.name ?? "Waiting for PDF"} · p. {r.page}
            </button>
            {update && (
              <button
                aria-label={"Remove evidence " + (i + 1)}
                onClick={() => {
                  show(undefined);
                  update(evidence.filter((_, j) => i !== j));
                }}
              >
                <Trash2 />
              </button>
            )}
          </div>
        );
      })}
      {source && previewDoc && preview && (
        <div className="replyPdf">
          <Viewer
            key={source.e.id + preview.page}
            doc={previewDoc}
            initialPage={preview.page}
          />
          <button onClick={() => show(undefined)}>Close preview</button>
        </div>
      )}
    </>
  );
}
function planned(p: Confirmation) {
  return p.reconciliation.map((r) => ({
    reason: r.reason,
    amount: decimal(BigInt(r.amount)),
  }));
}
function OutcomeEditor({
  initial,
  request,
  events,
  papers,
  cancel,
  commit,
}: {
  initial: Confirmation;
  request: Case;
  events: Event[];
  papers: Event[];
  cancel: () => void;
  commit: (p: Confirmation) => void;
}) {
  const [p, set] = useState(initial),
    [error, fail] = useState(""),
    [amount, enter] = useState(
      p.confirmed === null ? "" : decimal(BigInt(p.confirmed)),
    ),
    [items, change] = useState(planned(p));
  const update = (patch: Partial<Confirmation>) => {
    fail("");
    set((prev) => ({ ...prev, ...patch }));
  };
  const direct = p.outcome === "Direct reply",
    reply = direct || p.outcome === "Unreliable reply",
    refused = p.outcome === "Management refusal",
    withdrawn = p.outcome === "Withdrawn";
  const stale = p.paper && !papers.some((x) => x.id === p.paper);
  function deltas() {
    return {
      confirmed: direct && amount.trim() ? toCents(amount) : null,
      reconciliation: direct
        ? items.map((r) => ({ ...r, amount: toCents(r.amount) }))
        : [],
    };
  }
  function calc() {
    try {
      return difference(request.letter, { ...p, ...deltas() });
    } catch {
      return null;
    }
  }
  const report = calc();
  function submit(ready: boolean) {
    try {
      const parsed = confirmationSchema.safeParse({
        ...p,
        ...deltas(),
        ready,
        received: reply ? p.received : null,
        sent: refused ? null : p.sent,
        dispatch: refused ? "" : p.dispatch,
      });
      if (!parsed.success) return fail(parsed.error.issues[0].message);
      if (stale)
        return fail(
          "Choose a current workpaper or detach the outdated reference.",
        );
      const issue = confirmationIssue(request.letter, parsed.data);
      if (issue) return fail(issue);
      commit(parsed.data);
    } catch (e) {
      fail(msg(e));
    }
  }
  return (
    <>
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <h2>{request.letter.party}</h2>
      </div>
      <section className="group">
        <h3>Dispatch and follow-up</h3>
        <label>
          Outcome
          <select
            name="outcome"
            value={p.outcome}
            onChange={(e) =>
              update({ outcome: e.target.value as Confirmation["outcome"] })
            }
          >
            {outcomes.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
        {!refused && (
          <>
            <label>
              Dispatch date
              <input
                name="sent"
                type="date"
                value={p.sent ?? ""}
                onChange={(e) => update({ sent: e.target.value || null })}
              />
            </label>
            <label>
              Channel and delivery reference
              <input
                name="dispatch"
                maxLength={5000}
                value={p.dispatch}
                onChange={(e) => update({ dispatch: e.target.value })}
              />
            </label>
          </>
        )}
        <label>
          {refused
            ? "Reason for refusal, assessment and escalation"
            : "Follow-up dates, actions and escalation"}
          <textarea
            name="followUp"
            value={p.followUp}
            maxLength={5000}
            onChange={(e) => update({ followUp: e.target.value })}
          />
        </label>
      </section>
      {reply && (
        <section className="group">
          <h3>Response</h3>
          <label>
            Received on
            <input
              name="received"
              type="date"
              value={p.received ?? ""}
              onChange={(e) => update({ received: e.target.value || null })}
            />
          </label>
          <label>
            Sender, direct receipt and reliability checks
            <textarea
              value={p.reliability}
              name="reliability"
              maxLength={5000}
              onChange={(e) => update({ reliability: e.target.value })}
            />
          </label>
          {direct && (
            <>
              <label>
                Confirmed balance · AUD
                <input
                  name="confirmed"
                  value={amount}
                  onChange={(e) => enter(e.target.value)}
                />
              </label>
              <strong>
                Book {money(BigInt(request.letter.book))} · Difference{" "}
                {report?.delta == null ? "—" : money(report.delta)}
              </strong>
              <small>
                Enter signed amounts to bridge the book balance to the reply.
                Investigate any misstatements separately.
              </small>
              {items.map((item, i) => (
                <div key={i} className="reconcileLine">
                  {(["reason", "amount"] as const).map((k) => (
                    <label key={k}>
                      {k === "reason" ? "Explanation" : "Signed AUD"}
                      <input
                        name={k}
                        maxLength={k === "reason" ? 500 : 48}
                        value={item[k]}
                        onChange={(e) =>
                          change(
                            items.map((x, j) =>
                              i === j ? { ...item, [k]: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                  <button
                    aria-label={"Remove explanation " + (i + 1)}
                    onClick={() => change(items.filter((_, j) => i !== j))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <div className="balanceLine">
                <button
                  disabled={items.length >= 100}
                  onClick={() => change([...items, { reason: "", amount: "" }])}
                >
                  <Plus />
                  Add reconciling item
                </button>
                <strong>
                  Unexplained{" "}
                  {report?.residual == null ? "—" : money(report.residual)}
                </strong>
              </div>
            </>
          )}
        </section>
      )}
      {!direct && !withdrawn && p.outcome !== "Awaiting reply" && (
        <section className="group">
          <h3>Alternative procedures</h3>
          <small>
            {request.letter.side === "Debtor"
              ? "Consider subsequent receipts, dispatch documents and sales cut-off."
              : "Consider subsequent payments, supplier statements and goods received records."}
          </small>
          <label>
            Procedures, evidence and findings
            <textarea
              name="alternatives"
              value={p.alternatives}
              maxLength={5000}
              onChange={(e) => update({ alternatives: e.target.value })}
            />
          </label>
        </section>
      )}
      <section className="group">
        <Sources
          key={p.outcome}
          initialRole={
            reply || p.outcome === "Awaiting reply"
              ? "Direct reply"
              : "Alternative"
          }
          evidence={p.evidence}
          events={events}
          update={(evidence) => update({ evidence })}
        />
        <label>
          Submitted workpaper
          <select
            name="paper"
            value={p.paper ?? ""}
            onChange={(e) => update({ paper: e.target.value || null })}
          >
            <option value="">No linked workpaper</option>
            {stale && (
              <option value={p.paper!} disabled>
                Reassess workpaper
              </option>
            )}
            {papers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.payload.kind === "paper" && x.payload.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {withdrawn ? "Reason for withdrawal" : "Conclusion and implications"}
          <textarea
            name="conclusion"
            maxLength={5000}
            value={p.conclusion}
            onChange={(e) => update({ conclusion: e.target.value })}
          />
        </label>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="balanceLine">
        <button onClick={() => submit(false)}>Save progress</button>
        <button className="primary" onClick={() => submit(true)}>
          Submit outcome for review
        </button>
      </div>
    </>
  );
}
function due(r: Case) {
  const now = new Date();
  const today = [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return r.status === "Awaiting reply" && r.letter.due < today;
}
export function Confirmations(props: Screen) {
  const { events, append, canPrepare, openPaper } = props;
  const { requests, papers, invalid } = readiness(events);
  const available = papers
    .flat()
    .filter(
      (e) =>
        e.payload.kind === "paper" && e.payload.ready && !invalid.has(e.target),
    );
  const root = events.find((e) => e.payload.kind === "eng")?.payload;
  const [target, select] = useState(""),
    [creating, begin] = useState(false),
    [editor, edit] = useState<{ initial: Confirmation; parents: string[] }>(),
    [error, fail] = useState(""),
    [query, search] = useState(""),
    [filter, limit] = useState("");

  if (creating)
    return (
      <div className="confirm">
        <RequestForm
          cancel={() => begin(false)}
          create={(l) => {
            const id = uuid();
            append(l, id, [], () => {
              select(id);
              begin(false);
            });
          }}
        />
      </div>
    );
  const active = requests.find((x) => x.request.target === target);
  if (active) {
    const { request, letter: l, versions, status } = active;
    if (editor)
      return (
        <div className="confirm">
          <OutcomeEditor
            {...{ events, request: active, papers: available }}
            initial={editor.initial}
            cancel={() => edit(undefined)}
            commit={(p) =>
              append(p, request.id, editor.parents, () => edit(undefined))
            }
          />
        </div>
      );
    const start = (initial: Confirmation) =>
      edit({ initial, parents: versions.map((v) => v.e.id) });
    async function exportLetter() {
      try {
        fail("");
        if (root?.kind !== "eng") throw Error("Missing engagement");
        const { extension, bytes } = await letterFile(l, root.name, request.id);
        await download("Confirmation-" + short(request.id) + extension, bytes);
        if (extension === ".txt")
          fail(
            "Exported as UTF-8 text to preserve characters unavailable in the PDF font.",
          );
      } catch (e) {
        fail(msg(e));
      }
    }
    return (
      <div className="confirm">
        <div className="heading">
          <button
            onClick={() => {
              select("");
              fail("");
            }}
          >
            <ArrowLeft />
            All confirmations
          </button>
          <button onClick={exportLetter}>
            <Download />
            Download letter
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <section className="group">
          <div className="heading">
            <h2>{l.party}</h2>
            <b className="riskStatus">{status}</b>
          </div>
          <strong>
            {money(BigInt(l.book))} · {l.side} · {l.mode} · {short(request.id)}
          </strong>
          <p>
            Balance at {l.asOf} · Reply due {l.due}
            {due(active) ? " · Overdue" : ""}
          </p>
          <p>
            Recipient · {l.address}
            <br />
            Return directly to · {l.replyTo}
          </p>
          <details>
            <summary>Selection and auditor control</summary>
            <p>{l.selection}</p>
            <p>{l.verification}</p>
            {l.negativeBasis && <p>{l.negativeBasis}</p>}
            <small>
              Prepared by {request.by} · {new Date(request.at).toLocaleString()}
            </small>
          </details>
          {l.essential && <p>A direct positive response is essential.</p>}
          {l.mode === "Negative" && (
            <p>Silence does not establish agreement.</p>
          )}
        </section>
        {!versions.length && (
          <>
            <p>
              Download the PDF for independent delivery. Record the dispatch
              date and reference here. OpenAudit sends no messages.
            </p>
            {canPrepare && (
              <button className="primary" onClick={() => start(zero)}>
                Record dispatch or outcome
              </button>
            )}
          </>
        )}
        {status === "Conflict" && (
          <p className="conflict">
            Concurrent outcomes. Compare the records and use one to reconcile
            the competing versions.
          </p>
        )}
        {status === "Reassess" && (
          <p role="alert">
            Supporting work changed. Reassess this outcome and update the paper
            reference.
          </p>
        )}
        {status === "Pending paper review" && (
          <p>Review the linked workpaper before approving this outcome.</p>
        )}
        {versions.map(({ e, p, delta, explained, residual }) => {
          const paper = events.find((x) => x.id === p.paper);
          return (
            <article key={e.id} className="group">
              <div className="heading">
                <h3>{p.outcome}</h3>
                {canPrepare && (
                  <button onClick={() => start(p)}>
                    {status === "Conflict"
                      ? "Use this outcome"
                      : "Update outcome"}
                  </button>
                )}
              </div>
              {p.sent && (
                <p>
                  Dispatched {p.sent} · {p.dispatch}
                </p>
              )}
              {p.followUp && <p>Follow-up · {p.followUp}</p>}
              {p.received && (
                <p>
                  Received {p.received} · {p.reliability}
                </p>
              )}
              {delta !== null && (
                <>
                  <div className="leadAmounts">
                    {[
                      ["Confirmed", BigInt(p.confirmed!)],
                      ["Difference", delta],
                      ["Explained", explained],
                      ["Unexplained", residual!],
                    ].map(([label, n]) => (
                      <span key={String(label)}>
                        <small>{String(label)}</small>
                        {money(BigInt(n))}
                      </span>
                    ))}
                  </div>
                  {p.reconciliation.map((v, i) => (
                    <p key={i}>
                      {money(BigInt(v.amount))} · {v.reason}
                    </p>
                  ))}
                </>
              )}
              {p.alternatives && <p>Alternatives · {p.alternatives}</p>}
              {!!p.evidence.length && (
                <Sources evidence={p.evidence} events={events} />
              )}
              {paper && (
                <button className="doc" onClick={() => openPaper(paper.target)}>
                  Open workpaper ·{" "}
                  {paper.payload.kind === "paper" && paper.payload.title}
                </button>
              )}
              {p.conclusion && <p>Conclusion · {p.conclusion}</p>}
              {["Awaiting review", "Reviewed", "Withdrawn"].includes(status) ? (
                <Sign e={e} {...props} />
              ) : (
                <small>
                  {e.by} · {new Date(e.at).toLocaleString()}
                </small>
              )}
            </article>
          );
        })}
      </div>
    );
  }
  const visible = requests.filter(
    (x) =>
      (!filter ||
        (filter === "Overdue"
          ? due(x)
          : filter === "Open"
            ? !x.complete
            : filter === "Differences"
              ? x.versions.some((v) => v.delta !== null && v.delta !== 0n)
              : filter === x.status ||
                filter === x.letter.side ||
                x.versions.some((v) => v.p.outcome === filter))) &&
      [x.letter.party, x.letter.address, x.request.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="confirm">
      <div className="heading">
        <h2>External confirmations</h2>
        {canPrepare && (
          <button className="primary" onClick={() => begin(true)}>
            <Plus />
            New request
          </button>
        )}
      </div>
      {!requests.length ? (
        <div className="empty">
          <Mail />
          <h3>Confirm account balances</h3>
          <p>
            Prepare debtor or creditor letters, track replies and document
            evidence for review. Keep control of delivery and direct replies
            outside the client portal.
          </p>
        </div>
      ) : (
        <>
          <p>
            Open {requests.filter((x) => !x.complete).length} · Overdue{" "}
            {requests.filter(due).length} · Reviewed{" "}
            {requests.filter((x) => x.status === "Reviewed").length}
          </p>
          <div className="riskGrid">
            <input
              type="search"
              placeholder="Find party or reference"
              aria-label="Find party or reference"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter confirmations"
              value={filter}
              onChange={(e) => limit(e.target.value)}
            >
              <option value="">All confirmations</option>
              {[
                "Open",
                "Overdue",
                "Differences",
                "Debtor",
                "Creditor",
                "Prepared",
                ...outcomes,
                "Draft",
                "Conflict",
                "Reassess",
                "Pending paper review",
                "Awaiting review",
                "Reviewed",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <section className="group">
            {!visible.length && <p>No matching confirmations.</p>}
            {visible.map((x) => (
              <button
                key={x.request.id}
                className="doc"
                onClick={() => select(x.request.target)}
              >
                <Mail />
                <span>
                  <strong>{x.letter.party}</strong>
                  <small>
                    {x.letter.side} · {x.letter.mode} · Due {x.letter.due} ·{" "}
                    {short(x.request.id)}
                    {x.versions.length === 1 &&
                      x.versions[0].p.outcome !== x.status &&
                      " · " + x.versions[0].p.outcome}
                  </small>
                </span>
                <span className="grow" />
                <span>
                  {money(BigInt(x.letter.book))}
                  <small className="riskStatus">
                    {due(x) ? "Overdue" : x.status}
                  </small>
                </span>
              </button>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
