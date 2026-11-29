import { describe, expect, it } from "vitest";
import type { Log, PublicClient } from "viem";
import { AGENT_VAULT, ALICE, fakeClient, openedLog, spentLog } from "../test/fakeChain";
import { addRange, focusScan, missingRanges, scanProgressively, scanSnapshot, subscribeScan, takeNext, type ScanOptions } from "./logScan";

const FAST: ScanOptions = { timeoutMs: 40, hedgeMs: 15, attempts: 3, backoffMs: 1, minRange: 625n, concurrency: 3 };
const START = AGENT_VAULT.deployBlock;
const HEAD = START + 40_000n;

const logs: Log[] = [
  openedLog(1n, ALICE, ALICE, 300_000_000n, START + 5n),
  spentLog(1n, ALICE, 2_000n, "0x8b354060f49eb509778ede97f017ccfe4296d08041a21f39e166ebe3fca5fd98", START + 15_000n),
  spentLog(1n, ALICE, 3_000n, "0x8b354060f49eb509778ede97f017ccfe4296d08041a21f39e166ebe3fca5fd98", START + 39_990n),
];

/**
 * A throttled RPC: requests over `bigRange` blocks hang past any deadline, and
 * every `failEvery`-th request fails outright. Counts what was asked.
 */
function throttled(failEvery: number, bigRange: bigint) {
  const base = fakeClient({ positions: {}, logs });
  const asked: [bigint, bigint][] = [];
  let calls = 0;
  const client = {
    ...base,
    getBlockNumber: () => Promise.resolve(HEAD),
    getLogs: (args: { address?: `0x${string}`; fromBlock: bigint; toBlock: bigint }) => {
      calls += 1;
      asked.push([args.fromBlock, args.toBlock]);
      if (args.toBlock - args.fromBlock + 1n > bigRange) return new Promise<never>(() => undefined);
      if (calls % failEvery === 0) return Promise.reject(new Error("503"));
      return base.getLogs(args);
    },
  } as unknown as PublicClient;
  return { client, asked };
}

describe("log ranges", () => {
  it("merges what was read", () => {
    expect(addRange([[0n, 9n]], [10n, 19n])).toEqual([[0n, 19n]]);
    expect(addRange([[20n, 29n]], [0n, 9n])).toEqual([
      [0n, 9n],
      [20n, 29n],
    ]);
  });

  it("lists what is missing, newest first, in RPC-sized chunks", () => {
    expect(missingRanges([], 0n, 24_999n)).toEqual([
      [15_000n, 24_999n],
      [5_000n, 14_999n],
      [0n, 4_999n],
    ]);
    expect(missingRanges([[0n, 19_999n]], 0n, 20_004n)).toEqual([[20_000n, 20_004n]]);
    expect(missingRanges([[0n, 100n]], 0n, 100n)).toEqual([]);
  });
});

describe("reading order", () => {
  it("takes the range at or below the focus first, then the newest", () => {
    const queue: [bigint, bigint][] = [
      [30n, 39n],
      [20n, 29n],
      [10n, 19n],
      [0n, 9n],
    ];
    expect(takeNext(queue, 25n)).toEqual([20n, 29n]);
    expect(takeNext(queue, 25n)).toEqual([10n, 19n]);
    expect(takeNext(queue)).toEqual([30n, 39n]);
    expect(queue).toEqual([[0n, 9n]]);
  });
});

describe("progressive scan over a throttled RPC", () => {
  it("reads around a focused block first: a position's rows arrive before newer, empty ranges", async () => {
    const { client } = throttled(1_000, 100_000n);
    const firstRows: bigint[][] = [];
    const off = subscribeScan(client, AGENT_VAULT, FAST, () => {
      const s = scanSnapshot(client, AGENT_VAULT, FAST);
      if (s.events.length > 0 && firstRows.length === 0) firstRows.push(s.events.map((e) => e.block));
    });
    focusScan(client, AGENT_VAULT, FAST, START + 9_000n);
    await scanProgressively(client, AGENT_VAULT, { ...FAST, concurrency: 1 });
    off();
    expect(firstRows[0]).toEqual([START + 5n]);
  });

  it("splits ranges that time out, retries failures, and finds every event", async () => {
    const { client, asked } = throttled(4, 2_500n);
    const snapshot = await scanProgressively(client, AGENT_VAULT, FAST);
    expect(snapshot.incomplete).toBe(false);
    expect(snapshot.events.map((e) => e.kind)).toEqual(["Opened", "Spent", "Spent"]);
    expect(asked.some(([a, b]) => b - a + 1n <= 2_500n)).toBe(true);
  });

  it("sends a request again when the first copy never answers, instead of waiting for the deadline", async () => {
    const base = fakeClient({ positions: {}, logs });
    const seen = new Set<string>();
    let calls = 0;
    const client = {
      ...base,
      getBlockNumber: () => Promise.resolve(HEAD),
      getLogs: (args: { fromBlock: bigint; toBlock: bigint }) => {
        calls += 1;
        const key = `${args.fromBlock.toString()}-${args.toBlock.toString()}`;
        if (!seen.has(key)) {
          seen.add(key);
          return new Promise<never>(() => undefined); // the first copy is dropped
        }
        return base.getLogs(args);
      },
    } as unknown as PublicClient;
    const snapshot = await scanProgressively(client, AGENT_VAULT, { ...FAST, timeoutMs: 1_000 });
    expect(snapshot.events).toHaveLength(3);
    expect(calls).toBe(2 * 5); // five 10,000-block ranges, two copies each, no splits
  });

  it("shows the newest rows before the older ones arrive", async () => {
    const { client } = throttled(1_000, 100_000n);
    const seen: { loaded: boolean; loadingOlder: boolean; blocks: bigint[] }[] = [];
    const off = subscribeScan(client, AGENT_VAULT, FAST, () => {
      const s = scanSnapshot(client, AGENT_VAULT, FAST);
      seen.push({ loaded: s.loaded, loadingOlder: s.loadingOlder, blocks: s.events.map((e) => e.block) });
    });
    await scanProgressively(client, AGENT_VAULT, { ...FAST, concurrency: 1 });
    off();
    const firstLoaded = seen.find((s) => s.loaded);
    expect(firstLoaded?.loadingOlder).toBe(true);
    expect(firstLoaded?.blocks).toEqual([START + 39_990n]);
    expect(seen.at(-1)).toMatchObject({ loaded: true, loadingOlder: false });
  });

  it("reads only new blocks the second time", async () => {
    const { client, asked } = throttled(1_000, 100_000n);
    await scanProgressively(client, AGENT_VAULT, FAST);
    const before = asked.length;
    await scanProgressively(client, AGENT_VAULT, FAST, HEAD + 3n);
    expect(asked.slice(before)).toEqual([[HEAD + 1n, HEAD + 3n]]);
  });

  it("keeps what it read when a range never answers, and reads it again later", async () => {
    let down = true;
    const base = fakeClient({ positions: {}, logs });
    const client = {
      ...base,
      getBlockNumber: () => Promise.resolve(HEAD),
      getLogs: (args: { fromBlock: bigint; toBlock: bigint }) =>
        down && args.fromBlock < START + 10_000n ? Promise.reject(new Error("timeout")) : base.getLogs(args),
    } as unknown as PublicClient;
    const first = await scanProgressively(client, AGENT_VAULT, FAST);
    expect(first.incomplete).toBe(true);
    expect(first.events.map((e) => e.kind)).toEqual(["Spent", "Spent"]);
    down = false;
    const second = await scanProgressively(client, AGENT_VAULT, FAST);
    expect(second.incomplete).toBe(false);
    expect(second.events.map((e) => e.kind)).toEqual(["Opened", "Spent", "Spent"]);
  });
});
