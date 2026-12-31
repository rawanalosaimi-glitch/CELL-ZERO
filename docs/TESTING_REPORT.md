# Testing report

31 December 2026. Only tests that were really run are listed. **All of them ran on one Linux computer without a graphics card.**

## Results

| Kind | What it covers | Result |
|---|---|---|
| Automated rule tests (Vitest) | Rules, beams, preview equals shot, economy, save repair, rewards paid once, locked missions, duel and squad rooms, sign-in tokens, tumor AI, architecture | **171 of 171** |
| Simulated browser, mouse and keyboard (Chromium) | Menus, buying, winning, four ways to lose, checkpoint, replay, locked levels, rankings | **19 of 19** |
| Simulated browser, touch | Two thumbs, fire button, layouts, a whole mission won with simulated fingers | **16 of 16** |
| Local multiplayer: friends and ranked | Friend by player ID, invitation, matchmaking, rating, a run checked and counted once | **4 of 4** |
| Local multiplayer: duels | Whole match, rematch, lost connection, reload, leaving, forged messages, third player | **4 of 4** |
| Local multiplayer: squad | Three browsers finish one mission with the same result as the server. One loses the line, one reloads | **2 of 2** |
| Real phones, real networks, real players | | **Not done** |
| Public deployment | | **Not done.** Needs a Cloudflare account. A dry run of the upload succeeds |

"Local multiplayer" means separate browsers talking through Cloudflare's own server program on the test computer.

The squad reconnection test failed once while another test ran beside it: the scripted pilots, drawing only a few pictures a second, had not beaten the boss when time ran out. Alone it passed twice in a row. How a squad plays on slow devices still has to be tried by people.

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
```
