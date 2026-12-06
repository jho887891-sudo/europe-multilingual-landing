import { DurableObject } from "cloudflare:workers";
import { onRequestGet } from "./functions/api/geo.js";

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/geo" && request.method === "GET") {
      return onRequestGet({ request });
    }
    return env.ASSETS.fetch(request);
  }
};

// Keep the deployed Durable Object available without restoring the old admin routes.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 8;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

export class SiteSettings extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/config" && request.method === "GET") {
      const config = await this.ctx.storage.get("site-config");
      return json(config || { whatsappNumbers: [], updatedAt: null });
    }
    if (pathname === "/config" && request.method === "PUT") {
      const config = await request.json();
      await this.ctx.storage.put("site-config", config);
      return json({ ok: true });
    }

    if (pathname.startsWith("/login/")) {
      const body = await request.json().catch(() => ({}));
      const ipHash = String(body.ipHash || "").slice(0, 64);
      if (!ipHash) return json({ error: "Missing key." }, 400);
      const key = "login-rate:" + ipHash;

      if (pathname === "/login/check" && request.method === "POST") {
        let entry = await this.ctx.storage.get(key);
        if (!entry || Date.now() >= entry.resetAt) entry = { count: 0, resetAt: Date.now() + LOGIN_WINDOW_MS };
        return json({ blocked: entry.count >= MAX_LOGIN_ATTEMPTS, resetAt: entry.resetAt });
      }
      if (pathname === "/login/fail" && request.method === "POST") {
        let entry = await this.ctx.storage.get(key);
        if (!entry || Date.now() >= entry.resetAt) entry = { count: 0, resetAt: Date.now() + LOGIN_WINDOW_MS };
        entry.count += 1;
        await this.ctx.storage.put(key, entry);
        return json({ ok: true });
      }
      if (pathname === "/login/clear" && request.method === "POST") {
        await this.ctx.storage.delete(key);
        return json({ ok: true });
      }
    }

    return json({ error: "Not found." }, 404);
  }
}
