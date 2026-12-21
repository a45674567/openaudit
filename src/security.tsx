import { useState, useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, openVault, enableVault, isUnlocked } from "./store";
import { LockKeyhole } from "lucide-react";
export function lockWorkspace() {
  sessionStorage.clear();
  location.reload();
}
export function useVaultTimeout() {
  useEffect(() => {
    if (!isUnlocked()) return;
    let timer: number;
    const renew = () => {
      clearTimeout(timer);
      timer = window.setTimeout(lockWorkspace, 15 * 60000);
    };
    renew();
    window.addEventListener("openaudit-shell", renew);
    window.addEventListener("pointerdown", renew);
    window.addEventListener("keydown", renew);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("openaudit-shell", renew);
      window.removeEventListener("pointerdown", renew);
      window.removeEventListener("keydown", renew);
    };
  }, []);
}
export function Lock() {
  return (
    <button onClick={lockWorkspace}>
      <LockKeyhole />
      Lock workspace
    </button>
  );
}
export function Gate({ children }: { children: React.ReactNode }) {
  const config = useLiveQuery(async () => !!(await db.config.get("vault")));
  const [error, set] = useState(""),
    [unlocked, done] = useState(false);
  if (config === undefined)
    return <div className="empty">Opening workspace…</div>;
  if (!config || unlocked) return children;
  return (
    <div className="gate group">
      <h2>Unlock OpenAudit</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await openVault(String(new FormData(e.currentTarget).get("pass")));
            done(true);
          } catch (e) {
            set(String(e));
          }
        }}
      >
        <label>
          Workspace passphrase
          <input type="password" name="pass" autoFocus required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Unlock</button>
      </form>
    </div>
  );
}
export function Password({
  action,
  button,
}: {
  action: (password: string) => Promise<void>;
  button: string;
}) {
  const [error, set] = useState(""),
    [running, busy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (data.get("confirm") !== data.get("pass"))
          return set("Passphrases differ");
        try {
          busy(true);
          await action(String(data.get("pass")));
        } catch (e) {
          set(String(e));
        } finally {
          busy(false);
        }
      }}
    >
      <p>Use 12 or more characters. Lost passphrases cannot be recovered.</p>
      <label>
        New passphrase
        <input
          name="pass"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </label>
      <label>
        Confirm passphrase
        <input
          name="confirm"
          type="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={running} className="primary">
        {button}
      </button>
    </form>
  );
}
export function VaultSettings() {
  if (isUnlocked())
    return (
      <p>
        Device vault unlocked. Locks after 15 minutes without keyboard or
        pointer activity.
      </p>
    );
  return (
    <details>
      <summary>Encrypt local workspace</summary>
      <p>
        Protects saved events, firm records and PDF content on this device.
        Close other tabs first. Export a backup before enabling. Previously
        stored data can persist in device backups.
      </p>
      <Password
        action={async (password) => {
          await enableVault(password);
          sessionStorage.clear();
          location.reload();
        }}
        button="Encrypt and lock"
      />
    </details>
  );
}
