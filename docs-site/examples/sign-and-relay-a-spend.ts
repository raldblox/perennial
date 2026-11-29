// The agent pays 0.01 from its budget, signed with its own ML-DSA-87 key.
// Usage: tsx sign-and-relay-a-spend.ts [position]
import { prepareAction, spendArgs, vaultAbi } from "@pq-apps/perennial";
import { keccak256, toHex } from "viem";
import { agent, client, confirm, fees, merchant, positionArg, relayer, vault } from "./lib/network.js";

const id = await positionArg();
const spend = { to: merchant, amount: 10_000n, ref: keccak256(toHex("POST /v1/chat/completions req_0001")) };

// 1. The agent signs exactly this payment: recipient, amount, ref, nonce and a deadline.
const prepared = await prepareAction(client, vault, { id, action: "Spend", signer: agent.address, spend });
const signature = agent.sign(prepared.message);

// 2. Anyone may submit it. The vault checks the key, the signature and the budget.
const hash = await relayer.wallet.writeContract({ address: vault, abi: vaultAbi, functionName: "spend", args: spendArgs(prepared, signature), gas: 450_000n, ...fees });
await confirm(`position ${id} paid 0.010000 to ${merchant}`, hash);
