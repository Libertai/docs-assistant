#!/usr/bin/env node
// Inspect rendered HTML of the assistant bubble after a completed exchange.
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const ROOT = new URL("../..", import.meta.url).pathname;
const procs = [];
function spawnLogged(name, cmd, opts) {
  const p = spawn(cmd[0], cmd.slice(1), {
    cwd: opts.cwd,
    env: { ...process.env, ...(opts.env ?? {}) },
    stdio: "ignore",
  });
  procs.push(p);
  return p;
}
async function waitForUrl(url, ms = 90_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const r = await fetch(url).catch(() => null);
    if (r && r.ok) return;
    await sleep(500);
  }
  throw new Error(`timeout ${url}`);
}

try {
  spawnLogged("mock", ["node", `${ROOT}/tools/mock-libertai/server.mjs`], {
    cwd: ROOT,
    env: { MOCK_PORT: "8787" },
  });
  await waitForUrl("http://127.0.0.1:8787/v1/models");

  spawnLogged("fum", ["pnpm", "next", "dev", "-p", "3300"], {
    cwd: `${ROOT}/examples/fumadocs-demo`,
  });
  await waitForUrl("http://127.0.0.1:3300/docs");

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:3300/docs", { waitUntil: "networkidle" });
  await page.click('[data-testid="lda-launcher"]');
  await page.fill('[data-testid="lda-input"]', "What is the Terminal?");
  await page.click('[data-testid="lda-send"]');
  await page.waitForSelector('[data-testid="lda-send"]', { timeout: 45000 });
  await page.waitForSelector('[data-testid="lda-citations"] a');
  await sleep(500);
  const html = await page.innerHTML('[data-testid="lda-msg-assistant"] .lda-bubble');
  console.log("===== assistant bubble innerHTML =====");
  console.log(html);
  await browser.close();
} finally {
  for (const p of procs) {
    try {
      p.kill("SIGTERM");
    } catch {}
  }
  setTimeout(() => process.exit(0), 300);
}
