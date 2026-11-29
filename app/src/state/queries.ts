/**
 * Chain reads as cached queries, per vault. The public client comes from
 * context so tests can replace the chain.
 */
import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { type Address, type PublicClient } from "viem";
import { config, type VaultConfig } from "../config";
import { erc20Abi } from "../chain/abi";
import { logsClient, publicClient } from "../chain/client";
import { DEFAULT_SCAN, focusScan, scanProgressively, scanSnapshot, subscribeScan, type ScanOptions } from "../chain/logScan";
import { chainNow, readBalances, readKeyStatus, readPosition, readVaultInfo } from "../chain/vault";
import { useSession } from "./session";

export const ChainContext = createContext<PublicClient | null>(null);

export function useClient(): PublicClient {
  const client = useContext(ChainContext);
  if (!client) throw new Error("useClient outside ChainContext");
  return client;
}

export function useVaultInfo(vault: VaultConfig) {
  const client = useClient();
  return useQuery({ queryKey: ["vault-info", vault.id], queryFn: () => readVaultInfo(client, vault), staleTime: 30_000 });
}

export function useChainId() {
  const client = useClient();
  return useQuery({ queryKey: ["chain-id"], queryFn: () => client.getChainId(), staleTime: Infinity });
}

/** The chain's clock, refreshed every 15 seconds. */
export function useChainNow() {
  const client = useClient();
  return useQuery({ queryKey: ["chain-now"], queryFn: () => chainNow(client), refetchInterval: 15_000 });
}

/**
 * Seconds per block, measured over the last 1,000 blocks, to turn a log's
 * block number into an approximate time.
 */
export function useBlockClock() {
  const client = useClient();
  return useQuery({
    queryKey: ["block-clock"],
    queryFn: async () => {
      const latest = await client.getBlock({ blockTag: "latest" });
      const earlier = await client.getBlock({ blockNumber: latest.number - 1_000n });
      return { number: latest.number, timestamp: latest.timestamp, secondsPer1000Blocks: latest.timestamp - earlier.timestamp };
    },
    staleTime: 60_000,
  });
}

/**
 * A vault's history, read progressively: rows appear as ranges arrive, newest
 * first, or around `focusBlock` first when a page knows where its rows are,
 * and stay cached for the session. `data` is undefined until the first range
 * is in; `loadingOlder` says more ranges are still being read;
 * `incomplete` that a range failed every retry and will be read again on the
 * next refresh.
 */
export function useVaultEvents(vault: VaultConfig, focusBlock?: bigint) {
  const client = useClient();
  // The real chain's log reads use their own unbatched client and a session cache.
  const real = client === publicClient;
  const logs = real ? logsClient : client;
  const options = useMemo<ScanOptions>(() => (real ? { ...DEFAULT_SCAN, storageKey: `perennial:events:${vault.address}` } : DEFAULT_SCAN), [real, vault.address]);
  const subscribe = useCallback((listener: () => void) => subscribeScan(logs, vault, options, listener), [logs, vault, options]);
  const snapshot = useSyncExternalStore(subscribe, () => scanSnapshot(logs, vault, options));
  useEffect(() => {
    focusScan(logs, vault, options, focusBlock);
    return () => focusScan(logs, vault, options, undefined);
  }, [logs, vault, options, focusBlock]);
  const query = useQuery({ queryKey: ["vault-events", vault.id], queryFn: () => scanProgressively(logs, vault, options), staleTime: 15_000, refetchInterval: 30_000 });
  return {
    data: snapshot.loaded ? snapshot.events : undefined,
    isPending: !snapshot.loaded && !query.isError,
    isError: !snapshot.loaded && query.isError,
    loadingOlder: snapshot.loadingOlder,
    incomplete: snapshot.incomplete && !snapshot.loadingOlder,
    refetch: query.refetch,
  };
}

export function usePosition(vault: VaultConfig, id: bigint) {
  const client = useClient();
  return useQuery({
    queryKey: ["position", vault.id, id.toString()],
    queryFn: () => readPosition(client, vault, id),
    refetchInterval: 15_000,
    retry: (count, error) => count < 2 && !/UnknownPosition/.test(String(error)),
  });
}

/** Principal held across the open positions of a vault, read from each position. */
export function usePrincipalHeld(vault: VaultConfig, count: bigint | undefined) {
  const client = useClient();
  return useQuery({
    queryKey: ["principal-held", vault.id, count?.toString()],
    enabled: count !== undefined,
    queryFn: async () => {
      const ids = Array.from({ length: Number(count ?? 0n) }, (_, i) => BigInt(i + 1));
      const positions = await Promise.all(ids.map((id) => readPosition(client, vault, id)));
      return positions.reduce((sum, p) => (p.state.closed ? sum : sum + p.state.principal), 0n);
    },
    staleTime: 30_000,
  });
}

/** A mock source's free reserve: its asset balance minus the principal it holds for the vault. */
export function useSourceReserve(vault: VaultConfig, source: Address | undefined, asset: Address | undefined, principalHeld: bigint | undefined) {
  const client = useClient();
  return useQuery({
    queryKey: ["source-reserve", vault.id, principalHeld?.toString()],
    enabled: source !== undefined && asset !== undefined && principalHeld !== undefined,
    queryFn: async () => {
      if (!source || !asset || principalHeld === undefined) return 0n;
      const balance = await client.readContract({ address: asset, abi: erc20Abi, functionName: "balanceOf", args: [source] });
      return balance > principalHeld ? balance - principalHeld : 0n;
    },
    staleTime: 30_000,
  });
}

export function useKeyStatus(account: Address | undefined) {
  const client = useClient();
  return useQuery({
    queryKey: ["key-status", account],
    enabled: account !== undefined,
    queryFn: () => readKeyStatus(client, account ?? "0x0000000000000000000000000000000000000000"),
    staleTime: 60_000,
  });
}

/** Fee balance, fUSD balance and the allowance granted to `vault`. */
export function useBalances(account: Address | undefined, vault: VaultConfig) {
  const client = useClient();
  return useQuery({
    queryKey: ["balances", account, vault.id],
    enabled: account !== undefined,
    queryFn: () => readBalances(client, account ?? vault.address, config.asset, vault.address),
    refetchInterval: 20_000,
  });
}

/** The sending account's EVM window, when this site can reach the native REST API. */
export function useWindow() {
  const { account, signer } = useSession();
  return useQuery({
    queryKey: ["evm-window", account?.evm],
    enabled: account !== null && signer !== null,
    queryFn: async () => {
      if (!account || !signer) throw new Error("locked");
      return signer.readWindow(account.evm);
    },
    refetchInterval: 15_000,
  });
}
