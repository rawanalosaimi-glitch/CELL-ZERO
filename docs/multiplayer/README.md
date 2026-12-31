# Multiplayer feasibility test

> This was the experiment before Phase 2. The real duel is described in [the Phase 2 report](../phase-2/README.md). It fixes the restart problem listed at the end.

Run on 30 December 2026. Nothing here was in the game at that time, and nothing was hosted. [What is online today](../HOSTING.md). The code is in [`proof/`](../../proof), and the raw numbers are in [result.json](result.json).

## Answer

**Radiation Duel is practical on a free plan.** The server can play both players' runs itself, live, from their button presses. No score sent by a player is ever trusted.

**Squad is practical if the phones talk to each other directly.** Passing every message through the free server could allow very few matches a day. The game rules also still assume one ship, and that change has not been made.

## What was tested

Cloudflare's own runtime (`workerd`) ran on the test machine. Separate browser sessions played the last part of the Skin level in real time, flown by scripted pilots.

| Question | Result |
|---|---|
| Do both sides and the server agree? | **Yes.** In all duels, both browsers and the server ended with the same score, and each player's final game state was identical to the server's copy |
| Delay | With 100 and 150 ms added each way, inputs were confirmed after about 208 and 304 ms. The player's own ship is never delayed |
| Live opponent score | A new value about every half second |
| A player loses the connection for 3 s | Reconnected by itself, sent 222 missing ticks again, finished with the correct result |
| A player reloads the page mid-match | The server gave the run back (510 ticks) and the match finished correctly |
| Faster than real time | Refused |
| Inputs that no controller can produce | Refused |
| Forged or missing sign-in | Refused (401) |
| A third player in a duel | Refused |
| Four players passing inputs through the server | 1,200 of 1,200 messages arrived |
| Two players connected directly (WebRTC) | 200 of 200 messages arrived |
| Server computing time | One half-second message: usually under 0.1 ms, longest 2.5 ms. Measured in Node on this machine |
| Google sign-in check | Accepts a valid token. Refuses a wrong app, wrong issuer, expired, altered or unsigned one. Tested with a stand-in key |

At first the reload case failed now and then. The cause was in the test's fake delay, which could swap two messages. After the fix, six reload matches in parallel and one more full run passed.

Run it again: `cd proof && npm install && node run.mjs`, and `npx vite-node proof/bench.ts` from the main folder.

## What was not tested

- **Two real phones, or any real mobile network.** Both browsers were on one machine with an added delay.
- Cloudflare's online service. Only its runtime, locally.
- Real Google sign-in, which needs a client ID.
- Two or more ships in one shared world.
- The Duel scoring formula. The matches used the campaign score.

## Free limits

From search extracts of Cloudflare's own documentation, read on 30 December 2026. The pages could not be opened directly from here, so **check them when signing up**.

| Limit | Free plan |
|---|---|
| Requests | 100,000 a day |
| Active time | 13,000 GB-s a day |
| Database writes | 100,000 rows a day |
| Computing time | 10 ms per request on Workers. The Durable Objects page gives 30 s and does not name the free plan |
| Over the limit | Requests fail until 00:00 UTC |

**Unclear point:** 20 incoming live messages count as one request *for billing*. The documentation does not say that this also applies to the free daily limit, and [one user reports](https://community.cloudflare.com/t/durable-objects-free-quota-block-below-100k-after-websocket-20-1-adjustment/967650) being blocked earlier than expected. The plan therefore assumes that every message counts.

| Estimate per day | If every message counts | If 20 count as one |
|---|---|---|
| Duel, 2 minutes, 2 messages a second from each player | about 190 matches | about 800, limited by active time |
| Squad through the server, 4 players, 10 a second, 10 minutes | **about 4** | about 80 |
| Squad connected directly | limited mainly by active time, not messages | same |

**Not confirmed:** whether Cloudflare asks for a payment card on the free plan, and the price of Google sign-in. Stop if either page asks for payment.

Sources: [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Sign in with Google set-up](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

## Known limits of this design

- Replays catch edited scores and speed hacks. They do not catch a program that simply plays well.
- Both players receive the same seed, so a modified game could look ahead at the level. The level is the same for both, so this helps less than it would in a shared world.
- Matches live in the server's memory. If Cloudflare restarts a room mid-match, that match is lost. Saving the run every few seconds would fix this.
- Direct connections do not work on every network. Those players would need the server path.
