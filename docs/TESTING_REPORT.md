# Testing report

31 December 2026 and 1 January 2027. Only tests that were really run are listed. **All players in these tests were scripted pilots in automated browsers. No person has tested the online modes on real phones yet.**

## Results

| Kind | What it covers | Result |
|---|---|---|
| Automated rule tests (Vitest) | Rules, beams, preview equals shot, economy, save repair, rewards paid once, locked missions, duel and squad rooms, sign-in tokens, tumor AI, architecture | **171 of 171** |
| Browser, mouse and keyboard (Chromium) | Menus, buying, winning, four ways to lose, checkpoint, replay, locked levels, rankings | **19 of 19** |
| Browser, simulated touch | Two thumbs, fire button, layouts, a whole mission won with simulated fingers | **16 of 16** |
| Hosted game | See below | **11 of 11** |
| Real phones, real mobile networks, real players | | **Not done** |

## On the hosted game

These browsers ran on GitHub's computers and played at [cell-zero.ronsug-1234.workers.dev](https://cell-zero.ronsug-1234.workers.dev), over the internet. The whole set was played twice with the final code, and passed both times. Earlier runs failed, for the reasons listed below. Logs: [Live game on GitHub](https://github.com/rawanalosaimi-glitch/CELL-ZERO/actions/workflows/live.yml).

| Part | What was played | Result |
|---|---|---|
| Visitor | A new browser opens the address, presses Play and scores, with no account and no sign-in | **1 of 1** |
| Friends, ranked and scores | Friend by player ID and invitation; two strangers matched, ratings +16 and -16; leaderboards; a ranked run flown again by the server, and refused when repeated, changed, faked or sent without an account; the account deleted | **4 of 4** |
| Radiation Duel | A whole match and a rematch; one pilot offline and the other gone for 36 seconds; leaving; expired invitation, third player, other website and forged messages refused | **4 of 4** |
| Squad Campaign | Three browsers finish one mission with the same result as the server; one line breaks and one page reloads in the middle | **2 of 2** |
| Clean-up | Every test deletes its accounts. Afterwards all eleven leaderboards were read: **no test pilot was left** | Done |

The test pilots need hooks that the public page does not have. The test adds them inside its own browser only. The visitor test runs without them.

### Problems found by testing the hosted game, now fixed

| Problem | Cause | Fix |
|---|---|---|
| A duel pilot who had to reopen the page lost the match | On a slow computer the page needed 32 to 37 seconds. The server waited 30 | While the rival is still flying, the seat is kept for 75 seconds |
| A squad mission sometimes never ended | Not the network: two scripted pilots who think alike both waited for GEMINI's closed core. 39 of 60 simulated missions stopped like this. People can always shoot the gates | The scripted pilots attack the gates. 0 of 60 |

| HADRON could fail to fire in a squad on a weak connection | One late packet made the server let go of the trigger, and the long charge began again | The trigger stays held for half a second. In 100 simulated missions with 15% of the packets lost, defeats fell from 42 to 0 |
| A squad mission could stop with an error instead of ending | The last ship fell while a pickup was in the air. Found in simulated missions | Fixed, with a rule test |

An earlier version of this report blamed the second problem on slow drawing. That was wrong.

## Fresh player and economy

Scripted pilots of three skill levels start with an empty save and follow the game's own advice.

- All of them reach every one of the five missions, with at most three extra flights for any level.
- A pilot who spends every credit on other things first is never locked out.
- The same path was also played through the real menus in the browser as far as Brain.

## Balance of the new levels (scripted pilots)

| Level | Good, average and weak pilots | Only photons | Only electrons, holding fire, or doing nothing |
|---|---|---|---|
| Liver | All win in about 185 s | Wins, 280 s | Lose |
| Bone | All win in about 186 s | Wins, 211 to 224 s | Lose |

Scripted pilots aim almost perfectly. Real beginners will find the levels harder than this table suggests.

## Problems the last tests found, now fixed

| Problem | Found by |
|---|---|
| A friend who opened a duel link lost the *You are invited* page a moment later | Two-browser duel test |
| A pilot whose connection died silently was not noticed by the squad server | Squad reconnection test |
| In a duel, a rival whose connection died silently still looked connected. The server now notices within seconds | Two-browser reconnection test |
| The bone boss rebuilt faster than it could be beaten | Scripted pilots |
| The third star in Squad was almost automatic | Scripted pilots |

## Known limits

- The free plan has a [daily limit](HOSTING.md#free-limits). How the game behaves when it is reached was not tested on the hosted game.
- **Speed on real phones is unknown.** The test computer draws in software, so it cannot tell. Picture quality lowers itself when frames are slow.
- Safari and Firefox were not tested.
- Nobody has judged the sound by ear during development. Sound was checked only by measuring its level.
- Google sign-in was checked with a stand-in key, never with Google.
- Every solo level can also be won with HELIOS alone by a very precise pilot. From level 3 on this takes much longer.
- A save on the player's device can be edited. See [what cannot be prevented](TECHNICAL_ARCHITECTURE.md#what-cannot-be-prevented).
- The tumor AI was measured with scripted pilots only. See [AI documentation](AI_DOCUMENTATION.md#evaluation).

## Run the tests

```bash
npm test
npm run build && npm run e2e
npm run online          # in one window
npm run e2e:online      # in another. About 15 minutes
CZ_URL=https://cell-zero.ronsug-1234.workers.dev npm run e2e:online   # on the hosted game
```
