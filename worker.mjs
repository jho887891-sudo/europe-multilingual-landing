import { onRequestGet } from "./functions/api/geo.js";
import { DurableObject } from "cloudflare:workers";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SESSION_TTL_SECONDS = 12 * 60 * 60;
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

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function sessionKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createSession(secret) {
  const payload = base64UrlEncode(encoder.encode(JSON.stringify({
    exp: Date.now() + SESSION_TTL_SECONDS * 1000
  })));
  const key = await sessionKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
  return payload + "." + base64UrlEncode(signature);
}

async function isValidSession(request, secret) {
  try {
    if (!secret || secret.length < 32) return false;
    const token = cookieValue(request, "admin_session");
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return false;
    const key = await sessionKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(signature),
      encoder.encode(payload)
    );
    if (!valid) return false;
    const data = JSON.parse(decoder.decode(base64UrlDecode(payload)));
    return Number.isFinite(data.exp) && data.exp > Date.now();
  } catch {
    return false;
  }
}

function constantTimeEqual(left, right) {
  const a = encoder.encode(String(left));
  const b = encoder.encode(String(right));
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    difference |= (a[i] || 0) ^ (b[i] || 0);
  }
  return difference === 0;
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !!origin && origin === new URL(request.url).origin;
}

async function settingsRequest(env, path, method = "GET", body) {
  if (!env.SETTINGS) throw new Error("SETTINGS Durable Object binding is missing");
  const id = env.SETTINGS.idFromName("site-config");
  const stub = env.SETTINGS.get(id);
  return stub.fetch("https://settings.internal" + path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(ip || "unknown"));
  return base64UrlEncode(new Uint8Array(digest)).slice(0, 32);
}

function cookieHeader(token, maxAge = SESSION_TTL_SECONDS) {
  return "admin_session=" + token +
    "; Path=/api/admin; Max-Age=" + maxAge +
    "; HttpOnly; Secure; SameSite=Strict";
}

async function publicConfig(env) {
  const response = await settingsRequest(env, "/config");
  if (!response.ok) throw new Error("Could not read site configuration");
  const stored = await response.json();
  const whatsappNumbers = Array.isArray(stored.whatsappNumbers)
    ? stored.whatsappNumbers.map(item => item.number).filter(Boolean)
    : [];
  return json({ whatsappNumbers });
}

async function adminApi(request, env, pathname) {
  if (pathname === "/api/admin/login" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12 ||
        !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
      return json({ error: "Admin secrets are not configured. Add ADMIN_PASSWORD and SESSION_SECRET in Cloudflare." }, 503);
    }

    const ipHash = await hashIp(request.headers.get("CF-Connecting-IP") || "");
    const rateCheck = await settingsRequest(env, "/login/check", "POST", { ipHash, now: Date.now() });
    const rate = await rateCheck.json();
    if (rate.blocked) return json({ error: "Too many failed attempts. Try again in 15 minutes." }, 429);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
    if (!constantTimeEqual(body.password || "", env.ADMIN_PASSWORD)) {
      await settingsRequest(env, "/login/fail", "POST", { ipHash, now: Date.now() });
      return json({ error: "Incorrect password." }, 401);
    }

    await settingsRequest(env, "/login/clear", "POST", { ipHash });
    const token = await createSession(env.SESSION_SECRET);
    return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(token) });
  }

  if (pathname === "/api/admin/logout" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    return json({ ok: true }, 200, {
      "Set-Cookie": cookieHeader("", 0)
    });
  }

  if (!await isValidSession(request, env.SESSION_SECRET)) {
    return json({ error: "Authentication required." }, 401);
  }

  if (pathname === "/api/admin/session" && request.method === "GET") {
    return json({ authenticated: true });
  }

  if (pathname === "/api/admin/config" && request.method === "GET") {
    const response = await settingsRequest(env, "/config");
    if (!response.ok) return json({ error: "Could not load settings." }, 502);
    return json(await response.json());
  }

  if (pathname === "/api/admin/config" && request.method === "PUT") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    if (!(request.headers.get("Content-Type") || "").includes("application/json")) {
      return json({ error: "Content-Type must be application/json." }, 415);
    }

    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
    if (!Array.isArray(body.whatsappNumbers)) {
      return json({ error: "whatsappNumbers must be an array." }, 400);
    }
    if (body.whatsappNumbers.length > 20) {
      return json({ error: "You can manage up to 20 WhatsApp numbers." }, 400);
    }

    const seen = new Set();
    const whatsappNumbers = [];
    for (let index = 0; index < body.whatsappNumbers.length; index++) {
      const item = body.whatsappNumbers[index] || {};
      const raw = String(item.number || "").trim();
      if (!raw) continue;
      if (!/^\+?[0-9\s().-]+$/.test(raw)) {
        return json({ error: "Number " + (index + 1) + " contains unsupported characters." }, 400);
      }
      const number = raw.replace(/\D/g, "");
      if (!/^[1-9]\d{7,14}$/.test(number)) {
        return json({ error: "Number " + (index + 1) + " must include its country code and contain 8–15 digits." }, 400);
      }
      if (seen.has(number)) {
        return json({ error: "Duplicate WhatsApp number: " + number }, 400);
      }
      seen.add(number);
      whatsappNumbers.push({
        id: /^[a-zA-Z0-9_-]{1,64}$/.test(String(item.id || "")) ? String(item.id) : crypto.randomUUID(),
        label: String(item.label || "").trim().slice(0, 40) || "WhatsApp " + (index + 1),
        number
      });
    }

    const saved = {
      whatsappNumbers,
      updatedAt: new Date().toISOString()
    };
    const response = await settingsRequest(env, "/config", "PUT", saved);
    if (!response.ok) return json({ error: "Could not save settings." }, 502);
    return json(saved);
  }

  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/api/geo" && request.method === "GET") {
        return onRequestGet({ request });
      }
      if (pathname === "/api/public-config" && request.method === "GET") {
        return await publicConfig(env);
      }
      if (pathname.startsWith("/api/admin/")) {
        return await adminApi(request, env, pathname);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Worker request failed:", error);
      return json({ error: "Internal server error." }, 500);
    }
  }
};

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
