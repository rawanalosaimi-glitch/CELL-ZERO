# Technical architecture

31 December 2026

## One idea

**A run is its button presses.** The rules are a pure function that advances the world by 1/60 of a second. The same start and the same inputs always give the same result, on any device.

Four features rest on that:

| Feature | How |
|---|---|
| Honest scores | The page sends inputs, never a score. The server flies the run again |
| Duel | Two pilots fly the same seed in separate worlds, and the server replays both |
| Squad | Every phone and the server compute the same shared world from one list of inputs |
| Tests | Scripted pilots fly thousands of whole missions in seconds, without a browser |

## Parts

```
src/sim       rules: ship, beams, enemies, bosses, tumor AI, scoring, squad, replay. No browser code
src/content   levels, briefings and campaign, as data
src/game      input, progress and economy, ranks, duel and squad rooms, network links
src/render    Three.js. Reads the world, never changes it
src/ui        HUD, menus, Radiation Lab
src/audio     music and sound, synthesized while you play
online        Cloudflare Worker and Durable Objects
tests, e2e    unit and browser tests
tools         balance tables, AI training and evaluation, filming
proof         early multiplayer experiment, not part of the game
```

A test reads the source and fails when `src/sim` or `src/content` uses a clock, a random number, a browser object or a maths function that differs between browsers (`sin`, `exp`, `pow` and others have their own exact versions), or when the renderer writes to the world.

## A frame

1. Input is reduced to whole numbers, 8 bytes per tick.
2. `step(state, input)` runs at 60 Hz. Slow devices run several steps per frame.
3. The renderer draws between the last two states, so motion is smooth at any frame rate.
4. The HUD, sound and effects react to events from the step.

`trace()` calculates what a shot does and only reads the world. Firing applies its result and Dose Vision draws it. That is why the two cannot disagree.

## Online

| Object | Job |
|---|---|
| Worker | Serves the page, checks the origin, passes requests on |
| `World` | One object with a SQLite database: pilots, friends, invitations, matchmaking, ratings, leaderboards |
| `Room` | One duel. Replays both pilots live |
| `Squad` | One squad. Collects inputs into turns of 4 ticks and replays the mission at the end |
| `Judge` | One per pilot. Replays ranked and daily runs |

**Duel.** Each phone runs its own world without delay and sends inputs twice a second. The server replies with the rival's score. After a lost connection, missing inputs are sent again. The room survives a server restart because the inputs are stored.

**Squad.** A phone sends its inputs for each turn. The server closes a turn when everybody has sent it, or after 260 ms, and a closed turn never changes. Every phone keeps two worlds: the confirmed one, and one that runs ahead using its own inputs and guesses for the others. When a closed turn arrives, the second world is rebuilt from the first. The own ship therefore reacts at once.

The rules of rooms are in `src/game/match.ts` and `src/game/crew.ts`, without network code, so tests run exactly what the server runs.

## Accounts and security

- Guests get a random secret key, kept in the browser. The server stores only its hash. Losing the browser data loses the guest.
- Google sign-in is optional. The server checks the signature, audience, issuer and expiry of Google's token and stores only Google's account number. No email, name or picture is kept.
- The player can delete the online profile. Player names are cleaned and escaped.
- Requests from other websites are refused. Each connection has a message budget, a size limit and an input-rate check.
- **There are no secrets in the repository.** The Google client ID is public by design.

### What cannot be prevented

- CELL Credits, XP and weapon levels live in the save on the player's device, and a save can be edited. Rewards have IDs and are paid once, but this only protects honest players. **Ranked runs and duels ignore the save** and use standard equipment. Squad accepts the weapon levels a pilot reports.
- A program that plays with human-like inputs cannot be told apart from a skilled player.
- The game rules are public, so a cheater can study them.

## Limits and decisions

| Decision | Reason |
|---|---|
| Cloudflare Durable Objects | Rooms that keep state and sleep while idle, on a free plan |
| No game engine beyond Three.js | One small file, full control over exact replay |
| Everything drawn and played by code | No licenses to clear, and a fast start |
| **No voice chat** | Without a paid relay server, a direct connection between two phones fails on some mobile networks. It would not be reliable, so there is no button for it |
| Two or more players only with a server | The single-file copy says that online play is not available |

Free plan limits are in [HOSTING.md](HOSTING.md).
