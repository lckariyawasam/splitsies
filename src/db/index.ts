import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import type { Db } from "@/lib/store";
import * as schema from "./schema";

// Created on first use, so building the app doesn't need a database. Kept on
// globalThis so hot reloads in development don't pile up connections.
const cache = globalThis as unknown as { splitsiesDb?: Db };

export function getDb(): Db {
  if (!cache.splitsiesDb) {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url && process.env.VERCEL) {
      throw new Error("TURSO_DATABASE_URL is not set. Add it in the Vercel project settings.");
    }
    const client = createClient({
      url: url ?? "file:local.db",
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    cache.splitsiesDb = drizzle(client, { schema });
  }
  return cache.splitsiesDb;
}
