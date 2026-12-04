import { get, list } from "@vercel/blob";

const BLOB_PREFIX = "fundednext-accounts/";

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
    const blobs = [];
    let cursor;
    do {
      const page = await list({ prefix: BLOB_PREFIX, cursor });
      blobs.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    const accounts = (
      await Promise.all(
        blobs.map(async (blob) => {
          try {
            const res = await get(blob.pathname, { access: "private", useCache: false });
            if (res && res.statusCode === 200 && res.stream) {
              return await new Response(res.stream).json();
            }
          } catch (_) {}
          return null;
        })
      )
    ).filter(Boolean);

    accounts.sort((a, b) => (a.label || "").localeCompare(b.label || ""));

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
