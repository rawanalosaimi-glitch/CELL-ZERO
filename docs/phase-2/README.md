# Phase 2 report: Radiation Duel

31 December 2026

> This report describes the game before it was hosted. It is now [online](https://cell-zero.ronsug-1234.workers.dev). Current results: [testing report](../TESTING_REPORT.md).

![A duel, with both scores at the top](duel.jpg)

## What you can do now

| Part | How it works |
|---|---|
| Private invitation | One button makes a six-character code and a link to share |
| Same conditions | Same seed, dose budget, ship and weapons. Upgrades and anything adaptive are off |
| Arena | Twin Chamber, with one boss. 2 minutes 50 seconds at most |
| Live opponent | Score, tumor and healthy tissue of the rival, updated twice a second |
| Results | The server plays both runs from the button presses and calculates both scores. The game never sends a score |
| Verdict | Side-by-side results with VICTORY, DEFEAT or DRAW, and Rematch with a new layout |
| Lost connection | The ship flies on, and the missed part is sent when the connection returns. After 30 to 45 seconds away, the other pilot wins (today: 75 seconds while the other is still flying) |
| Practice | Three scripted pilots, clearly labelled. Works in every copy, without a server |

| Screens | |
|---|---|
| ![Result](result.jpg) | ![Boss fight](boss.jpg) |
| ![Invitation](invite.jpg) | ![Duel menu](menu.jpg) |

A duel cannot be paused. Opening the menu leaves the ship flying.

## Scoring

Tumor destroyed 35, healthy tissue 35, dose left 15, accuracy 10, time 5. The full score is 10,000.

Two rules were needed to make this fair:

- Everything except the tumor part is multiplied by the share of the tumor destroyed. Otherwise a pilot who never fires would keep 50 of the 100 points for tissue and dose.
- Damage to healthy tissue adds up and cannot be healed. At zero, the duel is lost. So is a lost ship or an empty dose budget. The first to fail loses.

Each style below flew the same 12 layouts:

| Scripted pilot | Points | Tumor | Tissue | Dose left | Tumor finished | Failed | Average time |
|---|---|---|---|---|---|---|---|
| practice Rookie | 6,324 | 91% | 52% | 45% | 3/12 | 4 × hull | 163s |
| practice Veteran | 7,679 | 100% | 59% | 46% | 12/12 |  | 112s |
| practice Ace, careful | 8,590 | 97% | 93% | 51% | 12/12 |  | 122s |
| fast and careless | 7,626 | 100% | 58% | 46% | 12/12 |  | 112s |
| photon only | 3,095 | 56% | 0% | 67% | 0/12 | 12 × tissue | 64s |
| electron only | 3,610 | 47% | 87% | 22% | 0/12 |  | 170s |
| proton only | 7,633 | 100% | 64% | 35% | 12/12 |  | 118s |
| carbon only | 7,927 | 94% | 93% | 28% | 12/12 |  | 133s |
| reckless | 3,880 | 60% | 75% | 0% | 0/12 | 12 × dose | 63s |
| careful photon | 8,020 | 94% | 100% | 26% | 12/12 |  | 151s |
| careful proton | 8,549 | 97% | 100% | 35% | 12/12 |  | 127s |
| careful carbon | 7,066 | 81% | 100% | 37% | 10/12 |  | 150s |
| never fires | 0 | 0% | 100% | 100% | 0/12 |  | 170s |

**What it shows:** careful pilots beat careless ones, except when they use only carbon. Firing without thinking always fails. Mixing weapons does slightly better than the best single weapon (8 of 12 against careful proton).

**What it does not show:** these are scripts, not people. Aim assist gives them almost perfect accuracy, so the accuracy part is hardly tested. **The scoring is not proven balanced.** Real matches may change it.

## Test results

| Test | Result |
|---|---|
| Rules, scoring, cheating, reconnecting, server restart (Vitest) | 119 of 119 |
| Campaign in the browser | 18 of 18 |
| Touch controls and layouts, with four new duel layouts | 16 of 16 |
| Whole duels between two separate browsers, through Cloudflare's own server program running locally | 4 of 4 |
| Server stopped by force in the middle of a match, then started again | The match continued (one run by hand) |
| Campaign rules compared with Phase 1 | Identical |

The four online tests cover:

1. A duel played with simulated fingers to the end, with the same verdict on both sides, then a rematch.
2. One player offline for several seconds and the other reloading the page, in the same match.
3. Leaving a match.
4. An expired invitation, a third player, another website, and forged messages.

**Problems the tests found, now fixed:**

- After a dropped network, the browser took up to a minute to report the loss, and the player lost the match. The game now notices within about five seconds.
- Rematch did nothing in practice.
- Rookie, Veteran and Ace played almost equally well. They now average 6,324, 7,679 and 8,590 points.

## Not tested

- Two real devices, real mobile networks and real delay
- Cloudflare's real servers and free limits
- Safari and Firefox, and speed on a real phone
- Whether people find the scoring fair

## Known limits

- The server catches edited scores, impossible inputs and running the game too fast. It does not catch a program that plays well.
- The rival's live score can be about half a second old. The final score is exact.
- If both players close the page, the match ends without either of them. An unused room is deleted after two to four hours.
- The free plan covers about 145 full-length duels a day. [Details](../HOSTING.md#free-limits)
- The win record is kept on the device only. There is no ranking table yet.
- Inside the shared preview page, only practice works. Duels between people need the hosted address.

## Remaining for Phase 2

1. Create the GitHub repository and Cloudflare account, then [host it](../HOSTING.md).
2. Do the [two-device test](../PLAYTEST.md#two-devices-radiation-duel).
3. Fix what it finds.
