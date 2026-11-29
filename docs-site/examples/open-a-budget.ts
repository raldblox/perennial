// Open a budget-mode position for an agent.
// Usage: tsx open-a-budget.ts [principal] [budget per day]
import { erc20Abi, vaultAbi } from "@pq-apps/perennial";
import { maxUint256, parseUnits } from "viem";
import { agent, asset, client, confirm, fees, owner, usd, vault } from "./lib/network.js";

const principal = parseUnits(process.argv[2] ?? "1", 6); // what the position holds
const budget = parseUnits(process.argv[3] ?? "0.10", 6); // what the agent may spend per window
const DAY = 86_400n;

const params = {
  amount: principal,
  beneficiary: agent.address, // the agent's account, with its ML-DSA-87 key registered
  payoutAmount: budget,
  payoutInterval: DAY, // the budget window
  checkInPeriod: 30n * DAY, // silent this long, and succession can start
  gracePeriod: 7n * DAY,
  ownerCanClose: true, // you keep the right to stop it and take the principal back
  heirs: [{ account: owner.address, bps: 10_000 }], // who inherits if the agent goes silent
  bufferCap: maxUint256,
  budgetMode: true, // spends draw on income first, then principal, within the budget
} as const;

// Approve exactly the principal, then open. The vault deposits it into its yield source.
await confirm(
  `approved ${usd(principal)}`,
  await owner.wallet.writeContract({ address: asset, abi: erc20Abi, functionName: "approve", args: [vault, principal], gas: 80_000n, ...fees }),
);
const { result: id } = await client.simulateContract({ account: owner.address, address: vault, abi: vaultAbi, functionName: "open", args: [params] });
await confirm(
  `opened position ${id}: ${usd(principal)} held, at most ${usd(budget)} per day for ${agent.address}`,
  await owner.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "open", args: [params], gas: 600_000n, ...fees }),
);
