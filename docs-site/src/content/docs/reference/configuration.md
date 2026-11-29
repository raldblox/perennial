---
title: Configuration
description: A position's terms, the package's defaults, and the environment variables the examples read.
---

## A position's terms: `OpenParams`

Fixed at opening. None can be changed later, except the heirs, by the beneficiary's signature.

| Field | Type | Meaning | Constraint |
|---|---|---|---|
| `amount` | `uint256` | Principal deposited into the yield source. | More than zero. |
| `beneficiary` | `address` | The agent. Signs spends, claims, check-ins and heir changes. | A registered, proven ML-DSA-87 key. |
| `payoutAmount` | `uint256` | Budget per window in budget mode; otherwise the amount a claim pays per interval. Zero means "everything in the buffer" outside budget mode. | More than zero in budget mode. |
| `payoutInterval` | `uint64` | Seconds per window or payout period. | More than zero. |
| `checkInPeriod` | `uint64` | Seconds of silence before succession can start (plus grace). | More than zero. |
| `gracePeriod` | `uint64` | Extra seconds before succession. | |
| `ownerCanClose` | `bool` | Whether the owner may close and take the principal back. | If true, the owner needs a proven key. |
| `heirs` | `Heir[]` | `(account, bps)` pairs paid after succession. | At most 16; weights total 10,000; no duplicates. |
| `bufferCap` | `uint256` | Income above this compounds into principal. `2^256 - 1` for no cap. | |
| `budgetMode` | `bool` | Spends and claims may draw on principal, within the budget. | |

## Package constants

| Export | Value | Meaning |
|---|---|---|
| `DEFAULT_SIGNATURE_LIFETIME` | `600n` | Seconds of chain time a prepared action stays valid. Pass another lifetime to `prepareAction`. |
| `ACTION_DOMAIN` | `keccak256("Perennial.Action")` | Domain tag at the start of every signed message. |
| `NO_PARAMS` | `0x00…00` | The parameters hash of check-in, claim and close. |
| `Action` | `CheckIn 0, Claim 1, SetHeirs 2, Close 3, Spend 4` | The vault's action enum. |

## Example environment

The examples in `docs-site/examples/` read:

| Variable | Default | Meaning |
|---|---|---|
| `PERENNIAL_NETWORK` | `local` | `local` (the chain from `pnpm local-chain`) or `testnet`. |
| `OWNER_MNEMONIC` | | Testnet only: your phrase. Load it from an env file. |
| `AGENT_MNEMONIC` | | Testnet only: the agent's phrase. |
| `PERENNIAL_VAULT` | the no-yield vault | Testnet only: another vault address. |
| `MERCHANT` | your address | Testnet only: who the spend example pays. |
| `LOCAL_RPC` | `http://127.0.0.1:8545` | `local-chain.ts` only: anvil's address. |
| `RPC_URL` | the testnet RPC | `check-a-yield-source.ts` only. |
