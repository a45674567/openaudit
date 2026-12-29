import { useEffect, useState } from "react";
import { z } from "zod";
import type { Event } from "./core";
import { api } from "./requests";
import { db, expired, type Connection } from "./store";

async function request(
  c: Connection,
  eng: string,
  route: string,
  body: object,
) {
  const grant = await db.grants.get(eng);
  if (!grant || expired(grant) || !c.session || grant.session !== c.session)
    throw Error("Reconnect to verify access.");
  return api<unknown>(c, route, body);
}
const register = z.object({
  devices: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      label: z.string(),
      current: z.boolean(),
      revoked: z.boolean(),
      audit: z
        .object({ by: z.string(), reason: z.string(), at: z.iso.datetime() })
        .optional(),
    }),
  ),
});
type Device = z.infer<typeof register>["devices"][number];
export function DeviceAdmin({
  connection,
  eng,
}: {
  connection: Connection;
  eng: string;
}) {
  const [items, set] = useState<Device[]>(),
    [selected, select] = useState<Device>(),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  async function refresh(reason?: string) {
    wait(true);
    say("");
    try {
      const data = await request(
        connection,
        eng,
        "devices",
        reason && selected
          ? { action: "revoke", id: selected.id, reason }
          : { action: "list" },
      );
      const result = register.parse(data);
      set(result.devices);
      if (selected && reason)
        say("Revoked " + selected.label + " for " + selected.name + ".");
    } catch {
      set(undefined);
      say(
        "Could not confirm the device list. Reconnect and refresh before retrying.",
      );
    } finally {
      wait(false);
      select(undefined);
    }
  }
  return (
    <section className="deviceAdmin" aria-label="Device administration">
      <h3>Device administration</h3>
      <p>
        All registered staff credentials on this server. Revocation applies
        across engagements. Offline copies may remain available until access
        expires.
      </p>
      <button type="button" disabled={busy} onClick={() => refresh()}>
        Refresh registered devices
      </button>
      {message && <p role="status">{message}</p>}
      {items?.length === 0 && <p>No registered staff devices.</p>}
      {items?.map((item) => (
        <div key={item.id} className="credential">
          <strong>
            {item.name} · {item.label}
          </strong>
          {item.revoked ? (
            <p>
              Revoked
              {item.audit
                ? " · " +
                  item.audit.reason +
                  " · " +
                  item.audit.by +
                  " · " +
                  new Date(item.audit.at).toLocaleString()
                : " in configuration"}
            </p>
          ) : item.current ? (
            <p>Current credential</p>
          ) : selected === item ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                refresh(String(new FormData(e.currentTarget).get("reason")));
              }}
            >
              <label>
                Reason for revocation
                <select name="reason" required defaultValue="">
                  <option disabled value="">
                    Choose a reason
                  </option>
                  {[
                    "Lost device",
                    "Replacement",
                    "Access withdrawn",
                    "Exercise",
                  ].map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
              </label>
              <p>
                This credential cannot be reactivated here. A replacement
                requires a new token.
              </p>
              <div className="oaTools">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => select(undefined)}
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy}>
                  Confirm revocation
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              disabled={busy}
              aria-label={"Revoke " + item.label + " for " + item.name}
              onClick={() => {
                say("");
                select(item);
              }}
            >
              Revoke
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

const state = z.object({
  booking: z
    .object({ by: z.string(), until: z.number(), mine: z.boolean() })
    .nullable(),
});
export function Reservation({
  connection,
  entry,
}: {
  connection: Connection;
  entry: Event;
}) {
  const [status, set] = useState<z.infer<typeof state>>(),
    [busy, wait] = useState(false),
    [error, say] = useState("");
  const { eng, target } = entry;
  const { session, role } = connection;
  const [refresh, update] = useState(0);
  useEffect(() => {
    let live = true;
    if (busy) return;
    const check = async () => {
      try {
        const v = state.parse(
          await request(connection, eng, "reservations", {
            eng,
            target,
            action: "check",
          }),
        );
        if (live) {
          set(v);
          say("");
        }
      } catch {
        if (live) {
          set(undefined);
          say("Reservation unavailable. Check with the team before editing.");
        }
      }
    };
    check();
    const timer = setInterval(check, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [eng, target, session, busy, refresh]);
  async function change(action: string) {
    wait(true);
    try {
      const v = state.parse(
        await request(connection, eng, "reservations", { eng, target, action }),
      );
      set(v);
      say("");
    } catch {
      set(undefined);
      say("Could not confirm the reservation. Check with the team.");
    } finally {
      wait(false);
    }
  }
  const active = status?.booking;
  return (
    <section className="reservation" aria-label="Edit reservation">
      <strong role="status">
        {active
          ? "Reserved by " +
            active.by +
            " until " +
            new Date(active.until).toLocaleTimeString()
          : status
            ? "No active reservation"
            : error || "Checking reservation…"}
      </strong>
      <p>
        Reservations last 15 minutes. Other auditors can still edit. Reconcile
        concurrent changes after sync.
      </p>
      <div className="oaTools">
        {status && (!active || active.mine) && (
          <button
            disabled={busy}
            type="button"
            onClick={() => change("reserve")}
          >
            {active ? "Renew reservation" : "Reserve for editing"}
          </button>
        )}
        {active && (active.mine || role === "manager") && (
          <button
            disabled={busy}
            type="button"
            onClick={() => change("release")}
          >
            Release reservation
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => update((n) => n + 1)}
        >
          Check reservation
        </button>
      </div>
    </section>
  );
}
