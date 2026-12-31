# AI in CELL ZERO

31 December 2026

## What is AI here, and what is not

| Part                                   | What it is                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Adaptive Tumor AI**                  | Real machine learning. A contextual bandit that learns during play, on the player's device |
| Scripted pilots (tests, Duel practice) | Written rules. Not AI, and labeled as scripted in the game                                 |
| Dose Vision                            | A simulation of the next shot. Not AI                                                      |
| NOVA                                   | Messages chosen by rules. Not AI, no language model and no voice                           |
| Claude Code                            | Used during development, see [below](#ai-used-to-build-the-game)                           |

No player data is sent to an AI service.

## The idea

The tumor tries to be a **fair opponent for this player**. It does not try to win. After every section it asks how hard that section was, and learns which tactic makes a good fight for someone who plays like this.

## Algorithm

LinUCB, a contextual bandit with one ridge regression for each tactic (`src/sim/mind.ts`, about 300 lines, no library).

| Element       | Choice                                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Decision      | One tactic for each section of a mission                                                                                           |
| Tactics (7)   | calm, weave, rush, shield, cover, split, rest                                                                                      |
| Features (10) | bias, accuracy, dose saved, care for healthy cells, damage taken, tempo, movement, share of photon shots, current force, boss room |
| Reward        | 1 when the pressure on the player was 0.35, less the further away it was, 0 for a defeat                                           |
| Pressure      | Hits taken 0.45, healthy tissue lost 0.20, dose spent 0.15, crowding 0.35, limited to 1                                            |
| Choice        | Highest predicted reward plus 0.22 × uncertainty                                                                                   |
| Forgetting    | 0.97 for each update, so an old habit fades when the player changes                                                                |
| Start         | A prior trained on 1,691 sections flown by scripted pilots, weighted like about eight sections for each tactic                     |

How _strongly_ a tactic is played is set by a plain feedback rule, not by learning: up after an easy section, down after a hard one.

**Limits it cannot cross**

- The first section for a new player is always calm.
- When the player is in trouble (hull below 35%, tissue below 45 or dose below 25%), it stops attacking at once.
- The same attack never comes twice in a row.
- It has a maximum force, which is lower on the first try of a mission.

**What the player sees:** each tactic is announced with the reason, and the Medical Codex shows what the tumor has learned. It can be reset there.

**Fairness:** it is off in ranked runs, daily challenges, Squad and Radiation Duel. Everybody meets the same enemy there. It uses only `+ − × ÷ √`, so a run with a learning tumor replays exactly.

## Evaluation

24 scripted pilots of six skill levels, 10 missions each over the five levels, with seeds that training never used. Every policy met the same pilots and seeds. Data: [tumor-ai-test.jsonl](data/tumor-ai-test.jsonl). Repeat with `npx vite-node tools/tumor-ai.ts test`.

| Policy                            | Mean reward | First half | Second half | Missions won  |
| --------------------------------- | ----------- | ---------- | ----------- | ------------- |
| Never adapts                      | 0.421       | 0.421      | 0.421       | 9.1 of 10     |
| Random tactics                    | 0.539       | 0.510      | 0.569       | 8.3 of 10     |
| Learner, no prior                 | 0.573       | 0.539      | 0.607       | 7.4 of 10     |
| **Learner with prior (the game)** | **0.583**   | **0.549**  | **0.617**   | **7.6 of 10** |

| Difference in reward           | Mean   | 95% interval (bootstrap over pilots) |
| ------------------------------ | ------ | ------------------------------------ |
| Game − never adapts            | +0.162 | 0.136 to 0.187                       |
| Game − random                  | +0.043 | 0.024 to 0.065                       |
| Learner without prior − random | +0.034 | 0.012 to 0.054                       |
| Game − learner without prior   | +0.010 | −0.008 to 0.030                      |

**What this shows**

- Learning brings the fight closer to the intended pressure than random or fixed tactics do.
- The gain over random is real but **small**. Much of the improvement over a fixed tumor comes from having tactics and the feedback rule at all.
- The prior makes **no measurable difference** over starting blank.
- The prior was trained when the game had three levels. Two of the five test levels are new to it. In an earlier test on three levels the gain over random was larger (0.117).

**What this does not show**

- Pilots were scripts. Nobody has tested whether people find the game more fun with it.
- The reward is a definition made for this game of a fair fight.
- It is fiction. It says nothing about how real tumors respond to treatment.

## AI used to build the game

CELL ZERO is an individual project by **Rawan Helal Alosaimi**, Solo Developer & Medical Physics Student, Princess Nourah University. There is one participant. The AI assistant was **Claude Code**.

**Rawan Helal Alosaimi: direction and decisions**

- _Concept._ A shooter where the smartest radiation strategy wins, not the strongest beam. The name and the tagline.
- _Scientific direction._ Photon, electron, proton and carbon as four weapons with different strengths. Seeing the dose before firing. The power values of the proton weapon. The limits: power is invented and never written as Gy, upgrades never change LET or RBE, patients are invented, nothing is called clinically validated.
- _Game design decisions._ Three modes and no others, required weapon power, credits only from playing, no loot boxes, a learning tumor, touch controls, the visual reference. An early version was rejected and redirected, and AI voices were removed.
- _Review._ Setting the order of work, looking at builds, approving or rejecting phases.

**Claude Code: AI-assisted development**

- All program code: game, rules, server, tests and tools.
- Graphics, music and effects, written as code.
- Detailed proposals inside the decisions above: enemies, bosses, level rules, prices and balance.
- Literature search, the simplified equations and first drafts of the medical texts. They wait for Rawan's own check: [list](SCIENTIFIC_VALIDATION.md#please-check).
- These documents, the slides and the trailer.

Ways of working that kept the AI honest:

- Rules checked by tests: the preview must equal the shot, no upgrade may change LET or RBE, no forbidden claim about oxygen.
- Scripted pilots fly every mission to check that it can be won and that careless play loses.
- Reports say what was not tested. Failed tests are listed.

No image, voice, music or video generator was used. All graphics and sound come from code.
