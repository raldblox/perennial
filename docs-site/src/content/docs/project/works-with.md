---
title: Works with
description: Other projects that use Perennial positions, introduced in plain words.
---

Perennial is complete on its own: any code that can sign with ML-DSA-87 can spend from a position. Two separate projects build on it.

## A pay-per-request protocol

An HTTP API can answer a request with status 402, "payment required", and a price. [PQ-402](https://github.com/raldblox/pq-402) is a protocol for that exchange, with post-quantum signatures. Its `pq-perennial` scheme turns the 402 into a signed Perennial `spend` for exactly that request: the client signs, the server relays it to the vault, and the request's hash becomes the spend's `ref`. The agent needs no gas.

## An inference service

[Overwinter](https://github.com/raldblox/overwinter) is a self-hosted service with an OpenAI-compatible endpoint that charges per call through PQ-402. Point an agent at it with a Perennial position, and each model call is paid from the agent's budget. It seals prompts and answers to ML-KEM-1024 keys.

The [recorded testnet run](/proof/testnet-run/) used both: two paid inference calls, each a Perennial spend relayed by the service.
