// Pay income into a position's buffer. Anyone may: you, a customer of the agent, a grant.
// Usage: tsx fund-a-position.ts [position] [amount]
import { erc20Abi, vaultAbi } from "@pq-apps/perennial";
import { parseUnits } from "viem";
import { asset, confirm, fees, owner, positionArg, usd, vault } from "./lib/network.js";

const id = await positionArg();
const amount = parseUnits(process.argv[3] ?? "0.05", 6);

await confirm(
  `approved ${usd(amount)}`,
  await owner.wallet.writeContract({ address: asset, abi: erc20Abi, functionName: "approve", args: [vault, amount], gas: 80_000n, ...fees }),
);
// Spends use the buffer before principal, so a funded position pays without redeeming from the source.
await confirm(
  `funded position ${id} with ${usd(amount)}`,
  await owner.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "fund", args: [id, amount], gas: 250_000n, ...fees }),
);
