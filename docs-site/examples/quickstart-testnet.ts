// Read a live budget on the QoreChain testnet: the demo position, with no account and no funds.
import { readPosition, spendableNow, testnet } from "@pq-apps/perennial";
import { createPublicClient, http } from "viem";

const client = createPublicClient({ transport: http("https://evm-testnet.qore.host") });
const p = await readPosition(client, testnet.vaults.demo, 1n);

const usd = (amount: bigint) => (Number(amount) / 1e6).toFixed(6);
console.log(`agent ${p.beneficiary} on vault ${testnet.vaults.demo}`);
console.log(`budget ${usd(p.payoutAmount)} per ${p.payoutInterval} s, spendable now ${usd(spendableNow(p))}`);
console.log(`signed actions so far ${p.nonce}, principal ${usd(p.principal)}, closed ${p.closed}`);
