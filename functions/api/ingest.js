import { ensureAccountsTable, getDb } from "../_db.js";

export async function onRequestPost({ request, env }) {
  const authHeader = request.headers.get("authorization") || "";
  const expectedToken = env.INGEST_TOKEN;

  if (!expectedToken || authHeader !== `Bearer ${expectedToken}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const payload = await request.json();
    if (!payload.login) {
      return new Response(JSON.stringify({ error: "Missing login" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const db = getDb(env);
    await ensureAccountsTable(db);

    const login = String(payload.login);
    const label = String(payload.label || "");
    const currentBalance = Number(payload.balance) || 0;
    const currentEquity = Number(payload.equity) || 0;
    const initialSize = Number(payload.initialSize) || 6000;
    const candidatePeak = Math.max(initialSize, currentBalance, currentEquity);
    const now = Date.now();

    const record = {
      ...payload,
      login,
      peakBalance: candidatePeak,
      updatedAt: now
    };

    await db.execute({
      sql: `
        INSERT INTO accounts (login, label, peak_balance, payload_json, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(login) DO UPDATE SET
          label = excluded.label,
          peak_balance = MAX(accounts.peak_balance, excluded.peak_balance),
          payload_json = excluded.payload_json,
          updated_at = excluded.updated_at
      `,
      args: [login, label, candidatePeak, JSON.stringify(record), now]
    });

    return new Response(JSON.stringify({ ok: true, login }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
