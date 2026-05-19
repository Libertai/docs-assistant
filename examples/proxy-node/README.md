# Reference proxy — plain Node.js

Vendor-neutral reference proxy for the LibertAI docs assistant. Plain `node:http`, no framework, no SDK lock-in. Runs anywhere Node ≥ 20 runs (VPS, Docker, systemd, Fly, Railway, Render, AWS, …). The shape-and-forward logic is the same logic you'd put in a Cloudflare Worker, Vercel Edge function, Hono, Fastify, etc. — the transport layer is the only thing that changes when you port.

## What it does

| Protection | Where in `server.mjs` |
| --- | --- |
| Origin / Referer allowlist | `originAllowed()` |
| Optional Cloudflare Turnstile (invisible CAPTCHA) | `verifyTurnstile()` |
| Per-IP sliding-window rate limit | `rateLimit()` |
| Model allowlist | `shapeBody()` — rejects 400 |
| `max_tokens` clamp | `shapeBody()` |
| History clamp (keep system + tail) | `shapeBody()` |
| Tool-iteration cap (strips `tools` once N tool messages seen) | `shapeBody()` |
| Upstream `402 Payment Required` → client `429` | main handler |
| Streaming SSE pass-through | `Readable.fromWeb(upstream.body).pipe(res)` |
| 200 kB request-body cap | `readBody()` |

## Quick start

```bash
cp .env.example .env
# edit .env: paste LIBERTAI_API_KEY, set ALLOWED_ORIGINS, etc.
node --env-file=.env src/server.mjs
```

Then point the widget at the proxy:

```ts
config: { baseURL: "http://localhost:8788" }
```

## Docker

```bash
docker build -t libertai-docs-proxy .
docker run --rm -p 8788:8788 --env-file .env libertai-docs-proxy
```

## systemd

```ini
# /etc/systemd/system/libertai-docs-proxy.service
[Service]
WorkingDirectory=/opt/libertai-docs-proxy
EnvironmentFile=/etc/libertai-docs-proxy.env
ExecStart=/usr/bin/node src/server.mjs
Restart=always
User=nobody

[Install]
WantedBy=multi-user.target
```

## Configuration (env vars)

See `.env.example`. The proxy refuses to start if `LIBERTAI_API_KEY` or `ALLOWED_MODELS` is missing.

| Var | Default | Notes |
| --- | --- | --- |
| `LIBERTAI_BASE_URL` | `https://api.libertai.io/v1` | Trailing slash optional. |
| `LIBERTAI_API_KEY` | *(required)* | Held server-side only. |
| `PORT` / `HOST` | `8788` / `0.0.0.0` | |
| `ALLOWED_ORIGINS` | empty (allow all — **dev only**) | Comma list of origins. `*` allowed but discouraged. |
| `ALLOWED_MODELS` | *(required)* | Comma list. Clients sending other models get 400. |
| `MAX_TOKENS_CAP` | `1024` | Hard upper bound; clients cannot raise. |
| `MAX_MESSAGES` | `30` | History clamp. System messages always preserved. |
| `MAX_TOOL_ITERATIONS` | `6` | Once exceeded, tools are stripped from the request. |
| `RATE_LIMIT_REQS` / `RATE_LIMIT_WINDOW_S` | `30` / `60` | Per source IP. In-memory; resets on restart. |
| `TURNSTILE_REQUIRED` | `false` | If `true`, requires `x-turnstile-token` header. |
| `TURNSTILE_SECRET_KEY` | — | Set when `TURNSTILE_REQUIRED=true`. |

## What this proxy does NOT do

- **No persistent rate-limit store.** The bucket is in-memory and resets on restart. For multi-instance deployments, swap `rateLimit()` for Redis or your platform's primitive.
- **No CAPTCHA UI.** Turnstile verification only — the widget side needs to obtain the token (use Cloudflare's challenge JS) and forward it as `x-turnstile-token`.
- **No daily budget tracking.** Set caps in your LibertAI dashboard as the last-line fuse.
- **No content moderation.** The model + LibertAI policies handle that.
- **No conversation logging.** The proxy is stateless beyond the rate-limit bucket.

## Behind a reverse proxy

If you're behind nginx / Caddy / a load balancer, make sure `X-Forwarded-For` is set; the proxy reads the first IP in that header for rate-limiting. Otherwise it falls back to the socket peer, which becomes the LB and you've effectively disabled per-IP limits.
