# Scientific validation

31 December 2026. Scientific direction: Rawan Helal Alosaimi. The equations and texts were drafted with Claude and still wait for a human check.

**CELL ZERO is a game. Nothing in it has been clinically or experimentally validated, and nothing in it may be used to plan or judge a treatment.** The beam shapes follow established physics in a simplified form. Damage, health, distance, dose budget and weapon power are invented numbers. They are never Gy, MeV or particle counts.

## Status at a glance

| Topic | In the game | Status |
|---|---|---|
| Photon depth dose, with dose beyond the target | Build-up, then exponential fall. Goes through everything in line | Simplified |
| Electron finite range | Flat, then a fall to zero at the end of range | Simplified |
| Proton Bragg peak | Low entrance dose, peak, almost nothing beyond | Simplified, peak widened |
| Carbon peak and fragmentation tail | Sharper peak, 15% tail for a short distance beyond | Simplified |
| Range uncertainty | A margin drawn at the end of range in Dose Vision | Simplified. Shown only: it does not change where the shot lands |
| Energy matched to depth | Reach is converted to a share of energy with the Bragg–Kleeman rule | Simplified |
| RBE | Proton 1.1. Carbon varies along its range | Simplified |
| LET | Explained in the Codex. It acts through RBE and the oxygen effect | Not calculated as its own quantity |
| Oxygen effect | One factor for each particle against dark (hypoxic) tumor | Simplified |
| Tissue density | One value for a whole level. Bone is 1.3 | Simplified. Mixed tissue along one path is in the code but unused |
| Tumor motion | Breathing in Lung, swinging boss in Liver | Game version |
| Organs at risk | Healthy cells lose health where the beam deposits energy | Game version |
| Spread-out Bragg peak | Codex text says one peak does not cover a whole tumor | Not simulated |
| Scatter, neutrons, straggling, beam spectra, fractionation | | **Not included** |

## Equations

`d` is depth and `R` the chosen range, both in model units without a physical unit. Dose is relative, and 1 is the maximum of that beam. Code: `src/sim/beamModel.ts`, `src/sim/beam.ts`.

| Quantity | Equation |
|---|---|
| Photon dose | `0.4 + 0.2 d` for d < 3, then `exp(−0.022 (d − 3))` |
| Electron dose | `0.92` up to `0.65 R`, then linear to 0 at `R` |
| Proton dose | `0.28 + 0.72 exp(−((d − R)/1.7)²)`, 0 beyond `R + 2` |
| Carbon dose | `0.30 + 0.70 exp(−((d − R)/1.35)²)` up to `R + 1.6`, then 0.15 up to `R + 10` |
| Carbon RBE | `1.2 + 1.6 exp(−((d − R)/3)²)`, 1.5 in the tail |
| Proton RBE | 1.1 |
| Oxygen enhancement ratio | 2.5 for photon, electron and proton. 1.7 for carbon |
| Depth | `d = 0.45 × density × distance` |
| Range margin | `± (3.5% of the range + 0.3)` |
| Energy share | `(R / R_max)^(1/1.77)` |

With a nominal 1 unit = 0.5 cm of water, the photon curve peaks at 1.5 cm. The game never shows centimeters. Peaks are much wider than real ones so that a person can hit a target by hand.

## What the sources support

| Claim | Source | Fit |
|---|---|---|
| Proton range margins near 3.5% plus about 1 mm are used in practice. A review estimates 2.7% to 4.6% depending on the method | [PMC4136435](https://pmc.ncbi.nlm.nih.gov/articles/PMC4136435), [PMC3590005](https://pmc.ncbi.nlm.nih.gov/articles/PMC3590005) | The 3.5% is taken from there. The fixed 0.3 is chosen for visibility |
| Bragg–Kleeman rule, exponent about 1.77 | [arXiv 1704.08854](https://arxiv.org/pdf/1704.08854), [arXiv 1008.3645](https://arxiv.org/pdf/1008.3645) | Exponent used directly. The energy percentage has no unit |
| Proton RBE of 1.1 is the clinical convention, although RBE rises with LET near the end of range | [AAPM TG-256](https://pmc.ncbi.nlm.nih.gov/articles/PMC9559855) | The game uses the convention only |
| Carbon RBE of about 2 to 3 in the treated region | [Review, 2023](https://link.springer.com/10.1007/s00066-023-02158-7) | 2.8 is an illustrative pick |
| The oxygen effect gets smaller as LET rises | [PMC10526811](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10526811/), [PMC3534272](https://pmc.ncbi.nlm.nih.gov/articles/PMC3534272) | **The game is too kind to carbon.** The second source puts the advantage of clinical carbon over protons at only 1% to 15% at intermediate oxygen levels. The game's 1.7 against 2.5 suits high LET and severe hypoxia |

Claude found these sources and read them as abstracts, excerpts and search extracts, not as full papers. Check the original before quoting one.

## Medical briefings

Every patient is invented. Game levels are not cancer stages or grades. No mission says that a stage needs a certain radiation type or power, and each briefing names the main treatments besides radiation.

| Mission | Scenario | Sources |
|---|---|---|
| Skin | Early squamous cell carcinoma | [NCI](https://www.cancer.gov/types/skin/patient/skin-treatment-pdq) |
| Lung | Stage I non-small cell lung cancer, not operable | [NCI, patients](https://www.cancer.gov/types/lung/patient/non-small-cell-lung-treatment-pdq), [NCI, professionals](https://www.cancer.gov/types/lung/hp/non-small-cell-lung-treatment-pdq) |
| Brain | Glioblastoma, grade 4 | [NCI](https://www.cancer.gov/types/brain/hp/adult-brain-treatment-pdq), [ACS](https://www.cancer.org/cancer/types/glioblastoma.html) |
| Liver | Hepatocellular carcinoma | [NCI](https://www.cancer.gov/types/liver/hp/adult-liver-treatment-pdq) |
| Bone | Chordoma of the sacrum | [PMC4016619](https://pmc.ncbi.nlm.nih.gov/articles/PMC4016619), [Radiation Oncology 2020](https://ro-journal.biomedcentral.com/counter/pdf/10.1186/s13014-020-01647-8.pdf) |
| Squad: Pancreas | Borderline resectable adenocarcinoma | [NCI](https://www.cancer.gov/types/pancreatic/patient/pancreatic-treatment-pdq), [ACS](https://www.cancer.org/cancer/types/pancreatic-cancer/causes-risks-prevention/risk-factors.html) |

**Not confirmed from these sources:** that electron beams are an option for skin cancer. It is well-known practice, but the page above does not say it. Please supply a reference.

Texts for levels 6 to 8 are in the code but the levels cannot be opened, and those texts have not been checked against sources.

## Invented for the game

- The ship, its burst, slowed time, Overcharge, and beams fired from inside the body.
- Tumor creatures and bosses. Clots, walls that grow back, seeds that escape and twin cores are drama, not descriptions of a disease.
- **Radiation Power (RPS).** It opens missions and raises damage. It is not dose, energy or intensity. Upgrades change delivered power, side spray and shot cost. They never change LET, RBE or the oxygen effect.
- **Dose budget.** It stands for a real idea, that radiation should not be spent carelessly. Its units are invented.
- `coreBreaker` in `src/sim/weapons.ts`: extra strength of HADRON against dark cores, on top of the oxygen model.
- Healthy cells take 60% of the damage, so that a careless shot is forgivable.
- Crossfire bonus in Squad: inspired by beams from several directions meeting in a target. The bonus itself is invented.
- The Adaptive Tumor AI. It adapts to a player. It is not a model of tumor evolution.

## Dose Vision

The preview and the shot are one function (`trace`), and tests compare them for all four beams in all five levels. It is a readout of the game, **not a dose calculation**.

- Percentages are health points of game creatures. Distances are game distances.
- Green, yellow and red come from game rules: how much tumor is covered, how much healthy tissue is hit, and whether the range margin reaches something that must be spared.
- "Coverage" is the share of the target's own depth that gets at least half of the beam's full effect. It is one line through one creature, not a clinical coverage value.
- HADRON needs time to charge. The preview shows the shot as if it landed now, so moving targets may have moved.

## Corrected during development

- "Oxygen makes every beam stronger" was wrong and is gone. The pickup is fictional ship energy.
- Protons were slightly better than photons against hypoxic cells for no reason. They are now equal.
- Carbon damage is now physical dose times a separate biological factor, not one hand-drawn curve.

## Please check

1. Is 1.7 a fair oxygen ratio for carbon in a game, given the source above?
2. Is 2.8 a fair peak RBE, and 15% a fair tail, for illustration?
3. Is any weapon line misleading? "Passes gently, bursts inside the target" (BRAGG) is the strongest claim.
4. Can you supply references for the 1.5 cm photon maximum at 6 MV and for electron beams in skin cancer?
