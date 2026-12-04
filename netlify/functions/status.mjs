import { getStore } from "@netlify/blobs";

export default async (req) => {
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
    const store = getStore("fundednext-accounts");
    const { blobs } = await store.list();

    const accounts = [];
    for (const blob of blobs) {
      const data = await store.get(blob.key);
      if (data) {
        accounts.push(JSON.parse(data));
      }
    }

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
};