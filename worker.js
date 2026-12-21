import { onRequestPost as ingestPost } from "./functions/api/ingest.js";
import {
  onRequestDelete as statusDelete,
  onRequestGet as statusGet
} from "./functions/api/status.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ingest") {
      if (request.method === "POST") {
        return ingestPost({ request, env, ctx });
      }
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (url.pathname === "/api/status") {
      if (request.method === "GET") {
        return statusGet({ request, env, ctx });
      }
      if (request.method === "DELETE") {
        return statusDelete({ request, env, ctx });
      }
      return new Response("Method Not Allowed", { status: 405 });
    }

    return env.ASSETS.fetch(request);
  }
};
