import { ensureAccountsTable, getDb } from "./_db.js";

export async function GET(req) {
  const url = new URL(req.url);
  const pass = url.searchParams.get("key") || req.headers.get("x-dashboard-key");
  const expectedPass = process.env.DASHBOARD_KEY;

  if (!expectedPass || pass !== expectedPass) {
    return new Response(JSON.stringify({ error: "Clave incorrecta" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const db = getDb();
    await ensureAccountsTable(db);

    const res = await db.execute(
      "SELECT payload_json, peak_balance, updated_at FROM accounts ORDER BY COALESCE(label, '') ASC"
    );

    const accounts = res.rows
      .map((row) => {
        try {
          const parsed = JSON.parse(String(row.payload_json));
          parsed.peakBalance = Math.max(
            Number(parsed.peakBalance) || 0,
            Number(row.peak_balance) || 0
          );
          parsed.updatedAt = Number(row.updated_at) || parsed.updatedAt;
          return parsed;
        } catch (_) {
          return null;
        }
      })
      .filter(Boolean);

    return new Response(JSON.stringify({ serverTime: Date.now(), accounts }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
