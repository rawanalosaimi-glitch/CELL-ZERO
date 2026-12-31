# Continue here

CELL ZERO is an individual project by Rawan Helal Alosaimi. Never credit a team, and never connect it with other projects.

Updated 31 December 2026. Read this, then [ROADMAP](docs/ROADMAP.md) and [TESTING_REPORT](docs/TESTING_REPORT.md).

## State

- Five solo levels, one squad mission, duels, Radiation Lab, Dose Vision, learning tumor, accounts and rankings are finished.
- The source is on GitHub: `rawanalosaimi-glitch/CELL-ZERO`. The hosted game is https://cell-zero.ronsug-1234.workers.dev (Rawan's free Cloudflare account). Every push to `main` deploys it, so do not push while the *Live game* workflow runs.
- Submission files are made by scripts, see below, so they can be made again after any change.

## Next steps

1. Keep the GitHub repository up to date with every change.
2. Play a duel and a squad mission on real phones ([PLAYTEST](docs/PLAYTEST.md)).
3. Fix what the phone tests find. Speed first.
4. If time is left: level 6 (`src/content/liver.ts` and `bone.ts` show how a level is made; the campaign entry and briefing exist), then a second squad mission.

## Commands

```bash
npm install && npm test
npm run build && npx playwright test --trace off --workers=2
npm run online                                   # then, in another window:
npm run e2e:online -- --trace off
```

Hosted game: `CZ_URL=<address> npm run e2e:online -- --trace off`, or the *Live game* workflow on GitHub.

Submission folder: `bash tools/pack.sh <folder>` after a commit. Deck: `tools/deck/build.js` (needs pptxgenjs). Cover and thumbnail: `node tools/trailer/cover.mjs submission`.

Trailer: `npm run dev`, `npm run build && npm run preview`, film each shot with `node tools/film.mjs <shot.json> <folder>`, then `python3 tools/trailer/build.py <film folder> <out folder>`. Shots are in `tools/trailer/shots`. Filming needs about a second per picture without a graphics card.

## Rules of the project

- Rules in `src/sim` stay free of clocks, randomness and browser maths. A test checks this.
- A new level needs a look, a color set, music (`MOOD`) and a briefing with sources.
- No paid services, no secrets in the repository, no claim about tests that were not run.
