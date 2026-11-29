/**
 * local-chain.ts - a Perennial vault on a local anvil chain, for the local
 * quickstart. No QoreChain account and no funds.
 *
 * Anvil has no QoreChain PQC precompiles, so the test stand-ins from
 * contracts/test/mocks are installed at their addresses (0x0A01 verifies,
 * 0x0A02 answers key status). They model the interface and the trust rules,
 * not the cryptography: a "signature" is a hash of a secret and the message.
 * Everything else, the vault included, is the real contract.
 *
 *   anvil                         # in another terminal
 *   pnpm local-chain              # deploys and writes .local/deployment.json
 *
 * Needs `forge build` in contracts/ first (the bytecode comes from contracts/out).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createTestClient, createWalletClient, http, parseAbi, publicActions, type Address, type Hex } from "viem";
import { foundry } from "viem/chains";
import { mnemonicToAccount } from "viem/accounts";

const RPC = process.env.LOCAL_RPC ?? "http://127.0.0.1:8545";
const out = (file: string, name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../contracts/out/${file}/${name}.json`, import.meta.url)), "utf8")) as {
    abi: unknown[];
    bytecode: { object: Hex };
    deployedBytecode: { object: Hex };
  };

// Anvil's well-known test mnemonic: account 0 owns, 1 is the agent, 2 relays.
const MNEMONIC = "test test test test test test test test test test test junk";
const owner = mnemonicToAccount(MNEMONIC, { addressIndex: 0 });
const agent = mnemonicToAccount(MNEMONIC, { addressIndex: 1 });
// The stand-in keys' secrets: local test values, not keys of any real account.
const SECRETS = { owner: `0x${"11".repeat(32)}` as Hex, agent: `0x${"22".repeat(32)}` as Hex };

const test = createTestClient({ chain: foundry, mode: "anvil", transport: http(RPC) }).extend(publicActions);
const wallet = createWalletClient({ account: owner, chain: foundry, transport: http(RPC) });

async function deploy(file: string, name: string, args: unknown[] = []): Promise<Address> {
  const artifact = out(file, name);
  const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args });
  const receipt = await test.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) throw new Error(`${name} was not deployed`);
  return receipt.contractAddress;
}

async function write(address: Address, signature: string, args: unknown[]) {
  const hash = await wallet.writeContract({ address, abi: parseAbi([signature]), functionName: signature.match(/function (\w+)/)?.[1] ?? "", args });
  await test.waitForTransactionReceipt({ hash });
}

const KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";
const VERIFY: Address = "0x0000000000000000000000000000000000000a01";

await test.setCode({ address: KEY_STATUS, bytecode: out("MockPQC.sol", "MockPQC").deployedBytecode.object });
await test.setCode({ address: VERIFY, bytecode: out("MockPQC.sol", "MockPQCVerifier").deployedBytecode.object });
await write(KEY_STATUS, "function register(address account, bytes32 secret, bool possessionProven)", [owner.address, SECRETS.owner, true]);
await write(KEY_STATUS, "function register(address account, bytes32 secret, bool possessionProven)", [agent.address, SECRETS.agent, true]);

const asset = await deploy("MockERC20.sol", "MockERC20");
const source = await deploy("MockYieldSource.sol", "MockYieldSource", [asset, 42_900_000_000_000_000n]); // 4.29% a year
const vault = await deploy("PerennialVault.sol", "PerennialVault", [asset, source]);

await write(asset, "function mint(address to, uint256 amount)", [owner.address, 1_100_000_000n]); // 1,100 test dollars
await write(asset, "function approve(address spender, uint256 amount) returns (bool)", [source, 100_000_000n]);
await write(source, "function fund(uint256 assets)", [100_000_000n]); // the source's test reserve

const deployment = { rpc: RPC, chainId: foundry.id, vault, asset, source, owner: owner.address, agent: agent.address, secrets: SECRETS };
const dir = fileURLToPath(new URL("../.local/", import.meta.url));
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}deployment.json`, JSON.stringify(deployment, null, 2));
console.log(`vault ${vault} on ${RPC}; owner ${owner.address}, agent ${agent.address}`);
console.log("wrote .local/deployment.json");
