// Read a position's budget and its ledger. Needs no account.
// Usage: tsx read-budget-and-ledger.ts [position]
import { readPosition, spendableNow, vaultAbi } from "@pq-apps/perennial";
import { client, positionArg, usd, vault } from "./lib/network.js";

const id = await positionArg();
const p = await readPosition(client, vault, id);

console.log(`position ${id}: owner ${p.owner}, agent ${p.beneficiary}`);
console.log(`  principal ${usd(p.principal)}, buffer ${usd(p.buffer)}, pending yield ${usd(p.pendingYield)}`);
console.log(`  budget ${usd(p.payoutAmount)} per ${p.payoutInterval} s; spendable now ${usd(spendableNow(p))}`);
console.log(`  nonce ${p.nonce}, closed ${p.closed}, succeeded ${p.succeeded}`);

// The ledger is the vault's events for this position. Public RPCs cap a query's range, so read in steps.
const latest = await client.getBlockNumber();
const STEP = 10_000n;
const start = latest > 40_000n ? latest - 40_000n : 0n;
for (let from = start; from <= latest; from += STEP) {
  const to = from + STEP - 1n < latest ? from + STEP - 1n : latest;
  const events = await client.getContractEvents({ address: vault, abi: vaultAbi, fromBlock: from, toBlock: to });
  for (const e of events) {
    const args = e.args as { positionId?: bigint; amount?: bigint; to?: string };
    if (args.positionId !== id) continue;
    const amount = args.amount === undefined ? "" : ` ${usd(args.amount)}`;
    console.log(`  block ${e.blockNumber} ${e.eventName}${amount}${args.to ? ` to ${args.to}` : ""} ${e.transactionHash}`);
  }
}
