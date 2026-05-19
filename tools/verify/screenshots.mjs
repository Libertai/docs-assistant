#!/usr/bin/env node
// Take screenshots of both demos with the assistant open + a completed exchange.

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const ROOT = new URL("../..", import.meta.url).pathname;
const OUT_DIR = `${ROOT}/tools/verify/screenshots`;
import { mkdir } from "node:fs/promises";
await mkdir(OUT_DIR, { recursive: true });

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
async function waitForUrl(url, ms = 90_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const r = await fetch(url).catch(() => null);
    if (r && r.ok) return;
    await sleep(500);
  }
  throw new Error(`timeout waiting for ${url}`);
}

async function capture(label, url, file) {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="lda-launcher"]');
  await page.click('[data-testid="lda-launcher"]');
  await page.waitForSelector('[data-testid="lda-input"]');
  await page.fill('[data-testid="lda-input"]', "What is the Terminal?");
  await page.click('[data-testid="lda-send"]');
  await page.waitForSelector('[data-testid="lda-send"]', { timeout: 45000 });
  await page.waitForSelector('[data-testid="lda-citations"] a');
  await sleep(400);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`[${label}] saved ${file}`);
  await browser.close();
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
  await capture("fumadocs", "http://127.0.0.1:3300/docs", `${OUT_DIR}/fumadocs.png`);

  spawnLogged(
    "vp",
    ["pnpm", "vitepress", "dev", "--port", "5300", "--host", "127.0.0.1"],
    { cwd: `${ROOT}/examples/vitepress-demo` },
  );
  await waitForUrl("http://127.0.0.1:5300/");
  await capture("vitepress", "http://127.0.0.1:5300/", `${OUT_DIR}/vitepress.png`);

  console.log("done");
} finally {
  for (const p of procs) {
    try {
      p.kill("SIGTERM");
    } catch {}
  }
  setTimeout(() => process.exit(0), 300);
}
