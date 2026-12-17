// Thin wrapper around the YouTube Playables SDK.
// Outside YouTube (local testing, GitHub Pages demo) the SDK is absent or a
// no-op, so saving falls back to localStorage there and nowhere else.

const yt = typeof ytgame !== 'undefined' ? ytgame : null;
export const inPlayables = !!(yt && yt.IN_PLAYABLES_ENV);

const LOCAL_KEY = 'prism-drift-save-v1';
let loadSettled = false;
let pendingSave = null;

function safe(fn) {
  try {
    return fn();
  } catch (e) {
    return undefined;
  }
}

export function firstFrameReady() {
  if (yt) safe(() => yt.game.firstFrameReady());
}

export function gameReady() {
  if (yt) safe(() => yt.game.gameReady());
}

export function logError() {
  if (yt && yt.health) safe(() => yt.health.logError());
}

export function logWarning() {
  if (yt && yt.health) safe(() => yt.health.logWarning());
}

function parse(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : null;
  } catch (e) {
    return null;
  }
}

// Resolves with the saved object or null. Never rejects.
// Saves are held back until this has settled, so a slow load can never be
// overwritten by an early save.
export function loadData() {
  let p;
  if (inPlayables) {
    p = Promise.resolve()
      .then(() => yt.game.loadData())
      .then(parse, () => {
        logWarning();
        return null;
      });
  } else {
    p = Promise.resolve(parse(safe(() => window.localStorage.getItem(LOCAL_KEY))));
  }
  return p.then((v) => {
    loadSettled = true;
    return v;
  });
}

function write(str) {
  if (inPlayables) {
    Promise.resolve()
      .then(() => yt.game.saveData(str))
      .catch(() => logWarning());
  } else {
    safe(() => window.localStorage.setItem(LOCAL_KEY, str));
  }
}

export function saveData(obj) {
  const str = JSON.stringify(obj);
  if (!loadSettled) {
    pendingSave = str;
    return;
  }
  write(str);
}

// Call once the loaded data has been merged into the game state.
export function flushPendingSave(obj) {
  if (pendingSave !== null) {
    pendingSave = null;
    write(JSON.stringify(obj));
  }
}

export function sendScore(value) {
  if (!inPlayables || !yt.engagement) return;
  const v = Math.max(0, Math.floor(value));
  Promise.resolve()
    .then(() => yt.engagement.sendScore({ value: v }))
    .catch(() => {});
}

export function isAudioEnabled() {
  if (!yt || !yt.system) return true;
  const v = safe(() => yt.system.isAudioEnabled());
  return v === undefined ? true : !!v;
}

export function onAudioEnabledChange(cb) {
  if (yt && yt.system) safe(() => yt.system.onAudioEnabledChange(cb));
}

export function onPause(cb) {
  if (yt && yt.system) safe(() => yt.system.onPause(cb));
}

export function onResume(cb) {
  if (yt && yt.system) safe(() => yt.system.onResume(cb));
}

// Ads go through YouTube's own SDK only. Outside Playables these do nothing.
export const adsAvailable = inPlayables && !!yt.ads;

// Resolves when the ad call has settled. There is no guarantee an ad was shown.
export function requestInterstitialAd() {
  if (!adsAvailable) return Promise.resolve();
  return Promise.resolve()
    .then(() => yt.ads.requestInterstitialAd())
    .catch(() => {});
}

// Resolves true only if the player earned the reward.
export function requestRewardedAd(rewardId) {
  if (!adsAvailable) return Promise.resolve(false);
  return Promise.resolve()
    .then(() => yt.ads.requestRewardedAd(rewardId))
    .then((v) => !!v, () => false);
}
