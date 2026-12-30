import migrations from "./migrations.json";

/** Samma fråga körs av Nodes inbyggda SQLite på egen dator och av ett Durable Object hos Cloudflare. */
type Rows = (query: string, args: unknown[]) => { columns: string[]; rows: unknown[][] };

/** Den del av D1:s gränssnitt som Prismas adapter använder. */
export function sqlFrom(run: Rows) {
  migrate(run);
  const prepare = (query: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => prepare(query, a),
    raw: async () => { const r = run(query, args); return [r.columns, ...r.rows]; },
    run: async () => { run(query, args); return { meta: { changes: run("SELECT changes()", []).rows[0][0] as number } }; },
  });
  return { prepare };
}
export type Sql = ReturnType<typeof sqlFrom>;

/** Lägger på de ändringar av databasen som saknas. */
function migrate(run: Rows) {
  run('CREATE TABLE IF NOT EXISTS "_migrations" ("name" TEXT PRIMARY KEY)', []);
  const done = new Set(run('SELECT "name" FROM "_migrations"', []).rows.map((r) => r[0]));
  for (const m of migrations.filter((x) => !done.has(x.name))) {
    for (const s of m.sql) run(s, []);
    run('INSERT INTO "_migrations" VALUES (?)', [m.name]);
  }
}

export function nodeSql(file: string): Sql {
  // Laddas så här för att inte följa med till Cloudflare.
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const fs = process.getBuiltinModule("node:fs");
  if (file.includes("/")) fs.mkdirSync(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  const d = new DatabaseSync(file);
  d.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
  return sqlFrom((query, args) => {
    const s = d.prepare(query);
    const columns = s.columns().map((c) => c.name);
    const rows = s.all(...(args as never[])) as Record<string, unknown>[];
    return { columns, rows: rows.map((r) => columns.map((c) => r[c])) };
  });
}
