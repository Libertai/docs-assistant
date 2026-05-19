"use client";

import { usePathname } from "next/navigation";
import { DocsAssistantProvider } from "@libertai/docs-assistant-fumadocs";

const BASE_URL =
  process.env.NEXT_PUBLIC_LIBERTAI_BASE_URL ?? "http://127.0.0.1:8787/v1";
const MODEL = process.env.NEXT_PUBLIC_LIBERTAI_MODEL ?? "mock-libertai";

export function Assistant() {
  return (
    <DocsAssistantProvider
      usePathname={usePathname as () => string}
      config={{
        baseURL: BASE_URL,
        model: MODEL,
        title: "Ask the docs",
        projectInfo: `HyperSwap — a non-custodial perpetuals + spot DEX with a unified trading terminal.
Repo: https://github.com/hyperswap/hyperswap
These docs cover: the Terminal trading UI, the cross-margin Vault, and supported chains (Base, Arbitrum, Ethereum).
Out of scope: token economics, governance proposals, partner integrations — point users to the repo or Discord for those.`,
        suggestedQuestions: [
          "What is the Terminal?",
          "How does the Vault work?",
          "Which chains are supported?",
        ],
      }}
    />
  );
}
