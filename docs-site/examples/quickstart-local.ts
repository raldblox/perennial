// The whole loop on a local chain, in one file: open a budget for an agent, let it spend, read it back.
// Run `anvil` and `pnpm local-chain` first.
import { erc20Abi, prepareAction, readPosition, spendableNow, spendArgs, vaultAbi } from "@pq-apps/perennial";
import { keccak256, maxUint256, toHex } from "viem";
import { agent, client, confirm, merchant, owner, relayer, usd, vault, asset } from "./lib/network.js";

const DAY = 86_400n;
const principal = 100_000_000n; // 100 test dollars
const budget = 5_000_000n; // the agent may spend 5 per day

// 1. You, the owner, open a position whose beneficiary is the agent, in budget mode.
await confirm("approve", await owner.wallet.writeContract({ address: asset, abi: erc20Abi, functionName: "approve", args: [vault, principal] }));
const params = {
  amount: principal, beneficiary: agent.address, payoutAmount: budget, payoutInterval: DAY,
  checkInPeriod: 30n * DAY, gracePeriod: 7n * DAY, ownerCanClose: true,
  heirs: [{ account: owner.address, bps: 10_000 }], bufferCap: maxUint256, budgetMode: true,
} as const;
const { result: id } = await client.simulateContract({ account: owner.address, address: vault, abi: vaultAbi, functionName: "open", args: [params] });
await confirm(`open position ${id}`, await owner.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "open", args: [params] }));

// 2. The agent signs a payment of 2 to a service. A relayer submits it.
const spend = { to: merchant, amount: 2_000_000n, ref: keccak256(toHex("POST /v1/chat/completions req_0001")) };
const prepared = await prepareAction(client, vault, { id, action: "Spend", signer: agent.address, spend });
await confirm("spend 2.000000", await relayer.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "spend", args: spendArgs(prepared, agent.sign(prepared.message)) }));

// 3. A payment above what is left fails: the budget is enforced by the contract, not by the agent.
const tooMuch = await prepareAction(client, vault, { id, action: "Spend", signer: agent.address, spend: { ...spend, amount: 4_000_000n } });
const refused = await client
  .simulateContract({ account: relayer.wallet.account, address: vault, abi: vaultAbi, functionName: "spend", args: spendArgs(tooMuch, agent.sign(tooMuch.message)) })
  .then(() => false, () => true);
console.log(`spend 4.000000 refused: ${refused}`);

// 4. Read the position back. Anyone can.
const p = await readPosition(client, vault, id);
const paid = await client.readContract({ address: asset, abi: erc20Abi, functionName: "balanceOf", args: [merchant] });
console.log(`principal ${usd(p.principal)}, spent this window ${usd(p.windowSpent)}, spendable now ${usd(spendableNow(p))}, service received ${usd(paid)}`);
