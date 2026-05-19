#!/usr/bin/env node
// Spins up the mock LibertAI server + a demo dev server, then drives it
// with playwright. Reports PASS/FAIL on the assistant flow.

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const ROOT = new URL("../..", import.meta.url).pathname;

const target = process.argv[2] ?? "fumadocs";
const CONFIGS = {
  fumadocs: {
    dir: `${ROOT}/examples/fumadocs-demo`,
    devCmd: ["pnpm", "next", "dev", "-p", "3300"],
    url: "http://127.0.0.1:3300/docs",
    readyLine: /Ready|started server/i,
  },
  vitepress: {
    dir: `${ROOT}/examples/vitepress-demo`,
    devCmd: ["pnpm", "vitepress", "dev", "--port", "5300", "--host", "127.0.0.1"],
    url: "http://127.0.0.1:5300/",
    readyLine: /localhost:5300|127\.0\.0\.1:5300|vitepress.*ready/i,
  },
};

const cfg = CONFIGS[target];
if (!cfg) {
  console.error(`unknown target: ${target}`);
  process.exit(1);
}

const procs = [];
function spawnLogged(name, cmd, opts) {
  const p = spawn(cmd[0], cmd.slice(1), {
    cwd: opts.cwd,
    env: { ...process.env, ...(opts.env ?? {}) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  p.stdout.on("data", (d) => process.stdout.write(`[${name}] ${d}`));
  p.stderr.on("data", (d) => process.stderr.write(`[${name}] ${d}`));
  procs.push(p);
  return p;
}

async function waitFor(predicate, label, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (await predicate()) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`timeout waiting for ${label}`);
}

async function waitForUrl(url) {
  await waitFor(
    async () => {
      const r = await fetch(url).catch(() => null);
      return r && r.ok;
    },
    `${url} to respond OK`,
    90_000,
  );
}

async function main() {
  spawnLogged("mock", ["node", `${ROOT}/tools/mock-libertai/server.mjs`], {
    cwd: ROOT,
    env: { MOCK_PORT: "8787" },
  });
  await waitForUrl("http://127.0.0.1:8787/v1/models");

  spawnLogged("dev", cfg.devCmd, { cwd: cfg.dir });
  await waitForUrl(cfg.url);

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("[page error]", e));
  page.on("console", (m) => console.log(`[page ${m.type()}]`, m.text()));

  await page.goto(cfg.url, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="lda-launcher"]', { timeout: 15000 });
  console.log("[verify] launcher visible");

  await page.click('[data-testid="lda-launcher"]');
  await page.waitForSelector('[data-testid="lda-input"]', { timeout: 5000 });
  console.log("[verify] panel opened");

  await page.fill('[data-testid="lda-input"]', "What is the Terminal?");
  await page.click('[data-testid="lda-send"]');
  console.log("[verify] sent message");

  await page.waitForSelector('[data-testid="lda-msg-assistant"] .lda-bubble', {
    timeout: 20000,
  });

  // Wait for streaming to finish (Stop button gone, Send button back)
  await page.waitForSelector('[data-testid="lda-send"]', { timeout: 45000 });

  await page.waitForSelector('[data-testid="lda-citations"] a', {
    timeout: 5000,
  });

  const finalText = await page.textContent(
    '[data-testid="lda-msg-assistant"] .lda-bubble',
  );
  const citations = await page
    .locator('[data-testid="lda-citations"] a')
    .evaluateAll((nodes) =>
      nodes.map((a) => ({
        href: a.getAttribute("href"),
        text: a.textContent,
      })),
    );

  console.log("[verify] final assistant text:", finalText?.slice(0, 200));
  console.log("[verify] citations:", citations);

  if (!finalText || !finalText.toLowerCase().includes("terminal")) {
    throw new Error("expected 'terminal' in final assistant text");
  }
  if (citations.length === 0) throw new Error("no citations rendered");
  if (!citations.some((c) => c.href && c.href.includes("/docs/terminal"))) {
    throw new Error("expected citation linking to /docs/terminal");
  }

  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-testid="lda-launcher"]');
  await page.waitForSelector('[data-testid="lda-msg-user"]', { timeout: 5000 });
  const restored = await page.textContent('[data-testid="lda-msg-user"] .lda-bubble');
  if (!restored || !restored.includes("Terminal")) {
    throw new Error("history did not restore");
  }
  console.log("[verify] history restored after reload");

  await browser.close();
  console.log(`\nPASS — ${target}`);
}

function cleanup() {
  for (const p of procs) {
    try {
      p.kill("SIGTERM");
    } catch {}
  }
}

process.on("SIGINT", () => {
  cleanup();
  process.exit(1);
});

main()
  .then(() => {
    cleanup();
    setTimeout(() => process.exit(0), 200);
  })
  .catch((err) => {
    console.error("FAIL:", err);
    cleanup();
    setTimeout(() => process.exit(1), 200);
  });
