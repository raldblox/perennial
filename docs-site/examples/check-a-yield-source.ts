// Check what a vault earns from: its yield source, the asset, and the rate a simulated source pays.
// Usage: tsx check-a-yield-source.ts [vault]
import { testnet, vaultAbi, yieldSourceAbi } from "@pq-apps/perennial";
import { createPublicClient, http, parseAbi, type Address } from "viem";

const client = createPublicClient({ transport: http(process.env.RPC_URL ?? "https://evm-testnet.qore.host") });
const vault = (process.argv[2] ?? testnet.vaults.simulated) as Address;

const [asset, source] = await Promise.all([
  client.readContract({ address: vault, abi: vaultAbi, functionName: "ASSET" }),
  client.readContract({ address: vault, abi: vaultAbi, functionName: "SOURCE" }),
]);
// A source must hold the vault's asset; the vault's constructor refuses one that does not.
const sourceAsset = await client.readContract({ address: source, abi: parseAbi(["function asset() view returns (address)"]), functionName: "asset" });
// Simulated sources state their rate; real ones (ERC-4626, Aave v3 adapters) earn what the market pays.
const rate = await client.readContract({ address: source, abi: yieldSourceAbi, functionName: "RATE_PER_YEAR" }).catch(() => undefined);

console.log(`vault ${vault}: asset ${asset}, source ${source}`);
console.log(`source holds the same asset: ${sourceAsset.toLowerCase() === asset.toLowerCase()}`);
console.log(rate === undefined ? "rate: set by the market" : `simulated rate: ${(Number(rate) / 1e16).toFixed(2)}% a year`);
