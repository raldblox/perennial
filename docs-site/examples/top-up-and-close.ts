// Add principal to a position, then close it: the principal returns to the owner.
// Usage: tsx top-up-and-close.ts [position] [top-up amount]
import { erc20Abi, prepareAction, readPosition, vaultAbi } from "@pq-apps/perennial";
import { parseUnits } from "viem";
import { asset, client, confirm, fees, owner, positionArg, relayer, usd, vault } from "./lib/network.js";

const id = await positionArg();
const amount = parseUnits(process.argv[3] ?? "0.5", 6);

// Top up: anyone may add principal. No signature needed; it only adds.
await confirm(
  `approved ${usd(amount)}`,
  await owner.wallet.writeContract({ address: asset, abi: erc20Abi, functionName: "approve", args: [vault, amount], gas: 80_000n, ...fees }),
);
await confirm(
  `topped up position ${id} by ${usd(amount)}`,
  await owner.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "topUp", args: [id, amount], gas: 250_000n, ...fees }),
);

// Close: only with the owner's ML-DSA-87 signature, and only if the owner kept the right at opening.
const prepared = await prepareAction(client, vault, { id, action: "Close", signer: owner.address });
const signature = owner.sign(prepared.message);
await confirm(
  `closed position ${id}`,
  await relayer.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "closeByOwner", args: [id, prepared.deadline, signature], gas: 450_000n, ...fees }),
);
const p = await readPosition(client, vault, id);
console.log(`closed ${p.closed}; principal left ${usd(p.principal)}`);
