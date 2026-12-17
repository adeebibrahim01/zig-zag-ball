# Playables portal: upload kit

Everything needed to upload the game once the channel gets Playables Developer Portal access.
Status on 2026-12-17: the portal still shows "Unauthorized" for the channel. The interest form was submitted the same day.

## 1. Files to upload

| What | File |
|---|---|
| Game bundle | `zig-zag-ball-playable.zip` (entry point: `index.html`) |
| Thumbnail 16:9 | `thumbnails/thumb-16x9.png` (1280 x 720) |
| Thumbnail 4:3 | `thumbnails/thumb-4x3.png` (1024 x 768) |
| Thumbnail 1:1 | `thumbnails/thumb-1x1.png` (1024 x 1024) |
| Thumbnail 3:4 | `thumbnails/thumb-3x4.png` (768 x 1024) |
| Thumbnail 9:16 | `thumbnails/thumb-9x16.png` (720 x 1280) |

The public docs do not list the exact thumbnail ratios or pixel sizes; they only say "a thumbnail in each aspect ratio". The portal shows the real list. If it asks for a ratio or size not here, the images can be made again from the game (see section 6).

The thumbnails are clean game scenes with no text, logo or branding, as the rules require.

## 2. Details step: text to paste

**Title**

    Zig Zag Ball: Prism Drift

**Description**

    Tap once to turn. Stay on the glowing track as it zigs and zags through the sky, and see how far you can roll.

    The ball speeds up the longer you last. Turn right at the corner for a perfect-turn streak, pick up gems, and unlock ten different balls. The track never repeats: it climbs, drops and changes shape through five zones, with narrow bridges, launch pads and phantom tiles along the way.

    Grab a shield, double gems or slow motion on the track. Come back for the daily challenge, missions and a daily reward.

    One-tap controls with touch, mouse or keyboard. Plays in portrait and landscape.

**Short description (if the portal asks for one)**

    One tap to turn. Stay on the glowing zig zag track and roll as far as you can.

**Genre:** Arcade (if not offered: Action or Casual)

**Language of title and description:** English. The game text is English only, which the rules allow.

**Ads:** leave interstitial and rewarded ON. The game calls both through the Playables SDK.

**Accessibility tags:** only pick tags that are true. True for this game: playable with one button or one tap; no timed text to read; separate Sound FX and Music toggles. It has no colour-blind mode and no screen-reader support, so do not pick those.

## 3. Test step

Use the preview link or QR code from the portal and check on desktop web, mobile web, and the YouTube app on Android and iOS:

1. The game loads and the menu appears.
2. A run starts, the ball turns on tap, and falling ends the run.
3. The YouTube mute button silences the game.
4. Leaving and returning pauses and resumes the game.
5. Best score and gems are still there after closing and reopening.
6. On the YouTube mobile app: after a fall with a score of 5 or more, "Watch ad to continue" shows. Watching the ad continues the run; skipping it does not.
7. On the YouTube mobile app: an ad may show after "Play again" on every third run, never during a run.

Steps 6 and 7 have never been tested with real ads, because ads only run inside YouTube. Test them here first.

## 4. Age rating step (IARC questionnaire)

Honest answers for this game:

| Question area | Answer |
|---|---|
| Violence, blood, fear | None |
| Sexual content, nudity | None |
| Language | None |
| Drugs, alcohol, tobacco | None |
| Gambling, simulated gambling | None |
| Users can talk or share content with each other | No |
| Shares the user's location | No |
| Digital purchases | No |
| Contains ads | Yes (YouTube ads only) |
| Collects personal data | No. Only score, gems, unlocked balls and sound settings are saved, through YouTube's cloud save |

The questionnaire also asks for a contact email, which is shared with IARC and the rating authorities.

## 5. Review and publish step

Tick the compliance confirmation only after the Test step passes, then "Submit for review". The listing cannot be edited while in review. Any later change, including text or thumbnails, needs a new review.

Rules already checked against the game:

- SDK is the first script; `firstFrameReady` then `gameReady`; test suite 6 of 6 MUST and 2 of 2 SHOULD.
- Pause, resume and mute go through the SDK. No Page Visibility API, no `navigator.language`.
- No external links, no exit button, no share prompts, no overall mute button.
- Interstitial ads only after a game over, between screens, at most every third run.
- Rewarded ad is opt-in behind a clearly labelled button, "Play again" is always available, and the reward is only given when the SDK says it was earned.
- No third-party ads or payments.

## 6. Earning

Ads only pay once the channel is in Playables monetization:

- 500 subscribers and 100,000 play hours across published Playables in the last 365 days (channels already in the YouTube Partner Program skip the play-hours rule), and at least one live Playable.
- An active AdSense account, and age 18 or over.
- Share: 55% of net ad revenue. Paid through AdSense after the balance reaches 100 USD.
- No application is needed; YouTube adds eligible channels itself.

## 7. Making the thumbnails again

    node build.mjs --dev
    node serve.mjs --shots

Open `http://localhost:8080/`, start a run, then in the browser console:

    __pd.shot('thumb-16x9', 1280, 720, 1.25)

The image is saved to `thumbnails/`. Run `node build.mjs` afterwards so `dist/` is the release build again.
