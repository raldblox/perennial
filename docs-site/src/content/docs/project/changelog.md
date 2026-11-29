---
title: Changelog
description: What changed, by date. The commit history has every step.
---

## 29 November 2026

- App: the vault history reads resiliently over the public RPC. Requests are sent again when they stall, retried with backoff, and split when they keep failing. Rows show as they arrive, starting where a position was last active, and stay cached for the session.
- This documentation site.

## 23 November 2026

- `@pq-apps/perennial` 0.1.0 on npm: the vault's ABI, signed-action encoding, a position reader and the testnet addresses. The app and the scripts use it.
- Second AI contract review: four new tests, no change to the contract. See [contract reviews](/proof/audit/).
- `agent-lifecycle`: an agent's whole life on the testnet, from keys to succession, as one script. The [recorded run](/proof/testnet-run/).

## 22 November 2026

- The 4.29% vault, simulated at the Aave v3 USDC 30-day mean, replaces a round 5%.
- Link an agent key with chain-enforced spending rules (dry run).
- App: QoreX `@handles` as beneficiary or heir; reference-rate presets; "how long does a budget last".
- The demo position: 20 fUSD, budget mode, 1 fUSD per week, left open.

## 16 and 17 November 2026

- **Budget mode** and `fund`: an agent spends the deposit itself, at most a set amount per window, and anyone can pay income in.
- Signed `spend` to any recipient, with a `ref`; the buffer cap, with compounding above it.
- ERC-4626 and Aave v3 source adapters.
- Three testnet vaults deployed: no yield, simulated 4.29%, accelerated demo.
- First AI contract review.

## 15 November 2026

- The vault: positions, permissionless harvest, scheduled claims, check-ins, heirs, succession and an optional close, every one authorised by ML-DSA-87 signatures.
- The app: open a position, a position page, lookup by address.
