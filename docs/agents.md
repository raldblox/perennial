# Set up an agent, end to end

This guide now lives on the developer docs site, one task per page, each
ending in code that CI type-checks and runs:

| Step | Page |
|---|---|
| Accounts, faucet, keys, EVM window | [Prerequisites](https://perennial-docs.vercel.app/getting-started/prerequisites/) |
| The whole loop locally, no funds | [Quickstart, local](https://perennial-docs.vercel.app/getting-started/quickstart-local/) |
| The same on the testnet | [Quickstart, testnet](https://perennial-docs.vercel.app/getting-started/quickstart-testnet/) |
| Open a budget-mode position for the agent | [Open a budget](https://perennial-docs.vercel.app/guides/open-a-budget/) |
| The agent signs, a relayer submits | [Sign and relay a spend](https://perennial-docs.vercel.app/guides/sign-and-relay-a-spend/) |
| Read what is left and every event | [Read the budget and the ledger](https://perennial-docs.vercel.app/guides/read-budget-and-ledger/) |
| Pay income in, so spends come from the buffer | [Fund a position](https://perennial-docs.vercel.app/guides/fund-a-position/) |
| Add principal; stop the agent | [Top up and close](https://perennial-docs.vercel.app/guides/top-up-and-close/) |
| A second, chain-enforced limit | [Link an agent key](https://perennial-docs.vercel.app/guides/link-an-agent-key/) |
| Paying for inference over HTTP 402 | [Works with](https://perennial-docs.vercel.app/project/works-with/) |
| The run of 22–23 November 2026, every transaction | [A recorded testnet run](https://perennial-docs.vercel.app/proof/testnet-run/) |

The same pages are in this repository under
[`docs-site/src/content/docs/`](../docs-site/src/content/docs/).

## All of it in one script

`contracts/scripts/agent-lifecycle.ts` runs every step on the testnet, from
the agent's keys to succession:

```bash
cd contracts
pnpm agent-lifecycle agent-new     # writes a fresh agent phrase to .env.agent; prints nothing secret
pnpm agent-lifecycle status
OVERWINTER_URL=http://127.0.0.1:4020 pnpm agent-lifecycle all
```

Steps one by one: `fund-agent`, `agent-register`, `window-open`, `open`,
`fund`, `pay`, `ledger`, `close`, `succession`, `window-close`. It stops
before any transaction that could leave the owner below 3 QOR (`MIN_QOR`).
