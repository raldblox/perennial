// Link an agent key to the agent's account with a spending rule the chain enforces.
// A dry run: builds and checks the messages, sends nothing, needs no secret.
// Usage: tsx link-an-agent-key.ts qor1... [per call] [per day]
import { testnet } from "@pq-apps/perennial";
import { getNetwork, linkAuthenticatorMsgs, ruleBoundsEveryDenom, signAuthenticatorLinkEd25519, type SpendingRuleInput } from "@qorechain/sdk";
import { ed25519 } from "@noble/curves/ed25519.js";
import { getAddress, parseUnits } from "viem";

const account = process.argv[2];
if (!account?.startsWith("qor1")) throw new Error("give the account to link to, as qor1...");
const perCall = parseUnits(process.argv[3] ?? "0.01", 6);
const perDay = parseUnits(process.argv[4] ?? "1", 6);
const net = getNetwork("testnet");

// The rule: fUSD only, only ERC-20 transfer, at most perCall each and perDay per UTC day.
const denom = `erc20/${getAddress(testnet.asset)}`;
const rule = {
  id: "perennial-agent",
  enabled: true,
  allowedDenoms: [denom],
  denomLimits: [{ denom, perTxLimit: perCall.toString(), dailyLimit: perDay.toString() }],
  allowedEvmCalls: [`${getAddress(testnet.asset)}/0xa9059cbb`],
} as SpendingRuleInput;
if (!ruleBoundsEveryDenom(rule as never)) throw new Error("the rule must bound every denom it allows");

// The agent proves it holds the key it links. Here an ephemeral key; keep a real one in your secret store.
const proof = signAuthenticatorLinkEd25519({ chainId: net.chainId, account, privateKey: ed25519.utils.randomSecretKey() });
const messages = linkAuthenticatorMsgs({
  owner: account,
  chainId: net.chainId,
  scheme: "ed25519",
  pubkey: proof.pubkey,
  permissions: ["evm"],
  expiryUnix: Math.floor(Date.now() / 1000) + 30 * 86_400,
  label: "perennial agent",
  possessionProof: proof.possessionProof,
  spendingRule: rule,
});
console.log(`chain ${net.chainId}; ${messages.map((m) => m.typeUrl).join(", ")}`);
console.log("dry run: proof and rule checked, nothing sent");
