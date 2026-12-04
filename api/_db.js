import { createClient } from "@libsql/client";

let client;
let tableReady = false;

export function getDb() {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url || !authToken) {
      throw new Error("Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN");
    }
    client = createClient({ url, authToken });
  }
  return client;
}

export async function ensureAccountsTable(db) {
  if (tableReady) return;
  await db.execute(`
    CREATE TABLE IF NOT EXISTS accounts (
      login TEXT PRIMARY KEY,
      label TEXT,
      peak_balance REAL NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  tableReady = true;
}
