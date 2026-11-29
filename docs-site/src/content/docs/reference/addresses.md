---
title: Network and addresses
description: The QoreChain testnet, the deployed vaults and their sources, and the asset.
---

## Network

| | |
|---|---|
| Chain | QoreChain testnet, `qorechain-diana` |
| EVM chain id | 9800 |
| EVM RPC | `https://evm-testnet.qore.host` |
| Native REST | `https://api-testnet.qore.host` |
| Native RPC | `https://rpc-testnet.qore.host` |
| Faucet | [dashboard.qorechain.io/faucet](https://dashboard.qorechain.io/faucet) |
| Explorer | The QoreChain explorer does not look up EVM transaction hashes yet. Use `cast receipt <hash> --rpc-url https://evm-testnet.qore.host`. |

The same values are exported by `@pq-apps/perennial` as `testnet` and `QORECHAIN_TESTNET_CHAIN_ID`.

## Contracts

Deployed 16 November 2026 by `0x825c2e0282c4681fad2f99F514d3D3003cd27432`. Every rate is simulated.

| Contract | Address | Deployed in block | `testnet.` |
|---|---|---|---|
| PerennialVault, no yield | `0x76DAC5461fF361f911e5F39810c9455a6180C180` | 10,202,926 | `vaults.noYield` |
| its source, pays nothing | `0xcF067585a36b91EaA2F4F943De503357536F5135` | 10,202,924 | |
| PerennialVault, simulated 4.29% | `0x78075C631D41AF72c69e34120d5C33cDC7A66A71` | 10,203,526 | `vaults.simulated` |
| its source, 4.29% a year | `0x9f9271A64A1e3B28Ca5b9461C7E38e711D3F7BCB` | 10,203,519 | |
| PerennialVault, accelerated demo | `0x496AAa4D585B97c8a26095D97Af4bBfAd473798c` | 10,203,015 | `vaults.demo` |
| its source, 15,768% a year | `0x391E1a4E6dA05E59D85A13cd7cd46eA7D292675f` | 10,202,951 | |
| fUSD, the asset (6 decimals) | `0x97143B771D34ddb9130b807b135Ae675A5a963CA` | | `asset` |
| ML-DSA-87 verify (precompile) | `0x0000000000000000000000000000000000000a01` | | `precompiles.pqcVerify` |
| Key status (precompile) | `0x0000000000000000000000000000000000000a02` | | `precompiles.pqcKeyStatus` |

The deployment transactions, the reserves and how to check the bytecode against the source are in [`docs/deployments.md`](https://github.com/raldblox/perennial/blob/main/docs/deployments.md). Compiled with solc 0.8.28, optimizer on at 200 runs, EVM version prague.

## Demo position

Position 1 of the accelerated vault: 20 fUSD, budget mode, 1 fUSD per week, left open so you can read a real budget. Read it with [`examples/quickstart-testnet.ts`](/getting-started/quickstart-testnet/).
