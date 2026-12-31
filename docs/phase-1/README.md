# Phase 1 report: Dose Vision and controls

30 December 2026. Playable in the current build. The next phase waits for approval.

| | |
|---|---|
| ![Photon](photon.jpg) | ![Electron](electron.jpg) |
| **Photon, HELIOS.** Goes through everything and fades. Healthy tissue is in the way, so it suggests BRAGG | **Electron, ARC.** Full strength nearby, then stops |
| ![Proton](proton.jpg) | ![Carbon](carbon.jpg) |
| **Proton, BRAGG.** Gentle on the way in, peak at the target, nothing behind | **Carbon, HADRON.** Sharper peak and a small tail |

## Dose Vision

- Press **E** or tap the **scope button**. It lasts 6 seconds, then recharges for 12. A second press closes it early.
- The beam's path appears in the world. Color and width show where it leaves its energy.
- Violet rings mark tumor that would be hit, amber rings mark healthy cells, with the predicted loss for each.
- The panel shows the beam's curve, the targets along it, the total effect, where the beam stops, and a gentler weapon if there is one.
- Time runs at three quarters speed. Flying and firing go on as normal.
- For BRAGG and HADRON the peak can be moved by hand: wheel on a computer, optional + and − buttons on a phone.

**The preview and the shot are the same calculation.** The old firing code was split into *work out the shot* and *apply it*, and Dose Vision draws the first part. It is a game readout, not dosimetry: see [the science notes](../SCIENTIFIC_VALIDATION.md#dose-vision-a-game-readout-not-dosimetry).

## Controls

| ![Phone layout](phone.jpg) | ![Dose Vision on a phone](phone-vision.jpg) |
|---|---|

- Left thumb flies, right thumb drags to aim, and **only the radiation button fires**. Automatic fire is gone.
- The reticle stays in the center, and the camera swings around the ship.
- FIRE shows the cooldown, and the charge for HADRON. It can be dragged to aim while firing.
- One weapon button, one Dose Vision button, one pause button. Burst is a double tap on the joystick.
- Settings: camera and joystick sensitivity, aim assist, vibration, left-handed layout, button size and opacity, beam depth buttons.
- Mouse and keyboard work as before, with **E** added.

The in-flight display now follows the reference image: orders at the top left, clock in the middle, hull, dose and energy at the bottom.

## Tests

All run on this build, 30 December 2026.

| Check | Result |
|---|---|
| Rules, beams, saves, sign-in | 105 of 105 pass |
| Game in the browser: mouse, keyboard, menus, victory, defeat | 18 of 18 pass |
| Touch, with real multi-finger events | 12 of 12 pass |
| 30 scripted runs compared with the previous build | Identical, so mouse and keyboard balance did not change |

The touch tests cover moving, aiming and firing together, changing weapon in combat, Dose Vision while moving, releasing FIRE, no radiation without FIRE, no scrolling or zooming, six screen sizes, one whole mission won and one lost.

One mouse test failed once when the test machine was overloaded and drew about 3 frames a second. The browser tests now draw at a lower resolution, and it passes. The rules and the controls are the same at that resolution.

## Known limits

- **Not tried on a real phone.** All touch tests ran in a desktop browser that imitates one. Comfort, heat, speed and vibration are unknown.
- **Speed on a real graphics chip is not measured.** The test machine has none. There, the new build ran at 3.1 frames a second against 3.5 for the previous one, and Dose Vision made no measurable difference.
- Safari and Firefox were not tested. iPhones do not offer vibration to web pages.
- The sounds were not checked by ear.
- The view turns about 40 degrees to each side and 27 up or down, not all the way round. Tumors always come from ahead.
- HADRON's preview shows the shot as if it landed now. While it charges, targets move.
- The boss shows its predicted damage in the panel only, not on its body.
- Held upright, the phone works but the thumbs cover more of the view.
- The menus keep their old look. The lobby is a later phase.
- Runs recorded by the previous build can't be verified by this one, because the recording format changed. No server was online, so no scores are lost.
