# Security — Don't get your credits drained

The single most common abuse vector for a browser-embedded LLM widget is **someone copying your config and burning your inference budget**. Here is how to defend.

## Pick a mode

### Mode 1 — Operator-paid via proxy (recommended)

The site owner pays. The browser talks to a small proxy you control; the proxy holds the LibertAI API key and shapes every request. **The browser never sees the key.**

See [`examples/proxy-node/`](./examples/proxy-node) for a reference Node.js proxy (plain `node:http`, ~250 lines, no framework, no vendor lock-in — port the logic to Cloudflare Workers / Vercel Edge / Lambda by swapping the transport). It is not a dumb forwarder — out of the box it enforces:

1. **Origin / Referer allowlist** — only your domain(s) get through.
2. **Per-IP rate limit** — caps a single abuser.
3. **Optional Cloudflare Turnstile** — invisible CAPTCHA, the proxy verifies the visitor token before forwarding.
4. **Hard request shaping** — clamp `max_tokens`, reject non-allowlisted models, cap message history, cap tool-call iterations.
5. **Clean error surface** — bubbles up `402 Payment Required` from LibertAI as a `429 Too Many Requests` to the widget.

> Always set a **budget cap on your LibertAI API key** as a last-line fuse, even with the proxy in front.

### Mode 2 — Visitor-paid via x402

Every LibertAI text model already supports the x402 payment protocol. The visitor's wallet pays per request; there is no shared pool to drain. **Zero infra cost to the operator.**

Trade-off: the visitor needs a wallet and a tiny USDC balance on Base. Best for technical audiences (developer docs).

### Mode 3 — Direct browser → LibertAI (not currently usable)

LibertAI does not expose anonymous free models — every endpoint requires either an API key (which you cannot put in the browser) or an x402 payment. So the only "no-backend" mode is Mode 2.

## Defense in depth, applies to every mode

- **Cheap default model.** Per-request blast radius is bounded by per-token cost.
- **Cap `max_tokens` server-side**, not in the client. A motivated abuser will edit the client.
- **Cap tool iterations server-side.** Same reason.
- **Budget cap on the LibertAI key** in the LibertAI dashboard.
- **Monitor**: log model name, token usage, origin, and IP from your proxy. Watch for anomalies.
- **Rotate the API key** if you ever see one in a public commit, in a screenshot, or in a browser network tab.

## Things that don't work

- **Hiding the key in env-baked JavaScript.** Anyone with devtools can read it.
- **Obfuscating the key.** Same.
- **Referer-only checks.** Referer is trivially spoofable from server-to-server. Use it as one signal, not the wall.
- **Client-side rate limits.** Easy to bypass.
