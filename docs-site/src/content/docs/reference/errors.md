---
title: Errors
description: Every error the vault can revert with, what it means, and how to fix it.
---

viem decodes these when you pass `vaultAbi`: the error's name is in `error.cause.data.errorName`. Arguments are listed in the [contract reference](/reference/contract/#errors).

## Signatures and keys

| Error | Meaning | Fix |
|---|---|---|
| `PQCSignatureInvalid(account)` | The signature does not verify against `account`'s registered ML-DSA-87 key for this exact action, position, nonce, deadline and parameters. | Prepare again with `prepareAction` and sign the returned `message`. If another signed action used the nonce first, the old signature is spent. Check the signer is the role holder: the beneficiary for spends, the owner for a close. |
| `SignatureExpired(deadline)` | The deadline has passed. | Prepare and sign again, and submit sooner. The default lifetime is 600 seconds of chain time. |
| `PQCKeyNotRegistered(account)` | The account has no ML-DSA-87 key on chain. | Register one ([prerequisites](/getting-started/prerequisites/#for-the-testnet)). |
| `PQCKeyNotProven(account)` | The key was registered without a proof of possession. | Register it again with `signProofOfPossession`. |
| `PQCKeyUnsupported(account)` | The registered key is not ML-DSA-87 (algorithm id 1). | Register an ML-DSA-87 key. |
| `PQCUnavailable(precompile)` | At deployment: the chain has no PQC precompile at that address. | Deploy on a chain with QoreChain's precompiles, or install the stand-ins locally (`pnpm local-chain`). |

## Budget and money

| Error | Meaning | Fix |
|---|---|---|
| `BudgetExceeded(positionId, remaining)` | The spend is larger than what the current window has left. | Spend at most `remaining`, or wait for the next window (`budgetRemaining` returns the full budget once it starts). |
| `InsufficientBuffer(positionId, available)` | Without budget mode: the buffer holds less than the amount. In budget mode: buffer and principal together cannot cover it, or the source returned less than needed. | `fund` the position, harvest, or spend less. |
| `PayoutNotDue(positionId, dueAt)` | A claim or distribution before the next payout, or in budget mode with nothing left in the window. | Wait until `dueAt`. |
| `BudgetNeedsPayoutAmount()` | `open` with `budgetMode` and a `payoutAmount` of zero. | Set the budget per window. |
| `ZeroAmount()` | An amount of zero. | Send a positive amount. |
| `UnsupportedToken()` | The vault received less than the amount sent: a fee-on-transfer token. | Use a plain ERC-20. |
| `SafeERC20FailedOperation(token)` | A token transfer failed, usually a missing approval or balance. | Approve the vault for the exact amount and check the balance. |
| `ERC20InsufficientAllowance`, `ERC20InsufficientBalance` | From the asset: not approved, or not enough. | Approve exactly the amount; get fUSD as the ERC-20. |
| `ReserveExhausted(needed, available)` | From a testnet yield source: its simulated reserve is short, so a withdrawal cannot be paid. | Wait for a refill, or use the no-yield vault. |

## Positions

| Error | Meaning | Fix |
|---|---|---|
| `UnknownPosition(positionId)` | No position has this id. | Ids start at 1; `positionCount()` is the latest. |
| `PositionClosed(positionId)` | The position is closed. | Nothing more can happen to it; open a new one. |
| `CloseNotAllowed(positionId)` | It was opened with `ownerCanClose: false`. | It cannot be closed, ever. |
| `PositionSucceeded(positionId)` | After succession, the beneficiary can no longer act. | Heirs are paid with `distribute`. |
| `PositionNotSucceeded(positionId)` | `distribute` before succession. | Trigger succession first, once due. |
| `SuccessionNotDue(positionId, notBefore)` | The check-in period and grace have not passed. | Wait until `notBefore`. |
| `NoHeirs(positionId)` | Succession on a position without heirs. | It cannot succeed; set heirs while the beneficiary can still sign. |
| `ZeroPeriod()` | `payoutInterval` or `checkInPeriod` of zero. | Set both. |
| `ZeroAddress()` | A zero beneficiary or recipient. | Pass a real address. |

## Heirs

| Error | Meaning | Fix |
|---|---|---|
| `TooManyHeirs()` | More than 16. | Use 16 or fewer. |
| `HeirWeightsMustTotalBps()` | Weights do not add up to 10,000 basis points. | Make them add up to 10,000. |
| `DuplicateHeir(account)` | The same address twice. | List each heir once. |
| `InvalidHeir()` | A heir is the zero address or has a weight of zero. | Remove it or give it a weight. |

## Deployment

| Error | Meaning | Fix |
|---|---|---|
| `AssetMismatch()` | The source's `asset()` is not the vault's asset. | Deploy the vault with the source's asset. |
| `ReentrancyGuardReentrantCall()` | A token or source called back into the vault. | Use a plain ERC-20 and a source that does not call back. |
