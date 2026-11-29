---
title: Security
description: The threat model in short, and how to report a problem.
---

## Threat model, in short

- **Every action that moves money is signed with ML-DSA-87**, checked in the contract against the key the chain holds. A recovered secp256k1 key gains nothing in the vault.
- **A stolen agent key** can spend what the current window allows, to any address. Without budget mode, at most the buffer. Closing the position stops it, if you kept the right to close.
- **A stolen owner key** can close the position: principal to the owner, buffer to the agent. Nothing else.
- **Relayers** can delay or drop a signed action, never change it.
- **The yield source** is fixed at deployment and trusted to return the principal. On the testnet every source is simulated.
- **The app** holds an unlocked account's keys in the page while it is open. Use a phrase made for the testnet only.

More in [the security model](/concepts/security-model/) and the full [threat model](https://github.com/raldblox/perennial/blob/main/docs/threat-model.md).

## Status

Testnet only. Two AI contract reviews, no external audit ([contract reviews](/proof/audit/)). Do not use it with funds you cannot lose.

## Report a problem

Do not put a vulnerability in a public issue. [Open an issue](https://github.com/raldblox/perennial/issues/new) titled "Security contact", with no details, and you will get a private channel to send them through. Then say what you found, how to reproduce it, and what it affects.

For anything else, [open an issue](https://github.com/raldblox/perennial/issues).
