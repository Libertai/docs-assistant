#!/usr/bin/env node
// Deterministic mock of LibertAI's OpenAI-compatible chat completions endpoint.
// Looks at the user's last message and the conversation state and replies in
// a way that exercises the docs-assistant tool loop:
//   - First call: emit tool_calls (search_docs)
//   - After a `tool` response is seen for search_docs: emit tool_calls (read_page)
//   - After a `tool` response is seen for read_page: emit a streamed final answer
// Supports SSE streaming and the OpenAI tool-calls schema.

import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 8787);

function sse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = "";
    req.on("data", (c) => (chunks += c));
    req.on("end", () => resolve(chunks));
    req.on("error", reject);
  });
}

function classifyState(messages) {
  // Walk messages; track what tools have been called by looking at role:tool
  // entries with `name` set.
  let sawSearch = false;
  let sawRead = false;
  let lastUser = "";
  for (const m of messages) {
    if (m.role === "tool") {
      if (m.name === "search_docs") sawSearch = true;
      if (m.name === "read_page") sawRead = true;
    }
    if (m.role === "user" && typeof m.content === "string") {
      lastUser = m.content;
    }
  }
  return { sawSearch, sawRead, lastUser };
}

function streamFinalAnswer(res, lastUser) {
  // Stream a final assistant message in small chunks.
  const text = buildFinalAnswer(lastUser);
  const id = `chatcmpl-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);
  const base = (delta, finishReason = null) => ({
    id,
    object: "chat.completion.chunk",
    created,
    model: "mock-libertai",
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  });

  sse(res, base({ role: "assistant", content: "" }));
  // [\s\S] matches newlines too (plain `.` does not, so we'd silently drop \n)
  const tokens = text.match(/[\s\S]{1,12}/g) ?? [text];
  let i = 0;
  const tick = () => {
    if (i >= tokens.length) {
      sse(res, base({}, "stop"));
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }
    sse(res, base({ content: tokens[i] }));
    i++;
    setTimeout(tick, 20);
  };
  tick();
}

function buildFinalAnswer(lastUser) {
  return `The **Terminal** is HyperSwap's unified trading interface. It exposes a single order book for *both* perpetuals and spot, served from on-chain liquidity.

Key points:

- Non-custodial — keys never leave the user's wallet
- Cross-margin between perps and spot
- Multi-chain: Base, Arbitrum, Ethereum
- Conditional orders: \`stop-loss\`, \`take-profit\`, trailing stops

\`\`\`ts
// Example: open a perp position
await terminal.openPosition({ symbol: "ETH-PERP", size: 1 });
\`\`\`

See [the Terminal page](/docs/terminal) for full details, or the [HyperSwap repo](https://github.com/hyperswap/hyperswap).`;
}

function streamToolCall(res, toolName, args) {
  const id = `chatcmpl-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);
  const callId = `call_${toolName}_${Date.now()}`;

  const base = (delta, finishReason = null) => ({
    id,
    object: "chat.completion.chunk",
    created,
    model: "mock-libertai",
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  });

  // Send tool_call in two chunks (header + arguments) to exercise the builder.
  sse(
    res,
    base({
      role: "assistant",
      content: null,
      tool_calls: [
        {
          index: 0,
          id: callId,
          type: "function",
          function: { name: toolName, arguments: "" },
        },
      ],
    }),
  );

  const argStr = JSON.stringify(args);
  const half = Math.ceil(argStr.length / 2);
  setTimeout(() => {
    sse(
      res,
      base({
        tool_calls: [
          {
            index: 0,
            function: { arguments: argStr.slice(0, half) },
          },
        ],
      }),
    );
    setTimeout(() => {
      sse(
        res,
        base({
          tool_calls: [
            {
              index: 0,
              function: { arguments: argStr.slice(half) },
            },
          ],
        }),
      );
      setTimeout(() => {
        sse(res, base({}, "tool_calls"));
        res.write("data: [DONE]\n\n");
        res.end();
      }, 20);
    }, 20);
  }, 20);
}

const server = http.createServer(async (req, res) => {
  // CORS for browser callers
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type, authorization");
  res.setHeader("access-control-allow-methods", "POST, OPTIONS, GET");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/v1/models") {
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        object: "list",
        data: [{ id: "mock-libertai", object: "model", owned_by: "mock" }],
      }),
    );
    return;
  }

  if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  let body;
  try {
    const raw = await readBody(req);
    body = JSON.parse(raw || "{}");
  } catch (e) {
    res.writeHead(400);
    res.end("Bad JSON");
    return;
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  const { sawSearch, sawRead, lastUser } = classifyState(messages);

  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });

  if (!sawSearch) {
    streamToolCall(res, "search_docs", { query: lastUser.slice(0, 80) });
    return;
  }
  if (sawSearch && !sawRead) {
    // pick the first result from the search tool message
    const lastTool = [...messages].reverse().find(
      (m) => m.role === "tool" && m.name === "search_docs",
    );
    let pickedPath = "/docs/terminal";
    try {
      const arr = JSON.parse(lastTool?.content ?? "[]");
      if (Array.isArray(arr) && arr[0]?.path) pickedPath = arr[0].path;
    } catch {}
    streamToolCall(res, "read_page", { path: pickedPath });
    return;
  }
  streamFinalAnswer(res, lastUser);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-libertai] listening on http://127.0.0.1:${PORT}`);
});
