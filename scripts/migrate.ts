import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url && process.env.VERCEL) throw new Error("TURSO_DATABASE_URL is not set.");
  const target = url ?? "file:local.db";
  const client = createClient({ url: target, authToken: process.env.TURSO_AUTH_TOKEN });
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  client.close();
  console.log(`Database is up to date (${target}).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
