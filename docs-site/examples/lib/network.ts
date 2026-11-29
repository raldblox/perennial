/**
 * The one piece of setup every example shares: the chain, the vault and the
 * three parties.
 *
 *   PERENNIAL_NETWORK=local    (default) the local chain from `pnpm local-chain`
 *   PERENNIAL_NETWORK=testnet  the QoreChain testnet, with your own phrases in
 *                              OWNER_MNEMONIC and AGENT_MNEMONIC
 *
 * The owner opens and funds positions. The agent is the beneficiary: it signs
 * spends with its ML-DSA-87 key and holds no funds. The relayer submits what
 * the agent signed; locally it is a third account, on the testnet the owner,
 * whose EVM window covers the vault.
 */
import { readFileSync } from "node:fs";
import { testnet, vaultAbi } from "@pq-apps/perennial";
import { deriveUnifiedAccount, pqcSign } from "@qorechain/sdk";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeAbiParameters,
  hexToBytes,
  http,
  keccak256,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { foundry } from "viem/chains";

export const network = process.env.PERENNIAL_NETWORK === "testnet" ? "testnet" : "local";

const qorechainTestnet = defineChain({
  id: testnet.chainId,
  name: "QoreChain testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: ["https://evm-testnet.qore.host"] } },
});

interface LocalDeployment {
  rpc: string;
  vault: Address;
  asset: Address;
  secrets: { owner: Hex; agent: Hex };
}

function localDeployment(): LocalDeployment {
  const file = new URL("../../.local/deployment.json", import.meta.url);
  try {
    return JSON.parse(readFileSync(file, "utf8")) as LocalDeployment;
  } catch {
    throw new Error("no local deployment: start `anvil`, then run `pnpm local-chain`");
  }
}

function phrase(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set (load it with --env-file; never paste it into code)`);
  return value;
}

/** The local stand-in for ML-DSA-87: a hash of the key's secret and the message. */
function mockSign(secret: Hex) {
  return (message: Hex): Hex => keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "bytes" }], [secret, message]));
}

/** Real ML-DSA-87, with the key the chain holds for the account. */
function mldsaSign(secretKey: Uint8Array) {
  return (message: Hex): Hex => toHex(pqcSign(secretKey, hexToBytes(message)));
}

const local = network === "local" ? localDeployment() : undefined;
const chain = local ? { ...foundry, rpcUrls: { default: { http: [local.rpc] } } } : qorechainTestnet;
const transport = http();

/** Reads the chain. Needs no account. */
export const client = createPublicClient({ chain, transport });

/** The vault: the local one, or the testnet's no-yield vault (PERENNIAL_VAULT overrides). */
export const vault: Address = local?.vault ?? ((process.env.PERENNIAL_VAULT as Address | undefined) ?? testnet.vaults.noYield);
/** The asset the vault holds: test dollars locally, fUSD on the testnet. Six decimals. */
export const asset: Address = local?.asset ?? testnet.asset;

/** Fee caps. Locally anvil's defaults; on the testnet a fixed cap, so a window's cost is known. */
export const fees = local ? {} : { maxFeePerGas: 150_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n };

const LOCAL_MNEMONIC = "test test test test test test test test test test test junk";

async function party(role: "owner" | "agent") {
  if (local) {
    const account = mnemonicToAccount(LOCAL_MNEMONIC, { addressIndex: role === "owner" ? 0 : 1 });
    return { address: account.address, wallet: createWalletClient({ account, chain, transport }), sign: mockSign(local.secrets[role]) };
  }
  const mnemonic = phrase(role === "owner" ? "OWNER_MNEMONIC" : "AGENT_MNEMONIC");
  const unified = await deriveUnifiedAccount(mnemonic, 0);
  const account = mnemonicToAccount(mnemonic);
  return { address: account.address, wallet: createWalletClient({ account, chain, transport }), sign: mldsaSign(unified.pqc.secretKey) };
}

export const owner = await party("owner");
export const agent = await party("agent");
export const relayer = local
  ? { wallet: createWalletClient({ account: mnemonicToAccount(LOCAL_MNEMONIC, { addressIndex: 2 }), chain, transport }) }
  : { wallet: owner.wallet };
/** Who the agent pays in the examples: a service it buys inference from. */
export const merchant: Address = local
  ? mnemonicToAccount(LOCAL_MNEMONIC, { addressIndex: 3 }).address
  : ((process.env.MERCHANT as Address | undefined) ?? owner.address);

/** Waits for a transaction and stops the example if it reverted. */
export async function confirm(label: string, hash: Hex) {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${label} reverted: ${hash}`);
  console.log(`${label}: ${hash}`);
  return receipt;
}

/** A position id from the command line, or the last one the vault opened. */
export async function positionArg(index = 2): Promise<bigint> {
  const given = process.argv[index];
  if (given) return BigInt(given);
  return client.readContract({ address: vault, abi: vaultAbi, functionName: "positionCount" });
}

/** A six-decimal amount, printed. */
export const usd = (amount: bigint) => (Number(amount) / 1e6).toFixed(6);
