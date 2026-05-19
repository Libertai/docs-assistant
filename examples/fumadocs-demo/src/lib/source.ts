/**
 * Hand-authored source that matches the shape `FumadocsLikeSource` expects.
 * For the demo we want to keep the content pipeline tiny; in a real app this
 * would be a `loader({ source: docs.toFumadocsSource() })` from fumadocs-mdx.
 */

export interface DemoPage {
  url: string;
  data: {
    title: string;
    description: string;
    body: string;
  };
}

export const pages: DemoPage[] = [
  {
    url: "/docs",
    data: {
      title: "Introduction",
      description: "Welcome to the demo docs site.",
      body: `HyperSwap is a unified trading interface that lets you trade perpetual futures and spot markets through a single non-custodial UI. The platform is self-custodial: keys never leave the user's wallet.

This documentation covers three main topics:
- The Terminal, our trading interface
- The Vault, our cross-margin engine
- Integrations with external aggregators

Read the Terminal page next to learn how the trading UI is structured.`,
    },
  },
  {
    url: "/docs/terminal",
    data: {
      title: "Terminal",
      description: "The unified trading terminal.",
      body: `The Terminal is the heart of HyperSwap. It exposes:

- A unified order book for perpetuals and spot, served from on-chain liquidity
- A non-custodial signing flow — every order is signed in the user's wallet
- LibertAI-powered in-terminal assistant for natural-language order entry
- Sub-second latency via the operator's edge nodes

Key features:
1. Cross-margin between perps and spot positions
2. Conditional orders (stop-loss, take-profit, trailing stops)
3. Portfolio view with realized + unrealized PnL
4. Multi-chain support: Base, Arbitrum, Ethereum

The Terminal is open-source and the front-end can be self-hosted.`,
    },
  },
  {
    url: "/docs/vault",
    data: {
      title: "Vault",
      description: "Cross-margin vault mechanics.",
      body: `The Vault is the cross-margin engine that backs Terminal positions. Each user has one vault per chain. The vault holds:

- Collateral (USDC, ETH, BTC, etc.)
- Open perpetual positions
- Realized funding payments

The vault is fully on-chain. Liquidations happen via a Dutch auction with a 30-second grace period.

Vault risk is managed by:
- Initial margin (10% of notional)
- Maintenance margin (5% of notional)
- Funding rate adjustments every hour`,
    },
  },
];

/**
 * A `FumadocsLikeSource`-compatible object.
 */
export const source = {
  getPages(): DemoPage[] {
    return pages;
  },
  getPage(slug: string[] | undefined): DemoPage | null {
    const url = slug && slug.length > 0 ? `/docs/${slug.join("/")}` : "/docs";
    return pages.find((p) => p.url === url) ?? null;
  },
};

export const pageTree = {
  name: "Docs",
  children: pages.map((p) => ({
    type: "page" as const,
    name: p.data.title,
    url: p.url,
  })),
};
