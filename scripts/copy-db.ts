/**
 * Copies a whole Splitsies database into a new, empty one.
 *   pnpm backup                    Turso -> backups/<time>.db
 *   pnpm restore backups/<x>.db    that file -> the database in .env.turso
 */
import { mkdirSync } from "node:fs";
import { createClient, type Client } from "@libsql/client";
import { getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "../src/db/schema";

// Parents before children, so foreign keys always point at rows that exist.
const TABLES = [
  schema.trips,
  schema.members,
  schema.expenses,
  schema.expenseSplits,
  schema.payments,
  schema.activity,
].map(getTableName);

async function copy(from: Client, to: Client) {
  await migrate(drizzle(to), { migrationsFolder: "drizzle" });
  for (const table of TABLES) {
    const { rows } = await to.execute(`SELECT 1 FROM ${table} LIMIT 1`);
    if (rows.length > 0) throw new Error("The destination already has data. Restore into a new, empty database.");
  }

  const source = await from.transaction("read"); // One moment in time, even if someone is adding expenses.
  const target = await to.transaction("write"); // All or nothing.
  try {
    for (const table of TABLES) {
      const { columns, rows } = await source.execute(`SELECT * FROM ${table}`);
      const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
      for (let i = 0; i < rows.length; i += 200) {
        await target.batch(rows.slice(i, i + 200).map((row) => ({ sql, args: columns.map((c) => row[c]) })));
      }
      console.log(`${table}: ${rows.length}`);
    }
    await target.commit();
  } finally {
    source.close();
    target.close();
  }
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.turso first.");
  const live = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

  const [mode, file] = process.argv.slice(2);
  if (mode === "backup") {
    mkdirSync("backups", { recursive: true });
    const path = `backups/${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.db`;
    await copy(live, createClient({ url: `file:${path}` }));
    console.log(`Saved ${path}`);
  } else if (mode === "restore" && file) {
    await copy(createClient({ url: `file:${file}` }), live);
    console.log("Restored.");
  } else {
    throw new Error("Use: pnpm backup, or pnpm restore <file>");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
