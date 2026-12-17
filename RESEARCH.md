# Research and plan

Date: 17 December 2026

## 1. Reference game

Source: <https://play.google.com/store/apps/details?id=com.mariaxcodexpert.easyclickcounter&hl=en>

- Title on the store: "Zig Zag Rush: Zig Zag Run Game" by mariaxcode. Arcade, contains ads, 100+ downloads, 5.0 from 9 reviews.
- Core loop: tap to switch direction, stay on the track, speed rises, perfect turns in a row earn bonus gems.
- Extras it lists: many zones (moving blocks, vanishing floor, fog), three worlds, 15 balls and 5 trails, boosts, daily challenge, leaderboards, path editor, revive and checkpoints, rewarded video ads.

What I take from it: only the genre and the general idea of zones, gems and perfect turns, which are common to the whole genre.
What I do not take: its name, zone names, world names, art, music, text, levels or branding. The new game has its own name, palette, obstacles, sounds and copy.

## 2. Genre research: what players complain about

Sources: App Store review pages for the best-known zig-zag game and similar titles (web search summary).

| Complaint | What this game does about it |
|---|---|
| Ads interrupt a run, or load mid-run and cause an instant fail | No third-party ads. YouTube SDK ads only: an optional rewarded revive, and an interstitial between runs at most once every three runs. Never during a run. |
| "I keep falling", feels unfair | Small edge forgiveness, speed rises on a curve with a cap, first tap starts the run so nobody dies on load. |
| Colour changes make the floor hard to see | Each zone keeps strong contrast between tile tops and background. Zone colours change on new tiles only. |
| Dying right after returning to the game | Resume from pause waits for a tap before the ball moves again. |

## 3. YouTube Playables requirements (official docs, read today)

Pages read: integration, stability and design requirements, SDK reference, getting started, test suite guide, developer portal guide, overview.

### SDK
- Script tag: `<script src="https://www.youtube.com/game_api/v1"></script>`, loaded in `index.html` before any game code.
- MUST: `ytgame.game.firstFrameReady()` then `ytgame.game.gameReady()` (only once the game is interactable).
- MUST: `ytgame.game.loadData()` awaited before any `saveData()`. Save data is one string, under 3 MiB (should be under 500 KiB). No other save mechanism inside Playables.
- MUST: `ytgame.system.onPause` and `onResume`. Everything stops on pause: loop, audio, rendering. The Page Visibility API must not be used.
- MUST: `ytgame.system.onAudioEnabledChange`, and `isAudioEnabled()` for the initial state. When YouTube mutes, no audio at all.
- Optional: `ytgame.engagement.sendScore({ value })`. If used, it must agree with the saved best score.

### Limits
- Initial bundle under 30 MiB (should be under 15 MiB). Each file under 30 MiB (should be under 512 KiB). Total under 250 MiB. At most 8000 files.
- Should be interactive in under 5 seconds. Peak JS heap under 512 MB.
- File names: letters, digits, `_`, `-`, `.` only. Relative paths only. `index.html` in the ZIP root.
- Content Security Policy: scripts only from the bundle itself and the SDK URL. So Three.js is bundled locally, with no CDN and no inline scripts.

### Design
- Playable in every aspect ratio from 9:32 to 32:9. No orientation lock. State survives a resize.
- Touch and mouse for everything. Keyboard recommended.
- Should not show an overall mute button (YouTube has its own). Separate "Sound FX" and "Music" toggles are allowed.
- No links to external sites, no exit button, no share prompts, no icons that imitate YouTube's own controls.
- Esc should close modals, and the game must not call `preventDefault()` on Esc.

### Conflict with the brief
The brief asks for a mute control. The rules discourage a single overall mute button, so the game has two toggles instead: Sound FX and Music. Turning both off is the same as mute, and YouTube's own mute always wins.

### Test suite
- <https://developers.google.com/youtube/gaming/playables/test_suite>
- Takes a game URL (for example a localhost server). No portal access needed.
- MUST checks: SDK loaded before game code, initial bundle under 30 MiB, `firstFrameReady` before `gameReady`, `gameReady` called, cloud save under 3 MiB.
- SHOULD checks: `gameReady` within 5 seconds, `sendScore` called with an integer.

## 4. Channel and Developer Portal access

- Claude in Chrome was not connected during this session, so the check was done in the app's built-in browser, which was signed in to a Google account.
- <https://www.youtube.com/playables_portal> showed: "Unauthorized. Your channel is not authorized to use the Playables Developer Portal." with a link to the waitlist.
- The portal is in private preview and by invitation only.
- Interest form (waitlist): <https://docs.google.com/forms/d/e/1FAIpQLSdvdQ0lgIq2369aemj1O6w8R8FwGn9O5ARRGODDDUbVINCRJQ/viewform>

Result: no portal access, so the deploy path is ZIP + GitHub Pages demo + interest form.

## 5. Game plan: "Zig Zag Ball: Prism Drift"

- Isometric 3D track of floating blocks, built with Three.js (orthographic camera).
- One tap flips the ball between two directions. Leaving the track ends the run. Speed rises on a capped curve.
- Score: 1 per turn. A turn close to the tile centre is a perfect turn and adds a streak bonus (up to +5). Every fifth perfect in a row gives 3 gems.
- Gems on the track. Gems buy 4 extra balls: Ember, Mint, Cobalt, Aurum (Pearl is free).
- Three zones, 60 tiles each, repeating with higher intensity:
  1. Sunrise Mesa: plain track.
  2. Glacier Works: narrow bridges that punish sloppy turns, and launch pads that hop a gap.
  3. Night Circuit: phantom tiles that shrink to studs as you approach, mixed with the earlier obstacles.
- Screens: loading, start (with ball picker), pause, game over. Best score and gems saved.
- Sound: all synthesised with Web Audio (no audio files). Sound FX and Music toggles.
- Input: touch, mouse, keyboard (Space, Enter or arrows to turn, P or Esc to pause).
- Performance: instanced tiles, no shadow maps, capped pixel ratio that drops further if frames get slow.
- Playables SDK wrapper with a localStorage fallback when running outside YouTube (the GitHub Pages demo).

## 6. Steps

1. Build the game in `game/`.
2. Test in the browser at phone and desktop sizes, both orientations, and check the console.
3. Run the Playables test suite against the local server.
4. Package `zig-zag-ball-playable.zip`.
5. Ask before: publishing to GitHub Pages, submitting the interest form.

## 7. Name choice from YouTube search data

Source: YouTube's own search suggestions (what people type into YouTube search), fetched 17 December 2026.

| Typed | Top game-related suggestions |
|---|---|
| zigzag game | zig zag game, zig zag gameplay, zig zag game high score |
| zig zag ball | zig zag ball game, zig zag ball, zig zag ball rolling game, zig zag ball race |
| zig zag r | zig zag race, zig zag race game, zig zag run game, zig zag running game |
| rolling ball | rolling ball game, rolling ball obstacle game |
| playables ball | playables ball, youtube playables ball, youtube playables ball game |

- "zig zag" alone is mostly sewing and design searches, so the name needs "ball" or "game" next to it.
- "zig zag ball game" and "youtube playables ball game" are both real suggestions, so "Zig Zag Ball" matches two search paths at once.
- Chosen title: **Zig Zag Ball: Prism Drift**. The first part is the exact search phrase. The second part keeps the title distinct from existing games such as ZigZag and Zig Zag Rush.
- Suggested description keywords: zig zag ball game, rolling ball, ball run, one tap, endless.
- No name can guarantee first place. Ranking on Playables also depends on plays, session length and how many players come back.

## 8. Changes after first review

- Track reworked from separate cubes to one continuous dark road with a glowing edge line, in the same style direction as the reference: gradient sky, crystal spires in the background.
- Colours, zone names, scenery, UI and sounds remain this game's own. The reference's artwork is not reproduced.

## 9. Test results

- Played through 1500 tiles with a scripted player in a test build: all three zones and every obstacle are passable.
- Checked at 375x812, 812x375, 300x1000, 1280x360 and 1280x800. Resizing mid-run keeps the run going.
- Start, pause, resume, game over, best score save, ball unlock, keyboard, mouse: working. Console: no game errors.
- Release build: 571 KiB in total, 4 files. No test hooks in it.
- Official Playables test suite, run against the GitHub Pages demo: MUST 6 of 6 passed (SDK loaded first, initial bundle 146 KiB, firstFrameReady before gameReady, gameReady called, save data 70 bytes, JS heap about 5 MiB). SHOULD 2 of 2 passed (gameReady in 0.5 seconds, sendScore with an integer).
- Ads (rewarded revive, interstitial between runs) could not be tested with real ads, because that needs the game to run inside YouTube. The revive logic itself was tested 6 times in a test build.
- Live demo: <https://adeebibrahim01.github.io/zig-zag-ball/>
