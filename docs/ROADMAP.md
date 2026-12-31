# CELL ZERO roadmap

Updated 31 December 2026. Deadline: **1 February 2027, 01:59 in Riyadh.**

## Where things stand

| Part | Status |
|---|---|
| Solo Campaign: Skin, Lung, Brain, Liver, Bone | **Implemented** |
| Lobby, Radiation Lab, weapon power, CELL Credits, ships, achievements, Codex | **Implemented** |
| Dose Vision with green, yellow and red | **Implemented** |
| Adaptive Tumor AI | **Implemented and measured** with scripted pilots, not with people |
| Medical briefings | **Implemented** for every playable mission. Waiting for review |
| Radiation Duel, matchmaking, ratings, weekly championship | **Implemented, tested on one machine.** Pending: hosting and two real devices |
| Squad Campaign: one mission | **Implemented, tested on one machine.** Pending: hosting and real devices |
| Guests, friends, invitations, leaderboards | **Implemented, tested on one machine.** Pending: hosting |
| Google sign-in | **Implemented, never tried with Google.** Needs a client ID |
| Levels 6 to 8 | **Planned.** Shown as *In development* and cannot be opened |
| Voice chat | **Not implemented**, on purpose. See [architecture](TECHNICAL_ARCHITECTURE.md#limits-and-decisions) |

The game shows no button for something that does not work.

## Next

1. Play this build on real phones ([checklist](PLAYTEST.md)).
2. Cloudflare hosting ([steps](HOSTING.md)).
3. Duel and Squad on real devices. Fix what that finds.
4. Medical and physics review of [the briefings and equations](SCIENTIFIC_VALIDATION.md#please-check).
5. Only then more content: level 6, a second squad mission.

## Rules

- Exactly three modes. No real money, loot boxes or gambling. No paid service without approval.
- Ranked play gives everybody the same equipment and switches the learning tumor off.
- Working and polished comes before more content.

---

# Plan of 31 December (kept for reference)

The sections below are the plan as it was approved before the work was done. Where they differ from the table above, the table is right.

## Decisions

- Exactly three modes: **Solo Campaign, Squad Campaign, Radiation Duel**. No standalone Survival.
- The Physics Championship is the ranking system of these modes, not a fourth mode.
- Guest and Google sign-in only. No Apple, no real-money store, no loot boxes, no gambling mechanics.
- ElevenLabs stays removed. **NOVA** gives hints by text and sounds made in code.
- No paid services without approval.
- Everything that works today is kept: weapon names, controls, places and bosses.
- *Easy to learn, hard to master.* Nobody needs to know medicine or physics to play.

## Order of work

Hours are Claude's estimated working time, tests included. The dates leave room to play each build.

| Phase | Contents | Hours | Target |
|---|---|---|---|
| **1. Dose Vision and controls** | Done. Real-phone test pending | done | 30 Dec |
| **2. Radiation Duel** | One arena, private invites, live opponent, results from the server, rematch, reconnecting | built | 31 Dec, then the two-device test |
| **3. Lobby, Radiation Lab and loadout** | Hangar, three mode cards, CELL Credits, buying and upgrading weapons, **mandatory weapon power**, unlock celebrations, NOVA messages | 3 to 4 | 9 Jan |
| **4. Science and medical briefings** | `SCIENTIFIC_VALIDATION.md`, better beam models, briefings for Skin, Lung and Brain, tutorials, Medical Codex | 2 to 3 | 13 Jan |
| **5. Squad mission** | Several ships in one world, one mission with its own boss, rescue, team results, weapon power rules | 3 to 4 | 18 Jan |
| **6. Adaptive Tumor AI** | Real machine learning on the player's device, missions test-flown before they are offered | 1 to 1.5 | 21 Jan |
| **7. Accounts and Championship** | Google sign-in, friends, ranks and tables for each mode, server-checked credits | 2 | 24 Jan |
| **8. Voice chat** | Only if Squad and Duel are stable on real devices | 1 to 1.5 | 26 Jan |
| **9. Polish** | Speed on real phones, graphics, sound, balance. More arenas or levels only if time is left | 2 to 3 | 29 Jan |
| **10. Submission** | PDF, video, README, final checks | 1 | 31 Jan |

Each phase stops for approval.

**Decision date for Squad: 18 January.** If two real phones cannot finish the mission together by then, Squad becomes a smaller two-player mission, or its card says *In development*.

**Cut first if time is short:** voice chat, extra levels, random matchmaking, the practice area in the Lab, friends list. One polished experience in each mode comes before all of these.

## Phase 2: Radiation Duel

Two players fight the same tumor in separate, identical worlds. They never shoot each other.

- One arena, private invitation link, rematch, reconnecting.
- Same seed, same dose budget, same standard ship and weapon power. Campaign upgrades and adaptation never apply.
- The server plays both runs itself from the button presses, so it calculates both scores.
- Live opponent score, then side-by-side results.
- Score: tumor destroyed 35%, healthy tissue 35%, dose efficiency 15%, accuracy 10%, time 5%. It is tested with scripted pilots of different styles before anyone calls it balanced.
- Critical damage to healthy tissue is a failure.
- A practice match against a clearly labelled scripted pilot, for people without a second player.
- **Not called complete until two real devices finish a match.**

## Phase 3: the progression loop

**Play → win → earn → buy or upgrade → meet the next requirement → harder mission.** This is a core rule of Solo and Squad.

### Three separate values

| Value | Meaning | Earned by |
|---|---|---|
| **XP** | Overall progress | Playing and winning |
| **CELL Credits** | Virtual currency for weapons and upgrades. Cannot be bought | Missions, bosses, better scores, stars, Squad and Duel wins, challenges, achievements |
| **Rank** | Competitive skill | Ranked results only |

### Radiation Power Score (RPS)

Each weapon has five levels and a power score. **RPS is a fictional equipment rating.** It is not Gy, MeV, a particle count or a prescription.

| Weapon level | HELIOS (photon) | ARC (electron) | BRAGG (proton) | HADRON (carbon) |
|---|---|---|---|---|
| 1 | 1,000 | 1,500 | 2,000 | 2,500 |
| 2 | 2,000 | 2,800 | 3,500 | 4,000 |
| 3 | 3,500 | 4,200 | 5,000 | 5,500 |
| 4 | 6,000 | 6,500 | 7,500 | 7,800 |
| 5 | 10,000 | 10,000 | 10,000 | 10,000 |

All families end at the same power, so carbon is not simply the best. **BRAGG's numbers come from Rawan Helal Alosaimi. The other numbers and all prices are first guesses, to be balanced by playing.**

- **A mission needs a certain weapon at a certain power.** Winning the previous mission or having enough XP never bypasses this. Example: a mission that needs BRAGG 5,000 stays locked at 3,500.
- **First mission:** needs only what a new player already has, so nobody starts locked out.
- **Replays pay**, less each time for the same result and more for a better one. Target: no more than two or three replays before a new mission opens, measured with scripted pilots.
- **What an upgrade improves:** targeting, beam shaping, energy control, delivery capacity and efficiency. **Never** LET or RBE.
- **Existing saves:** missions already completed stay completed and playable. New missions follow the new rule.
- **Weapons found in missions today** (ARC, BRAGG, HADRON) have to be fitted into the shop without making the first run worse. Proposal: finding a weapon unlocks its purchase and gives level 1 for free.

### Protection against cheating

Credits come from a list of rewards, each with an ID, so the same reward cannot be paid twice. **On a single device a save file can always be edited.** Until accounts exist, credits are protected against accidents, not determined cheating. From Phase 7 the server checks the runs and keeps the balance. Ranked play ignores upgrades, so an edited save gives no competitive advantage.

### Radiation Lab

Four original emitters and accelerator modules mounted on the ship. No realistic firearms.

- Each has its own 3D model, beam color, firing animation and sound, and changes visibly as it is upgraded.
- Shows current and next power, price, credits, comparison, locked and owned equipment, and primary and secondary slots.
- Practice area if there is time.

**On every locked mission:** needed radiation type, needed power, current power, missing power, upgrade cost, credits, and a button to the Lab. The player always sees why it is locked and what to do.

## Phase 4: science and medical briefings

### SCIENTIFIC_VALIDATION.md

References, assumptions, equations, units, simplifications, tests and limits. Models to improve where possible:

| Topic | Today | Goal |
|---|---|---|
| Photon attenuation and exit dose | Simplified curve | Compare with published depth-dose data |
| Electron range and falloff | Simplified curve | Range that depends on energy |
| Proton and carbon Bragg peaks | Widened peaks | Range that depends on energy, stated widening |
| Range uncertainty | None | Small shown margin at the end of the range |
| Carbon fragmentation tail | Fixed 15% tail | Referenced value |
| LET, RBE, oxygen effect | Constants | Referenced ranges, separate from game multipliers |
| Tissue density along the path | None in missions | Water-equivalent depth through simple layers, if it stays playable |

Only authoritative medical physics sources. Rawan reviews the result. Dose Vision and the real shot keep using one calculation. Earlier weapons stay useful in later missions.

### Mission requirements are fiction

They follow the fictional tumor: depth, shape, tissue density, nearby healthy tissue and organs at risk, motion, and biology. The game never says that a cancer stage needs a certain radiation type or power.

### Briefings

Short and visual, skippable once seen, with *Learn more* for the rest.

- Fictional patient, affected organ, cancer type, stage or grade **only where it is medically right**, severity, symptoms, risk factors, spread.
- Treatment options, and the honest role of radiation. It is not the main or only treatment for every cancer.
- Mission goals, healthy tissue to protect, difficulty, equipment and power needed, NOVA's advice.
- A game level is never called a stage or a grade.
- Skin, Lung and Brain keep their missions and bosses. **Cancer scenarios for levels 4 to 8 are reviewed by Rawan before any is built.**

### Beginners

Short interactive tutorials, simple symbols, recommended radiation type and starting energy, clear warnings when a beam cannot reach the target or when healthy tissue is at risk. Everything deeper goes into an optional **Medical Codex**.

## Phase 8: voice chat

- Squad lobby, Squad missions, optional in private duels.
- **Microphone off by default. Nothing is recorded.** Mute each player, speaking indicators, push-to-talk, permission handling, block and report.
- Voice goes directly between devices (WebRTC), introduced by the server that already exists. Some networks block direct connections and need a relay (TURN). Cloudflare's documentation lists free [STUN](https://developers.cloudflare.com/realtime/turn/faq/) and 1,000 GB of relay traffic a month. Whether it asks for a payment card is not confirmed, so this is checked before anything is built on it.
- It must never slow the game down. If it does, it is removed.

## The three modes

| | Solo Campaign | Squad Campaign | Radiation Duel |
|---|---|---|---|
| Players | 1 | 2 to 4 together | 1 against 1 |
| First playable goal | Levels 1 to 3, playable now | One co-op mission with its own boss | One arena |
| Equipment | Own weapons, **power required** | Own weapons, **power required** | Same standard equipment for both |
| Ends in | Victory or defeat, stars, credits | Team result, each player's share, credits | Side-by-side results, credits |
| Progress, ranks and tables | Its own | Its own | Its own |

Rank tiers: Bronze, Silver, Gold, Platinum, Diamond, Master, Legend.

## Free services

| Need | Choice | What was checked |
|---|---|---|
| Game page, rooms and score checking | Cloudflare Workers and Durable Objects, free plan | See [the multiplayer report](multiplayer/README.md) |
| Second copy of the solo game | GitHub Pages | Free for a public repository |
| Sign-in | Guest, and Google's own button checked by the server | Real Google sign-in needs a client ID |

## AI in the game, stated honestly

| Part | What it is |
|---|---|
| Player model that learns weapon habits, accuracy, movement, dose use and mistakes | Actual machine learning, small, on the player's device. *Planned* |
| Choosing the next challenge from how earlier ones went | Actual machine learning (a contextual bandit). *Planned* |
| Building the mission, and scripted pilots checking that it can be won | Ordinary rules and simulation. *Planned* |
| Dose Vision | A simulation, not AI |
| NOVA | Written messages chosen by rules, not AI |
| Enemies and bosses today | Scripted |

Adaptation is always off in ranked play, and it is described as fiction, not as real tumor evolution.

## Main risks

| Risk | Answer |
|---|---|
| Weapon power turns into grinding | Rewards are balanced with scripted pilots, and replaying a mission always pays something |
| Medical text is wrong or misleading | Authoritative sources, and Rawan reviews every briefing before it ships |
| This list is longer than the time left | The order above is also the order of importance. Working gameplay comes before the number of features |
| Three modes in 32 days | Every phase ends in a build that could be submitted |
| Never tested on a real phone | Try each build on a phone, starting with this one |
| Some networks block direct connections between phones in Squad | Fall back to passing messages through the server, which allows far fewer matches a day |
| Free limits reached during judging | Solo never needs the server. The other modes say clearly when the server is full |
| Sign-in holds personal data, and players may be minors | Keep only an ID and a chosen name, show a privacy note, allow deletion, keep guest play complete |

## What only the developer can do

1. **Test Phase 1 and a practice duel on a real phone.**
2. Done: the GitHub repository `CELL-ZERO`.
3. Create a free Cloudflare account and follow [the hosting steps](HOSTING.md). If it asks for a payment card, stop.
4. Play one duel between two real devices.
5. Before Phase 4: name who reviews the medical and physics text.
6. Before Phase 7: create a Google client ID.
