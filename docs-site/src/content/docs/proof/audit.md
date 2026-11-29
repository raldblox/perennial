---
title: Contract reviews
description: Two AI reviews of the vault contract, each finding with its verdict and the test that covers it.
---

The vault has had two automated AI contract reviews, from QoreChain's contract auditor. It has **not** had an external, human audit. Neither review required a change to the contract.

| Stage | Date | What was reviewed | Result | Report |
|---|---|---|---|---|
| 1 | 16 November 2026 | `PerennialVault.sol` before budget mode and `fund` | 82/100, risk medium, 5 findings | [PDF](https://github.com/raldblox/perennial/blob/main/docs/audits/ai-review-2026-11-16-stage1.pdf) |
| 2 | 23 November 2026 | The deployed source, flattened with its libraries ([`PerennialVault.flattened.sol`](https://github.com/raldblox/perennial/blob/main/docs/audits/PerennialVault.flattened.sol)) | 72/100, risk medium, 5 findings | [PDF](https://github.com/raldblox/perennial/blob/main/docs/audits/ai-review-2026-11-23-stage2.pdf) |

Stage 2 reviewed more code: budget mode, `spend` and `fund`, plus about 850 lines of library code from flattening. Hence the lower score.

## Stage 2 findings

| # | Finding | Severity | Verdict | Evidence |
|---|---|---|---|---|
| 1 | Missing access control on `closeByOwner` | High | Not a defect | Access is the owner's ML-DSA-87 signature, not `msg.sender`, so a relayer can submit it and the principal still goes to the owner. `test_stage2_finding1_closeNeedsTheOwnersSignatureInBudgetMode`. |
| 2 | Potential overflow in the budget calculation | Medium | Not a defect | `windowSpent` never exceeds `payoutAmount`, so `payoutAmount - windowSpent` cannot underflow. Fuzzed over six spends across six windows: `testFuzz_stage2_finding2_windowSpentNeverExceedsTheBudget`, and the rate-limit invariant. |
| 3 | Front-running in budget mode | Medium | Not a defect | The signature binds recipient, amount and `ref`; a front-runner can only submit the agent's own spend, which pays once. `test_stage2_finding3_aFrontRunSpendPaysOnlyWhatWasSignedOnce`. |
| 4 | Unbounded loop in heir storage | Low | Not a defect | At most 16 heirs, checked before the loop. `test_stage2_finding4_seventeenHeirsRevertInBudgetMode`. |
| 5 | ERC-1363 compliance | Info | Not applicable | An OpenZeppelin interface pulled in by flattening `SafeERC20`; the vault does not use it. |

## Stage 1 findings

Stage 1 raised the same kinds of finding for the earlier contract: access control on close, the heir loop bound, and that a position is not a token, by design. Each verdict, with its tests, is in [`docs/AUDIT.md`](https://github.com/raldblox/perennial/blob/main/docs/AUDIT.md).

## Tests

187 Foundry tests: unit, fuzz and invariant, in [`contracts/test/`](https://github.com/raldblox/perennial/tree/main/contracts/test). CI runs them on every push.

```sh
cd contracts && forge test
```

## Run a review yourself

Flatten the source with `forge flatten src/PerennialVault.sol` in `contracts/`, and paste it into [dashboard.qorechain.io/audit](https://dashboard.qorechain.io/audit) with "Ethereum (EVM/Solidity)".
