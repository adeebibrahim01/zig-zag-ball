# Zig Zag Ball: Prism Drift

A one-tap zig-zag endless ball game built with Three.js for YouTube Playables.

- Tap, click or press Space to change direction. Stay on the track.
- Gems, perfect-turn streaks, three zones with their own obstacles, five balls.
- All sound is synthesised in the browser. No ads, no payments, no tracking.

## Build

```
npm install
npm run build     # release build into dist/
npm run serve     # http://localhost:8080 with a strict Content-Security-Policy
```

`docs/` holds the built game for the GitHub Pages demo. The Playables upload is a ZIP of the files in `dist/`.

Three.js is used under the MIT License.
