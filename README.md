# CELL ZERO

**Precision Is Survival.**

A 3D sci-fi shooter for the browser. Fly a small ship through a living body, destroy the tumor and spare the healthy cells. Your four weapons behave like four kinds of radiation, so the strongest beam does not always win. The smartest strategy does.

**Rawan Helal Alosaimi**, Solo Developer & Medical Physics Student, Princess Nourah University. CELL ZERO is an individual project with one participant, built with AI assistance from Claude. [Who did what](#who-did-what)

**[Play now: cell-zero.ronsug-1234.workers.dev](https://cell-zero.ronsug-1234.workers.dev)**. All three modes, in the browser, free, no account needed.

> Science fiction for learning and fun. Weapon values are invented, and nothing here is medical advice. See [scientific validation](docs/SCIENTIFIC_VALIDATION.md).

![Dose Vision with the proton beam](docs/phase-1/proton.jpg)

## Three modes

| Mode               | What you get                                                                     | Status                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Solo Campaign**  | Five organs, five bosses, stars, ranks                                           | Playable. Levels 6 to 8 are shown as _In development_                                                     |
| **Squad Campaign** | Two to four pilots in one world, rescues, crossfire, a boss that needs two teams | One mission. Playable online: open a room and share the link                                       |
| **Radiation Duel** | Two pilots, two copies of one tumor. The cleaner treatment wins                  | Playable online: invite a friend, find a ranked duel, or practice against scripted pilots |

## What makes it different

- **Dose Vision.** See a shot before you fire it: where the beam leaves its energy, what it destroys, what healthy tissue it would hurt. The preview and the shot are the same calculation.
- **Adaptive Tumor AI.** Machine learning on your own device studies how you play and picks the next attack. It is rewarded for a fair fight, not for beating you. [How it works and how well](docs/AI_DOCUMENTATION.md).
- **Four beams, four jobs.** HELIOS (photon) goes through everything in line. ARC (electron) is wide and stops early. BRAGG (proton) bursts at one depth. HADRON (carbon) breaks dark, oxygen-starved cores. No upgrade ever changes the physics of a particle.
- **A server that trusts nobody.** It replays your button presses to work out every online score.

## Run it

Needs [Node.js](https://nodejs.org) 22.

```bash
npm install
npm run dev        # then open the address it prints
```

| Command                            | What it does                                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run build`                    | Builds to `dist/`, and makes `dist/cell-zero.html`, one file you can open by double-clicking              |
| `npm run online`                   | The online version with duels, squads, friends and rankings, on your own computer at `localhost:8787`     |
| `npm run deploy`                   | Puts it on your own Cloudflare account. First read [hosting](docs/HOSTING.md)                                              |
| `npm test`                         | Rules, beams, economy, AI, online rooms and architecture                                                  |
| `npm run e2e`                      | Browser tests with mouse, keyboard and touch. Build first, and run `npx playwright install chromium` once |
| `npm run e2e:online`               | Several browsers play whole matches against the local server, or against the hosted game with `CZ_URL=<address>`                |
| `npm run balance`, `duel`, `squad` | Scripted pilots fly missions and print tables                                                             |

## Controls

| Mouse and keyboard             | Action                             |
| ------------------------------ | ---------------------------------- |
| Mouse                          | Aim. The ship follows              |
| Left button or Space           | Fire. Hold to charge HADRON        |
| W A S D                        | Dodge                              |
| E or Q                         | Dose Vision                        |
| Shift                          | Burst                              |
| 1 2 3 4 or wheel               | HELIOS, ARC, BRAGG, HADRON         |
| Right button or F              | Focus: slows time                  |
| Wheel, in Focus or Dose Vision | Moves the peak of BRAGG and HADRON |
| Esc or P                       | Pause                              |

| Touch, phone held sideways | Action                                                 |
| -------------------------- | ------------------------------------------------------ |
| Left thumb                 | Flies the ship. Double tap to burst                    |
| Right thumb, drag          | Aims                                                   |
| Radiation button           | Fires. Nothing else fires. Drag it to aim while firing |
| Round button above it      | Next weapon                                            |
| Scope button               | Dose Vision                                            |

Settings has sensitivity, aim assist, vibration, left-handed layout, button size and opacity, and an option for less camera movement.

## Documents

|                                                                                        |                                                                |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)                               | How it is built, and why                                       |
| [Scientific validation](docs/SCIENTIFIC_VALIDATION.md)                                 | Equations, sources, what is simplified, what is invented       |
| [AI documentation](docs/AI_DOCUMENTATION.md)                                           | The learning tumor, its evaluation, and AI used in development |
| [Testing report](docs/TESTING_REPORT.md)                                               | What was tested, how, and what was not                         |
| [Hosting](docs/HOSTING.md) · [Playtest](docs/PLAYTEST.md) · [Roadmap](docs/ROADMAP.md) |                                                                |

Reports of earlier phases are kept in `docs/phase-*` and describe the game as it was then.

## Who did what

I am **Rawan Helal Alosaimi**, the only participant. I directed the project and made its decisions. Claude Code, an AI assistant, wrote most of what you can run, following my direction.

|                          | My work                                                                                                                                                                                                 | AI-assisted work, done with Claude Code                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Concept**              | The idea of a shooter where radiation strategy decides the fight, the name, the tagline                                                                                                                 |                                                                                                       |
| **Scientific direction** | Four kinds of radiation as weapons, each with its own strengths. Dose Vision. The limits: invented power values that are never called Gy, upgrades that never change LET or RBE, no clinical claims     | Searching the literature, the simplified equations, drafts of the medical texts                       |
| **Game design**          | Exactly three modes, weapon power required for each mission, credits earned only by playing, a tumor that learns, touch controls first, the look. I rejected an early version and changed its direction | Proposing and tuning enemies, bosses, level rules and prices within those decisions                   |
| **Development**          | Requirements, priorities, order of work, reviewing builds, approving or rejecting phases                                                                                                                | Game and server code, graphics and sound made by code, automated tests, documents, trailer and slides |

More detail: [AI documentation](docs/AI_DOCUMENTATION.md#ai-used-to-build-the-game).

## Licenses

| Part                                                              | License                   |
| ----------------------------------------------------------------- | ------------------------- |
| CELL ZERO code, graphics and sound                                | [MIT](LICENSE)            |
| [Three.js](https://threejs.org)                                   | MIT                       |
| Saira typeface                                                    | SIL Open Font License 1.1 |
| Vite, Vitest, Playwright, TypeScript, Wrangler (development only) | MIT or Apache 2.0         |

There are no image, model, music or sound files from anybody else. Everything is generated by code.
