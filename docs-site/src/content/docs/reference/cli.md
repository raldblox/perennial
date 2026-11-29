---
title: Commands
description: The scripts in this repository, what each does, and what it needs.
---

## In `docs-site/`

| Command | What it does | Needs |
|---|---|---|
| `pnpm local-chain` | Installs the PQC stand-ins on anvil, deploys a test dollar, a yield source and the vault, registers two test keys, writes `.local/deployment.json`. | `anvil` running; `forge build` in `contracts/`. |
| `pnpm quickstart` | Runs the [local quickstart](/getting-started/quickstart-local/). | `pnpm local-chain` first. |
| `pnpm tsx examples/<file>.ts` | Runs one example. `PERENNIAL_NETWORK=testnet` for the testnet. | See [configuration](/reference/configuration/#example-environment). |
| `pnpm typecheck` | Type-checks every example. | |
| `pnpm contract-ref` | Regenerates the [contract reference](/reference/contract/) from the compiled contract. | `forge build` in `contracts/`. |
| `pnpm dev`, `pnpm build` | Serves or builds this site. | |

## In `contracts/`

| Command | What it does |
|---|---|
| `forge build`, `forge test` | Builds the contracts and runs the unit, fuzz and invariant tests. |
| `pnpm agent-lifecycle <step>` | An agent's whole life on the testnet, step by step: `agent-new`, `status`, `fund-agent`, `agent-register`, `window-open`, `open`, `pay`, `ledger`, `fund`, `close`, `succession`, `window-close`, or `all`. Stops before any transaction that could leave the owner below 3 QOR. |
| `pnpm link-agent --account qor1…` | Dry run of [linking an agent key with spending rules](/guides/link-an-agent-key/). `--broadcast` links for real. |

The testnet commands load phrases from git-ignored env files with `--env-file`. They never print a phrase or a key.
