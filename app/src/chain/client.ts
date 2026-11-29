import { createPublicClient, defineChain, http, type Chain, type PublicClient } from "viem";
import { config } from "../config";

/** The EVM chain the vault lives on, built from the app's configuration. */
export const chain: Chain = defineChain({
  id: config.chainId,
  name: config.networkName,
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [config.evmRpcUrl] } },
  blockExplorers: { default: { name: "QoreChain Explorer", url: config.explorerUrl } },
  testnet: true,
});

/** Reads batch into one HTTP request per tick, since the chain has no Multicall3. */
export const publicClient: PublicClient = createPublicClient({
  chain,
  transport: http(config.evmRpcUrl, { batch: { batchSize: 40, wait: 16 } }),
});

/**
 * Log reads go unbatched and without the transport's own retries: one slow
 * `eth_getLogs` must not hold up the others in its batch, and the log scanner
 * retries and splits ranges itself (logScan.ts). The timeout aborts the
 * request, which frees the browser's connection for the next one; it matches
 * the scanner's deadline per attempt.
 */
export const logsClient: PublicClient = createPublicClient({
  chain,
  transport: http(config.evmRpcUrl, { retryCount: 0, timeout: 6_000 }),
});
