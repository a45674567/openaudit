import { useEffect, useState } from "react";
import Dexie, { type Table } from "dexie";
import { exercisePack, deliver, parseMarker } from "./drill";
import { download } from "./files";

type Alert = { id: string; time: number; delivered: boolean; ack: boolean };
const queue = new Dexie("openaudit-synthetic-alerts") as Dexie & {
  alerts: Table<Alert, string>;
};
queue.version(1).stores({ alerts: "id,time" });
const channel = "openaudit-drill-delivery";
function enabled() {
  return (
    sessionStorage.getItem(channel) === "yes" &&
    !("__TAURI_INTERNALS__" in window)
  );
}
let sending = false;
async function flush() {
  if (!enabled() || sending || !navigator.onLine) return;
  sending = true;
  try {
    for (const item of await queue.alerts.orderBy("time").toArray()) {
      if (item.delivered) continue;
      if (!(await deliver(item.id, enabled()))) break;
      await queue.alerts.update(item.id, { delivered: true });
    }
  } finally {
    sending = false;
  }
}

export function Exercise({ initial = "" }: { initial?: string }) {
  const [code, set] = useState(initial),
    [message, report] = useState(""),
    [log, show] = useState<Alert[]>([]),
    [active, enable] = useState(enabled);
  async function refresh() {
    show(await queue.alerts.orderBy("time").reverse().toArray());
  }
  useEffect(() => {
    const retry = () => {
      flush()
        .then(refresh)
        .catch(() => report("Cannot open the local exercise queue."));
    };
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);
  async function activate() {
    try {
      const id = code.trim();
      parseMarker(id);
      await queue.transaction("rw", queue.alerts, async () => {
        if (await queue.alerts.get(id)) return;
        if ((await queue.alerts.count()) >= 100) {
          const oldest = await queue.alerts
            .orderBy("time")
            .filter((a) => a.ack && a.delivered)
            .first();
          if (!oldest)
            throw Error(
              "Local queue full. Clear acknowledged exercises first.",
            );
          await queue.alerts.delete(oldest.id);
        }
        await queue.alerts.add({
          id,
          time: Date.now(),
          ack: false,
          delivered: false,
        });
      });
      report("Synthetic alert recorded on this device.");
      await refresh();
      await flush();
      await refresh();
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <section className="group exercise">
      <h3>Synthetic security exercise</h3>
      <p>
        Use only with demonstration packs. Activation records a code and time on
        this device. This separate demonstration log is outside the audit vault.
      </p>
      <label>
        Exercise code
        <input
          value={code}
          onChange={(e) => set(e.target.value)}
          autoComplete="off"
          maxLength={48}
        />
      </label>
      <button onClick={activate}>Activate synthetic alert</button>
      <p role="status">{message}</p>
      {!initial && (
        <>
          <button
            onClick={() =>
              exercisePack("request-" + crypto.randomUUID(), location.origin)
                .then((data) => download("Synthetic-requests.zip", data))
                .catch((e) => report(String(e)))
            }
          >
            Download synthetic request pack
          </button>
          {!("__TAURI_INTERNALS__" in window) && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => {
                    const on = e.target.checked;
                    sessionStorage.setItem(channel, on ? "yes" : "no");
                    enable(on);
                    if (on)
                      flush()
                        .then(refresh)
                        .catch((e) => report(String(e)));
                  }}
                />{" "}
                Send queued codes to this firm's same-origin exercise listener
                for this tab
              </label>
              {active && (
                <button
                  onClick={() =>
                    flush()
                      .then(refresh)
                      .catch((e) => report(String(e)))
                  }
                >
                  Retry delivery
                </button>
              )}
            </>
          )}
          <p>
            {active ? "Firm listener enabled" : "Local only"} · {log.length} of
            100 alerts
          </p>
          {log.map((a) => (
            <div key={a.id}>
              <small>
                {new Date(a.time).toLocaleString()} ·{" "}
                {a.delivered ? "Delivered" : "Local"}
              </small>
              <p>{a.id}</p>
              {a.ack ? (
                <button onClick={() => queue.alerts.delete(a.id).then(refresh)}>
                  Clear acknowledged exercise
                </button>
              ) : (
                <button
                  onClick={() =>
                    queue.alerts.update(a.id, { ack: true }).then(refresh)
                  }
                >
                  Acknowledge alert
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
export function DrillSettings() {
  const [open, set] = useState(false);
  return (
    <details onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Synthetic security exercise</summary>
      {open && <Exercise />}
    </details>
  );
}
