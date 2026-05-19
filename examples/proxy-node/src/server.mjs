#!/usr/bin/env node
/**
 * Reference proxy for the LibertAI docs assistant.
 *
 * Plain Node.js — no framework, no vendor lock-in. Port to anything that
 * speaks HTTP (Bun, Deno, Cloudflare Workers, Lambda, …) by reusing the
 * shape-and-forward logic; only the transport layer changes.
 *
 * Protections (each in its own function, all callable independently):
 *   - Origin / Referer allowlist            (originAllowed)
 *   - Optional Cloudflare Turnstile         (verifyTurnstile)
 *   - Per-IP token-bucket rate limit        (rateLimit)
 *   - Request shaping (model / max_tokens /
 *     history length / tool-iteration cap)  (shapeBody)
 *
 * Streaming: the upstream SSE response body is piped through unmodified.
 */

import http from "node:http";
import { Readable } from "node:stream";

const env = process.env;

const CONFIG = {
  port: Number(env.PORT ?? 8788),
  host: env.HOST ?? "0.0.0.0",
  upstream: (env.LIBERTAI_BASE_URL ?? "https://api.libertai.io/v1").replace(
    /\/+$/,
    "",
  ),
  apiKey: env.LIBERTAI_API_KEY ?? "",
  allowedOrigins: (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  allowedModels: (env.ALLOWED_MODELS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  maxTokensCap: Number(env.MAX_TOKENS_CAP ?? 1024),
  maxMessages: Number(env.MAX_MESSAGES ?? 30),
  maxToolIterations: Number(env.MAX_TOOL_ITERATIONS ?? 6),
  rateLimitReqs: Number(env.RATE_LIMIT_REQS ?? 30),
  rateLimitWindowMs: Number(env.RATE_LIMIT_WINDOW_S ?? 60) * 1000,
  turnstileRequired: env.TURNSTILE_REQUIRED === "true",
  turnstileSecret: env.TURNSTILE_SECRET_KEY ?? "",
};

if (!CONFIG.apiKey) {
  console.error("FATAL: LIBERTAI_API_KEY is not set.");
  process.exit(1);
}
if (CONFIG.allowedModels.length === 0) {
  console.error("FATAL: ALLOWED_MODELS must list at least one model.");
  process.exit(1);
}

// --- in-memory per-IP rate limiter (sliding window) ---
const rlBuckets = new Map();

function rateLimit(ip) {
  const now = Date.now();
  const bucket = rlBuckets.get(ip) ?? [];
  const fresh = bucket.filter((t) => now - t < CONFIG.rateLimitWindowMs);
  if (fresh.length >= CONFIG.rateLimitReqs) {
    rlBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  rlBuckets.set(ip, fresh);
  return true;
}

// --- origin allowlist ---
function originAllowed(req) {
  if (CONFIG.allowedOrigins.length === 0) return true;
  if (CONFIG.allowedOrigins.includes("*")) return true;
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (origin && CONFIG.allowedOrigins.includes(origin)) return true;
  if (referer) {
    try {
      const u = new URL(referer);
      if (CONFIG.allowedOrigins.includes(u.origin)) return true;
    } catch {}
  }
  return false;
}

// --- Turnstile ---
async function verifyTurnstile(req) {
  if (!CONFIG.turnstileSecret) return false;
  const token = req.headers["x-turnstile-token"];
  if (!token) return false;
  const resp = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: CONFIG.turnstileSecret,
        response: String(token),
      }),
    },
  );
  if (!resp.ok) return false;
  const data = await resp.json().catch(() => null);
  return Boolean(data?.success);
}

// --- request shaping ---
function shapeBody(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "bad_json" };
  }
  if (!CONFIG.allowedModels.includes(body.model)) {
    return {
      ok: false,
      error: "model_not_allowed",
      allowed: CONFIG.allowedModels,
    };
  }
  body.max_tokens =
    typeof body.max_tokens === "number"
      ? Math.min(body.max_tokens, CONFIG.maxTokensCap)
      : CONFIG.maxTokensCap;

  if (Array.isArray(body.messages) && body.messages.length > CONFIG.maxMessages) {
    const sys = body.messages.filter((m) => m.role === "system");
    const rest = body.messages
      .filter((m) => m.role !== "system")
      .slice(-(CONFIG.maxMessages - sys.length));
    body.messages = [...sys, ...rest];
  }

  // Soft tool-iteration cap: once we've seen N tool results in this request,
  // strip the tools so the model is forced to answer.
  if (Array.isArray(body.messages)) {
    const toolCount = body.messages.filter((m) => m.role === "tool").length;
    if (toolCount >= CONFIG.maxToolIterations) {
      body.tools = undefined;
      body.tool_choice = "none";
    }
  }
  return { ok: true, body };
}

// --- HTTP helpers ---
function cors(headers, req) {
  const origin = req.headers.origin;
  if (!origin) return;
  const allowed =
    CONFIG.allowedOrigins.length === 0 ||
    CONFIG.allowedOrigins.includes("*") ||
    CONFIG.allowedOrigins.includes(origin);
  if (allowed) {
    headers["access-control-allow-origin"] = origin;
    headers["vary"] = "origin";
  }
}

// Always-on CORS for *error* responses so the browser shows the real
// status + body instead of masking everything as a generic "CORS error".
// This is safe: the body only says *why* we rejected, never forwards data.
function corsForError(headers, req) {
  const origin = req.headers.origin;
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["vary"] = "origin";
  }
}

function send(res, req, status, payload) {
  const headers = { "content-type": "application/json" };
  // For 4xx/5xx we always emit ACAO so the browser surfaces the error instead
  // of masking it as a generic CORS failure. The body only states *why*.
  if (status >= 400) corsForError(headers, req);
  else cors(headers, req);
  res.writeHead(status, headers);
  res.end(typeof payload === "string" ? payload : JSON.stringify(payload));
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  return req.socket.remoteAddress ?? "0.0.0.0";
}

// --- forward request ---
async function forward(body, accept, signal) {
  return fetch(`${CONFIG.upstream}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: accept || "text/event-stream",
      authorization: `Bearer ${CONFIG.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });
}

// --- main handler ---
const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    const headers = {
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type, x-turnstile-token",
      "access-control-max-age": "600",
    };
    // Preflight: echo the origin even if it's not in the allowlist, so the
    // browser sends the real POST and gets a meaningful 403 with reason.
    // The actual allowlist enforcement happens on the POST handler below.
    corsForError(headers, req);
    res.writeHead(204, headers);
    res.end();
    return;
  }

  if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
    send(res, req, 404, { error: "not_found" });
    return;
  }

  if (!originAllowed(req)) {
    send(res, req, 403, { error: "origin_not_allowed" });
    return;
  }

  if (CONFIG.turnstileRequired && !(await verifyTurnstile(req))) {
    send(res, req, 403, { error: "captcha_failed" });
    return;
  }

  if (!rateLimit(clientIp(req))) {
    send(res, req, 429, { error: "rate_limited" });
    return;
  }

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    send(res, req, 400, { error: "bad_json" });
    return;
  }

  const shaped = shapeBody(body);
  if (!shaped.ok) {
    send(res, req, 400, shaped);
    return;
  }

  const controller = new AbortController();
  req.on("close", () => controller.abort());

  let upstream;
  try {
    upstream = await forward(
      shaped.body,
      req.headers.accept,
      controller.signal,
    );
  } catch (e) {
    send(res, req, 502, { error: "upstream_unreachable", detail: String(e) });
    return;
  }

  if (upstream.status === 402) {
    send(res, req, 429, {
      error: "budget_exhausted",
      detail: "operator budget exhausted upstream",
    });
    return;
  }

  // Pipe response (streaming SSE or single JSON) back through.
  const respHeaders = {};
  for (const [k, v] of upstream.headers.entries()) {
    // drop hop-by-hop headers
    if (["content-length", "connection", "transfer-encoding"].includes(k))
      continue;
    respHeaders[k] = v;
  }
  cors(respHeaders, req);
  res.writeHead(upstream.status, respHeaders);
  if (upstream.body) {
    Readable.fromWeb(upstream.body).pipe(res);
  } else {
    res.end();
  }
});

function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", (c) => {
      s += c;
      if (s.length > 200_000) {
        // 200kB cap to stop oversized payloads
        req.destroy();
        reject(new Error("body_too_large"));
      }
    });
    req.on("end", () => resolve(s));
    req.on("error", reject);
  });
}

server.listen(CONFIG.port, CONFIG.host, () => {
  console.log(
    `[libertai-docs-proxy] listening on http://${CONFIG.host}:${CONFIG.port}`,
  );
  console.log(`  upstream: ${CONFIG.upstream}`);
  console.log(`  allowed origins: ${CONFIG.allowedOrigins.join(", ") || "(any)"}`);
  console.log(`  allowed models: ${CONFIG.allowedModels.join(", ")}`);
  console.log(
    `  caps: max_tokens<=${CONFIG.maxTokensCap}, messages<=${CONFIG.maxMessages}, tool_iters<=${CONFIG.maxToolIterations}`,
  );
  console.log(
    `  rate limit: ${CONFIG.rateLimitReqs} req / ${CONFIG.rateLimitWindowMs / 1000}s per IP`,
  );
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
