import { DatabaseSync } from "node:sqlite";
import { AsyncLocalStorage } from "node:async_hooks";

function sqlite(path) {
  const db = new DatabaseSync(path);
  let tail = Promise.resolve();
  return {
    exec: (sql) => db.exec(sql),
    prepare: (sql) => db.prepare(sql),
    // Keep the single SQLite connection isolated across async operations.
    rollover(source, _destination, user, read, write) {
      return this.transaction(source, user, async () => write(await read()));
    },
    transaction(_eng, _user, work) {
      const next = tail.then(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await work((_workspace, inspect) => inspect());
          db.exec("COMMIT");
          return result;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      });
      tail = next.catch(() => {});
      return next;
    },
  };
}
export async function openDatabase() {
  if (!process.env.AUDIT_POSTGRES)
    return sqlite(process.env.AUDIT_DB || "audit.sqlite");
  const { default: postgres } = await import("postgres");
  const pool = postgres(process.env.AUDIT_POSTGRES, { max: 8 });
  const [{ unsafe }] =
    await pool`SELECT rolsuper OR rolbypassrls OR NOT pg_has_role(current_user,'openaudit_app','USAGE')
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('changes'::regclass,'requests'::regclass,'drafts'::regclass,'transfer_parts'::regclass,'firm_records'::regclass)
 AND (NOT relrowsecurity OR pg_has_role(current_user,relowner,'USAGE'))) AS unsafe FROM pg_roles WHERE rolname=current_user`;
  if (unsafe)
    throw Error(
      "Use a non-owner login inheriting openaudit_app with row security enabled",
    );
  const scope = new AsyncLocalStorage();
  return {
    // PostgreSQL DDL runs only through deployment/postgres.sql.
    exec() {},
    prepare(text) {
      let i = 0;
      const sql = text
        .replaceAll("?", () => "$" + ++i)
        .replaceAll("unixepoch()", "floor(extract(epoch FROM now()))::bigint");
      const query = (...args) => (scope.getStore() || pool).unsafe(sql, args);
      return {
        get: async (...args) => (await query(...args))[0],
        all: query,
        run: query,
        async *iterate(...args) {
          for await (const page of query(...args).cursor(1))
            yield { ...page[0], seq: Number(page[0].seq) };
        },
      };
    },
    rollover(source, destination, user, read, write) {
      return pool.begin(async (tx) => {
        // Use the same locks as sync, always in the same order. Row security
        // exposes a single engagement at a time, even inside the transaction.
        for (const id of [source, destination].sort())
          await tx`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))`;
        await tx`SELECT set_config('audit.eng',${source},true),set_config('audit.role',${user.role},true),set_config('audit.actor',${user.name},true)`;
        const result = await scope.run(tx, read);
        await tx`SELECT set_config('audit.eng',${destination},true)`;
        return scope.run(tx, () => write(result));
      });
    },
    transaction(eng, user, work) {
      return pool.begin(async (tx) => {
        await tx`SELECT set_config('audit.eng',${eng},true),set_config('audit.role',${user.role},true),set_config('audit.actor',${user.name},true)`;
        // Serialize writers within one engagement. Allocating sequence numbers
        // out of commit order could otherwise skip an unseen event at a cursor.
        await tx`SELECT pg_advisory_xact_lock(hashtextextended(${eng},0))`;
        // The parent is already locked. A component can never be a parent or
        // rollover destination. Only the server's return comparison switches
        // scope, one component at a time. Restore it before writing the result.
        async function inspectComponent(workspace, inspect) {
          await tx`SELECT pg_advisory_xact_lock(hashtextextended(${workspace},0))`;
          await tx`SELECT set_config('audit.eng',${workspace},true),set_config('audit.role','reviewer',true)`;
          try {
            return await inspect();
          } finally {
            await tx`SELECT set_config('audit.eng',${eng},true),set_config('audit.role',${user.role},true)`;
          }
        }
        return scope.run(tx, () => work(inspectComponent));
      });
    },
  };
}
