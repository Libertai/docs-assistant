---
title: Vault
description: Cross-margin vault mechanics.
---

# Vault

The Vault is the cross-margin engine that backs Terminal positions. Each user has one vault per chain. The vault holds:

- Collateral (USDC, ETH, BTC, etc.)
- Open perpetual positions
- Realized funding payments

The vault is fully on-chain. Liquidations happen via a Dutch auction with a 30-second grace period.

## Risk parameters

Vault risk is managed by:

- Initial margin (10% of notional)
- Maintenance margin (5% of notional)
- Funding rate adjustments every hour
