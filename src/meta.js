// Reasons to come back: the daily reward, the daily challenge and missions.
// Pure logic over the save data; main.js owns the screens.

const DAY_MS = 86400000;

// Day number in the player's own time zone, so "today" turns over at their midnight.
export function today() {
  const now = new Date();
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / DAY_MS);
}

// Small seeded generator (mulberry32). The daily challenge uses it so every
// player gets the same track on the same day.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- daily reward

export const LOGIN_REWARDS = [10, 15, 20, 30, 40, 50, 80];

export function loginState(data) {
  const day = today();
  const due = data.login.day !== day;
  const streak = data.login.day === day - 1 ? data.login.streak + 1 : 1;
  const shown = due ? streak : Math.max(1, data.login.streak);
  return { due, streak: shown, reward: LOGIN_REWARDS[Math.min(shown, LOGIN_REWARDS.length) - 1] };
}

export function claimLogin(data) {
  const s = loginState(data);
  if (!s.due) return 0;
  data.login.day = today();
  data.login.streak = s.streak;
  data.gems += s.reward;
  return s.reward;
}

// ---------------------------------------------------------------- daily challenge

export const DAILY_REWARD = 30;

export function dailyState(data) {
  const day = today();
  if (data.daily.day !== day) {
    data.daily.day = day;
    data.daily.best = 0;
    data.daily.done = false;
  }
  const target = 40 + (Math.floor(seeded(day * 31 + 7)() * 5) % 5) * 15;
  return { day, target, best: data.daily.best, done: data.daily.done };
}

// Records a daily run. Returns the gems won (0 unless the target was just met).
export function finishDaily(data, score) {
  const s = dailyState(data);
  if (score > data.daily.best) data.daily.best = score;
  if (!s.done && score >= s.target) {
    data.daily.done = true;
    data.gems += DAILY_REWARD;
    return DAILY_REWARD;
  }
  return 0;
}

// ---------------------------------------------------------------- missions

// `run` types compare against the best single run; `total` types add up.
const TYPES = [
  { key: 'score', kind: 'run', levels: [30, 60, 100, 150, 220, 300], text: (n) => 'Score ' + n + ' in one run' },
  { key: 'perfects', kind: 'run', levels: [5, 10, 15, 25, 40], text: (n) => 'Make ' + n + ' perfect turns in one run' },
  { key: 'gems', kind: 'run', levels: [5, 10, 15, 20, 30], text: (n) => 'Collect ' + n + ' gems in one run' },
  { key: 'steps', kind: 'total', levels: [200, 500, 1000, 2000, 4000], text: (n) => 'Roll ' + n + ' tiles in total' },
  { key: 'zone', kind: 'run', levels: [2, 3, 4, 5, 6], text: (n) => 'Reach zone ' + n },
  { key: 'runs', kind: 'total', levels: [3, 5, 8, 12], text: (n) => 'Play ' + n + ' runs' },
  { key: 'streak', kind: 'run', levels: [3, 5, 8, 12], text: (n) => 'Get a perfect streak of ' + n },
  { key: 'powers', kind: 'total', levels: [2, 4, 6, 10], text: (n) => 'Pick up ' + n + ' power-ups' },
];
export const MISSION_SLOTS = 3;

function makeMission(data, taken) {
  const free = [];
  for (let i = 0; i < TYPES.length; i++) if (!taken.includes(i)) free.push(i);
  const t = free[Math.floor(Math.random() * free.length)];
  const lv = Math.min(data.mLv[t] || 0, TYPES[t].levels.length - 1);
  return { t, n: TYPES[t].levels[lv], p: 0, r: 15 + lv * 10 };
}

function validMission(m) {
  return m && Number.isInteger(m.t) && m.t >= 0 && m.t < TYPES.length && m.n > 0 && m.p >= 0 && m.r > 0;
}

// Makes sure there are always three sensible missions.
export function fillMissions(data) {
  data.missions = data.missions.filter(validMission).slice(0, MISSION_SLOTS);
  while (data.missions.length < MISSION_SLOTS) {
    data.missions.push(makeMission(data, data.missions.map((m) => m.t)));
  }
}

export function missionText(m) {
  return TYPES[m.t].text(m.n);
}

// Applies one finished run. Returns the missions it completed; each is paid
// out and replaced by a new, slightly harder one.
export function applyRun(data, run) {
  fillMissions(data);
  const done = [];
  for (let i = 0; i < data.missions.length; i++) {
    const m = data.missions[i];
    const type = TYPES[m.t];
    const v = run[type.key] || 0;
    m.p = type.kind === 'total' ? m.p + v : Math.max(m.p, v);
    if (m.p >= m.n) {
      data.gems += m.r;
      data.mLv[m.t] = (data.mLv[m.t] || 0) + 1;
      done.push({ text: missionText(m), reward: m.r });
      const taken = data.missions.map((x) => x.t);
      data.missions[i] = makeMission(data, taken);
    }
  }
  return done;
}
