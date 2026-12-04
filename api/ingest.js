import { get, put } from "@vercel/blob";

const BLOB_PREFIX = "fundednext-accounts";

export async function POST(req) {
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
      return new Response(JSON.stringify({ error: "Missing login" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const pathname = `${BLOB_PREFIX}/acc_${payload.login}.json`;

    let prevPeak = 0;
    if (payload.isTrailingMLL) {
      try {
        const existing = await get(pathname, { access: "private", useCache: false });
        if (existing && existing.statusCode === 200 && existing.stream) {
          const prev = await new Response(existing.stream).json();
          prevPeak = prev.peakBalance || 0;
        }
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

    await put(pathname, JSON.stringify(record), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json"
    });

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
}
