import { ensureAccountsTable, getDb } from "../_db.js";

function isAuthorized(request, env, url) {
  const pass = url.searchParams.get("key") || request.headers.get("x-dashboard-key");
  const expectedPass = env.DASHBOARD_KEY;
  return Boolean(expectedPass && pass === expectedPass);
}

function unauthorizedResponse() {
  return new Response(JSON.stringify({ error: "Clave incorrecta" }), {
    status: 401,
    headers: { "Content-Type": "application/json" }
  });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!isAuthorized(request, env, url)) {
    return unauthorizedResponse();
  }

  try {
    const db = getDb(env);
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

export async function onRequestDelete({ request, env }) {
  const url = new URL(request.url);
  if (!isAuthorized(request, env, url)) {
    return unauthorizedResponse();
  }

  let login = url.searchParams.get("login");
  if (!login) {
    try {
      const body = await request.json();
      login = body?.login;
    } catch (_) {}
  }

  if (!login) {
    return new Response(JSON.stringify({ error: "Missing login" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const db = getDb(env);
    await ensureAccountsTable(db);
    await db.execute({
      sql: "DELETE FROM accounts WHERE login = ?",
      args: [String(login)]
    });

    return new Response(JSON.stringify({ ok: true, login: String(login) }), {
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
