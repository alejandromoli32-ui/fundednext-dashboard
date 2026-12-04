import { getStore } from "@netlify/blobs";

export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const authHeader = req.headers.get("authorization") || "";
  const expectedToken = process.env.INGEST_TOKEN;

  if (!expectedToken || authHeader !== `Bearer ${expectedToken}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const payload = await req.json();
    if (!payload.login) {
      return new Response(JSON.stringify({ error: "Missing login" }), { status: 400 });
    }

    const store = getStore("fundednext-accounts");
    const key = `acc_${payload.login}`;

    const existingRaw = await store.get(key);
    let prevPeak = 0;
    if (existingRaw) {
      try {
        const prev = JSON.parse(existingRaw);
        prevPeak = prev.peakBalance || 0;
      } catch (_) {}
    }

    const currentBalance = Number(payload.balance) || 0;
    const currentEquity = Number(payload.equity) || 0;
    const initialSize = Number(payload.initialSize) || 6000;

    const peakBalance = Math.max(prevPeak, initialSize, currentBalance, currentEquity);

    const record = {
      ...payload,
      peakBalance,
      updatedAt: Date.now()
    };

    await store.set(key, JSON.stringify(record));

    return new Response(JSON.stringify({ ok: true, login: payload.login }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};