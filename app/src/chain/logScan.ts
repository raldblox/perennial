/**
 * Reading a vault's history over a slow public RPC.
 *
 * The testnet RPC answers `eth_getLogs` for at most 10,000 blocks, and at
 * busy times a good share of requests time out. So the scan:
 *
 * - reads the newest blocks first, so the latest rows show at once, or,
 *   when a page asks, the blocks around one point first (a position's last
 *   activity), then the rest;
 * - sends a request again if it has not answered after a short wait, and
 *   takes whichever copy answers first;
 * - gives each attempt a deadline, retries it with backoff, and splits a
 *   range that keeps failing into halves, down to a small floor;
 * - publishes rows as each range arrives, with whether older ranges are
 *   still loading;
 * - remembers what it has read, in memory and in sessionStorage for the
 *   real chain, so a later scan reads only new blocks and whatever failed.
 *
 * A range that still fails after every retry is left out and read again by
 * the next scan; the snapshot says the history is incomplete meanwhile.
 */
import type { PublicClient } from "viem";
import type { VaultConfig } from "../config";
import { decodeVaultLog, LOG_RANGE, type VaultEvent } from "./events";

export interface ScanOptions {
  /** Milliseconds one attempt may take before it counts as failed. */
  timeoutMs: number;
  /**
   * Milliseconds after which an unanswered request is sent again alongside
   * the first, and whichever answers first wins. Dropped requests never
   * answer while healthy ones take about a second, so this cuts the wait.
   */
  hedgeMs: number;
  /** Attempts per range before it is split (or, at the floor, given up). */
  attempts: number;
  /** First backoff delay in milliseconds; doubles each attempt, with jitter. */
  backoffMs: number;
  /** Ranges are not split below this many blocks. */
  minRange: bigint;
  /** Ranges read at the same time. */
  concurrency: number;
  /** Key for sessionStorage, or undefined to keep the cache in memory only. */
  storageKey?: string;
}

export const DEFAULT_SCAN: ScanOptions = { timeoutMs: 6_000, hedgeMs: 2_500, attempts: 3, backoffMs: 300, minRange: 625n, concurrency: 8 };

export interface ScanSnapshot {
  /** Events read so far, oldest first. */
  events: VaultEvent[];
  /** True once any range has been read: there are rows to show, perhaps not all yet. */
  loaded: boolean;
  /** Older ranges are still being read. */
  loadingOlder: boolean;
  /** Some range failed every retry; the next scan reads it again. */
  incomplete: boolean;
}

type Range = [bigint, bigint];

interface Store {
  events: Map<string, VaultEvent>;
  /** Merged, sorted block ranges already read. */
  covered: Range[];
  snapshot: ScanSnapshot;
  listeners: Set<() => void>;
  running: Promise<ScanSnapshot> | null;
  /** Ranges the running scan has still to read. */
  queue: Range[];
  /** A block to read around first, set by the page that needs it. */
  focus?: bigint;
  storageKey?: string;
}

const EMPTY: ScanSnapshot = { events: [], loaded: false, loadingOlder: false, incomplete: false };
const stores = new WeakMap<object, Map<string, Store>>();

function storeFor(client: object, vault: VaultConfig, storageKey?: string): Store {
  let byVault = stores.get(client);
  if (!byVault) {
    byVault = new Map();
    stores.set(client, byVault);
  }
  let store = byVault.get(vault.id);
  if (!store) {
    store = { events: new Map(), covered: [], snapshot: EMPTY, listeners: new Set(), running: null, queue: [], storageKey };
    restore(store);
    byVault.set(vault.id, store);
  }
  return store;
}

// ---- ranges ----

/** Adds a range to a merged, sorted list of ranges. */
export function addRange(ranges: readonly Range[], [from, to]: Range): Range[] {
  const all = [...ranges, [from, to] as Range].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const out: Range[] = [];
  for (const r of all) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1] + 1n) last[1] = r[1] > last[1] ? r[1] : last[1];
    else out.push([r[0], r[1]]);
  }
  return out;
}

/**
 * The next range to read from a newest-first queue: the newest one at or below
 * `focus` (where the wanted rows are), or simply the newest. Removes it.
 */
export function takeNext(queue: Range[], focus?: bigint): Range | undefined {
  if (focus !== undefined) {
    const i = queue.findIndex(([from]) => from <= focus);
    if (i >= 0) return queue.splice(i, 1)[0];
  }
  return queue.shift();
}

/** The parts of [from, to] not yet read, in chunks of at most `size` blocks, newest first. */
export function missingRanges(covered: readonly Range[], from: bigint, to: bigint, size: bigint = LOG_RANGE): Range[] {
  const gaps: Range[] = [];
  let cursor = from;
  for (const [a, b] of covered) {
    if (b < cursor) continue;
    if (a > to) break;
    if (a > cursor) gaps.push([cursor, a - 1n]);
    cursor = b + 1n;
  }
  if (cursor <= to) gaps.push([cursor, to]);
  const chunks: Range[] = [];
  for (const [a, b] of gaps.reverse()) {
    for (let end = b; end >= a; end -= size) {
      const start = end - size + 1n;
      chunks.push([start > a ? start : a, end]);
      if (start <= a) break;
    }
  }
  return chunks;
}

// ---- one range, resiliently ----

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts `request`, starts it again after `hedgeMs` if it has not answered, and settles with the first answer. */
function hedged<T>(request: () => Promise<T>, hedgeMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let failures = 0;
    let started = 0;
    let settled = false;
    const start = () => {
      started += 1;
      request().then(
        (value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          failures += 1;
          if (settled) return;
          if (started === 1) {
            // Failed fast: no point waiting for the hedge timer.
            clearTimeout(timer);
            start();
          } else if (failures === started) {
            settled = true;
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        },
      );
    };
    const timer = setTimeout(() => {
      if (!settled && started === 1) start();
    }, hedgeMs);
    start();
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms.toString()} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Reads one range: retries with backoff, then splits it in two and reads
 * each half the same way. Reports each piece that succeeds, newest first.
 * Resolves false if some piece failed at the floor.
 */
async function readRange(
  client: PublicClient,
  vault: VaultConfig,
  [from, to]: Range,
  options: ScanOptions,
  onPiece: (range: Range, events: VaultEvent[]) => void,
): Promise<boolean> {
  for (let attempt = 0; attempt < options.attempts; attempt++) {
    try {
      const logs = await withTimeout(
        hedged(() => client.getLogs({ address: vault.address, fromBlock: from, toBlock: to }), options.hedgeMs),
        options.timeoutMs,
      );
      onPiece([from, to], logs.flatMap((log) => decodeVaultLog(log) ?? []));
      return true;
    } catch {
      if (attempt < options.attempts - 1) await sleep(options.backoffMs * 2 ** attempt * (0.75 + Math.random() / 2));
    }
  }
  if (to - from + 1n <= options.minRange) return false;
  const mid = from + (to - from) / 2n;
  const newer = await readRange(client, vault, [mid + 1n, to], options, onPiece);
  const older = await readRange(client, vault, [from, mid], options, onPiece);
  return newer && older;
}

// ---- the scan ----

function publish(store: Store, patch: Partial<ScanSnapshot>) {
  const events = [...store.events.values()].sort((a, b) => (a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1));
  store.snapshot = { ...store.snapshot, ...patch, events };
  for (const listener of store.listeners) listener();
}

/**
 * Reads whatever of the vault's history is not yet cached, up to `toBlock`
 * (the latest block by default), publishing rows as they arrive. Concurrent
 * calls for the same vault share one scan.
 */
export function scanProgressively(client: PublicClient, vault: VaultConfig, options: ScanOptions = DEFAULT_SCAN, toBlock?: bigint): Promise<ScanSnapshot> {
  const store = storeFor(client, vault, options.storageKey);
  if (store.running) return store.running;
  store.running = (async () => {
    try {
      const end = toBlock ?? (await withTimeout(client.getBlockNumber(), options.timeoutMs));
      const queue = missingRanges(store.covered, vault.deployBlock, end);
      store.queue = queue;
      if (queue.length === 0) {
        publish(store, { loaded: true, loadingOlder: false, incomplete: false });
        return store.snapshot;
      }
      let failed = false;
      const onPiece = (range: Range, events: VaultEvent[]) => {
        for (const e of events) store.events.set(`${e.block.toString()}-${e.tx}-${e.logIndex.toString()}`, e);
        store.covered = addRange(store.covered, range);
        publish(store, { loaded: true, loadingOlder: true });
        persist(store);
      };
      publish(store, { loadingOlder: true });
      const worker = async () => {
        for (let range = takeNext(queue, store.focus); range; range = takeNext(queue, store.focus)) {
          if (!(await readRange(client, vault, range, options, onPiece))) failed = true;
        }
      };
      await Promise.all(Array.from({ length: Math.min(options.concurrency, queue.length) }, worker));
      publish(store, { loaded: true, loadingOlder: false, incomplete: failed });
      return store.snapshot;
    } finally {
      store.running = null;
    }
  })();
  return store.running;
}

/** Asks the vault's scan, running or next, to read around `block` first. */
export function focusScan(client: PublicClient, vault: VaultConfig, options: ScanOptions, block: bigint | undefined): void {
  storeFor(client, vault, options.storageKey).focus = block;
}

export function subscribeScan(client: PublicClient, vault: VaultConfig, options: ScanOptions, listener: () => void): () => void {
  const store = storeFor(client, vault, options.storageKey);
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}

export function scanSnapshot(client: PublicClient, vault: VaultConfig, options: ScanOptions): ScanSnapshot {
  return storeFor(client, vault, options.storageKey).snapshot;
}

// ---- session cache ----

const VERSION = 1;

function persist(store: Store) {
  if (!store.storageKey) return;
  try {
    const body = {
      v: VERSION,
      covered: store.covered.map(([a, b]) => [a.toString(), b.toString()]),
      events: [...store.events.values()],
    };
    sessionStorage.setItem(store.storageKey, JSON.stringify(body, (_key, value: unknown) => (typeof value === "bigint" ? `${value.toString()}n` : value)));
  } catch {
    // Storage full or unavailable: the in-memory cache still works.
  }
}

function restore(store: Store) {
  if (!store.storageKey) return;
  try {
    const raw = sessionStorage.getItem(store.storageKey);
    if (!raw) return;
    const body = JSON.parse(raw, (_key, value: unknown) => (typeof value === "string" && /^\d+n$/.test(value) ? BigInt(value.slice(0, -1)) : value)) as {
      v: number;
      covered: [string, string][];
      events: VaultEvent[];
    };
    if (body.v !== VERSION) return;
    store.covered = body.covered.map(([a, b]) => [BigInt(a), BigInt(b)]);
    for (const e of body.events) store.events.set(`${e.block.toString()}-${e.tx}-${e.logIndex.toString()}`, e);
    const events = [...store.events.values()].sort((a, b) => (a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1));
    store.snapshot = { events, loaded: events.length > 0 || store.covered.length > 0, loadingOlder: false, incomplete: false };
  } catch {
    // A damaged entry: start over.
  }
}
