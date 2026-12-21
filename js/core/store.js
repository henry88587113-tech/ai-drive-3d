// 🚗 AI 드라이브 · 내비게이션 3D — 0원 영구 저장소 (localStorage)
// · 미션 완료 · 자유 길찾기 · 명령 통계 · 면허증 스탬프 · 최근 기록(log) · 누적 놀이 시간
// · 새로고침 · 앱을 껐다 켜도 그대로 남습니다. 서버·로그인·결제 0원.
import {
  MISSIONS, MISSION_MAP, TOTAL_MISSIONS, CMD_IDS, DESTS, FREE_DESTS, tierFor, missionDoneCount,
} from '../data/game.js?v=20261221-muse1';

const KEY = 'ad3d_v1';
const LANG_KEY = 'ad3d_learning_lang_v1';
const SLOW_KEY = 'ad3d_slow_v1';
const MAX_LOG = 500;

function pad(n) { return String(n).padStart(2, '0'); }
export function todayKey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function nowIso() { return new Date().toISOString(); }

function emptyCmdStats() {
  const o = {};
  CMD_IDS.forEach((c) => { o[c] = { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 }; });
  return o;
}
function emptyState() {
  const t = nowIso();
  return {
    v: 1, createdAt: t, updatedAt: t,
    missionsDone: {}, freeDone: {},
    cmdStats: emptyCmdStats(),
    stamps: { rookie: null, veteran: null, global: null },
    totals: { missions: 0, freeDone: 0, commands: 0, voice: 0, typed: 0, clicks: 0, rescues: 0, fails: 0, heartsLost: 0, playMs: 0, steps: 0 },
    daily: {}, log: [],
  };
}
function normalize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const out = Object.assign(base, raw);
  out.missionsDone = raw.missionsDone && typeof raw.missionsDone === 'object' ? raw.missionsDone : {};
  out.freeDone = raw.freeDone && typeof raw.freeDone === 'object' ? raw.freeDone : {};
  out.cmdStats = Object.assign(emptyCmdStats(), raw.cmdStats || {});
  CMD_IDS.forEach((c) => { out.cmdStats[c] = Object.assign({ ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 }, out.cmdStats[c] || {}); });
  out.stamps = Object.assign({ rookie: null, veteran: null, global: null }, raw.stamps || {});
  out.totals = Object.assign(emptyState().totals, raw.totals || {});
  out.daily = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
  out.log = Array.isArray(raw.log) ? raw.log : [];
  return out;
}
export function loadState() {
  try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (_) { return emptyState(); }
}
export function saveState(s) {
  try { s.updatedAt = nowIso(); localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* 저장 공간이 막혀도 게임은 계속 */ }
  return s;
}
export function resetAll() { const s = emptyState(); saveState(s); return s; }
/** [🔄 다시 도전하기] — 미션 진행만 비웁니다. 면허 스탬프·통계·기록은 그대로 남아요. */
export function resetChallenge() {
  const s = loadState();
  s.missionsDone = {};
  saveState(s);
  return s;
}

// ---------- 학습 언어 (🇰🇷 한국어(말문클릭) | 🇺🇸 English(영고)) ----------
export function getLearningLang() {
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'en' || v === 'ko') return v; } catch (_) {}
  return 'ko';
}
export function setLearningLang(lang) {
  const v = lang === 'en' ? 'en' : 'ko';
  try { localStorage.setItem(LANG_KEY, v); } catch (_) {}
  return v;
}
// ---------- 느리게(연습 모드) — 기본값 ON (0.75배속 · 8초) ----------
export function getSlowMode() {
  try { const v = localStorage.getItem(SLOW_KEY); if (v === '0') return false; if (v === '1') return true; } catch (_) {}
  return true;
}
export function setSlowMode(on) {
  try { localStorage.setItem(SLOW_KEY, on ? '1' : '0'); } catch (_) {}
  return !!on;
}

// ---------- 기록 ----------
function ensureDay(s, dayKey) {
  if (!s.daily[dayKey]) s.daily[dayKey] = { commands: 0, missions: 0, fails: 0, playMs: 0 };
  return s.daily[dayKey];
}
function pushLog(s, entry) {
  s.log.push(entry);
  if (s.log.length > MAX_LOG) s.log = s.log.slice(-MAX_LOG);
}
function modeBucket(mode) {
  return mode === 'voice' ? 'voice' : mode === 'key' ? 'typed' : mode === 'click' ? 'clicks' : mode === 'rescue' ? 'rescues' : null;
}

/** 명령 성공 기록 */
export function recordCommand({ cmd, mode = 'key', missionId = null, stepIndex = 0, lang = 'ko', text = '', free = false, dest = null }) {
  const s = loadState();
  if (!s.cmdStats[cmd]) return s;
  const t = nowIso();
  const day = ensureDay(s, todayKey());
  s.cmdStats[cmd].ok += 1;
  if (mode === 'voice') s.cmdStats[cmd].voice += 1;
  else if (mode === 'key') s.cmdStats[cmd].key += 1;
  else if (mode === 'click') s.cmdStats[cmd].click += 1;
  else if (mode === 'rescue') s.cmdStats[cmd].rescue += 1;
  s.totals.commands += 1;
  const b = modeBucket(mode); if (b) s.totals[b] = (s.totals[b] || 0) + 1;
  day.commands += 1;
  pushLog(s, { ts: t, type: free ? 'free-cmd' : 'step', cmd, missionId, stepIndex: stepIndex + 1, dest, lang, mode, ok: true, text: String(text || '').slice(0, 140) });
  saveState(s);
  return s;
}
/** 실패(오답/시간 초과) 기록 */
export function recordFail({ expected, wrongCmd = 'timeout', mode = 'key', missionId = null, stepIndex = 0, lang = 'ko', text = '' }) {
  const s = loadState();
  const t = nowIso();
  const day = ensureDay(s, todayKey());
  if (s.cmdStats[expected]) s.cmdStats[expected].fail += 1;
  s.totals.fails += 1;
  s.totals.heartsLost += 1;
  day.fails += 1;
  pushLog(s, { ts: t, type: 'fail', cmd: expected, wrongCmd, missionId, stepIndex: stepIndex + 1, lang, mode, ok: false, text: String(text || '').slice(0, 140) });
  saveState(s);
  return s;
}
/** 그림 칩 구제 성공 */
export function recordRescue({ expected, missionId = null, stepIndex = 0, lang = 'ko' }) {
  const s = loadState();
  if (s.cmdStats[expected]) s.cmdStats[expected].rescue += 1;
  s.totals.rescues += 1;
  saveState(s);
  return s;
}

/** 미션 완주 → 면허증 스탬프 갱신 */
export function completeMission(missionId, { lang = 'ko', mode = 'key', fails = 0, rescues = 0 } = {}) {
  const s = loadState();
  const t = nowIso();
  const already = !!s.missionsDone[missionId];
  if (!already) {
    s.missionsDone[missionId] = { at: t, lang, mode, fails, rescues };
    const day = ensureDay(s, todayKey());
    day.missions += 1;
    pushLog(s, { ts: t, type: 'mission', missionId, dest: MISSION_MAP[missionId] ? MISSION_MAP[missionId].dest : null, lang, mode, fails, rescues });
  }
  const doneCount = missionDoneCount(s.missionsDone);
  s.totals.missions = doneCount;
  const tier = tierFor(doneCount);
  let newStamp = null;
  if (tier && !s.stamps[tier.code]) { s.stamps[tier.code] = { at: t, missionId, doneCount }; newStamp = tier.code; }
  saveState(s);
  return { state: s, doneCount, tier, newStamp, firstTime: !already };
}

/** 자유 길찾기 도착 성공 */
export function completeFree(destId, { lang = 'ko', mode = 'key', text = '' } = {}) {
  const s = loadState();
  const t = nowIso();
  const prev = s.freeDone[destId];
  s.freeDone[destId] = { at: t, count: (prev ? prev.count : 0) + 1, lang };
  s.totals.freeDone = Object.values(s.freeDone).reduce((n, v) => n + (v.count || 0), 0);
  pushLog(s, { ts: t, type: 'free', dest: destId, lang, mode, text: String(text || '').slice(0, 140) });
  saveState(s);
  return s;
}

/** 플레이 화면에 머문 시간 누적 (5초마다 저장) */
export function addPlayMs(ms) {
  if (!(ms > 0)) return;
  const s = loadState();
  s.totals.playMs = (s.totals.playMs || 0) + ms;
  ensureDay(s, todayKey()).playMs += ms;
  saveState(s);
  return s;
}

export function getDoneIds(s = loadState()) { return Object.keys(s.missionsDone || {}); }
export function getDoneCount(s = loadState()) { return missionDoneCount(s.missionsDone || {}); }
export function getFreeCount(s = loadState()) { return Object.keys(s.freeDone || {}).length; }
export function isAllDone(s = loadState()) { return getDoneCount(s) >= TOTAL_MISSIONS; }
export function getLicenseTier(s = loadState()) { return tierFor(getDoneCount(s)); }

export function summary(s = loadState()) {
  const d = todayKey();
  const today = s.daily[d] || { commands: 0, missions: 0, fails: 0, playMs: 0 };
  const daily7 = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const dd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = todayKey(dd);
    daily7.push({ key: k, ...(s.daily[k] || { commands: 0, missions: 0, fails: 0, playMs: 0 }) });
  }
  const doneCount = getDoneCount(s);
  const tier = tierFor(doneCount);
  const cmdTotals = {};
  CMD_IDS.forEach((c) => { cmdTotals[c] = { ...(s.cmdStats[c] || { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 }) }; });
  return {
    todayKey: d,
    todayCommands: today.commands || 0, todayMissions: today.missions || 0, todayFails: today.fails || 0, todayPlayMs: today.playMs || 0,
    totalCommands: s.totals.commands || 0, totalMissions: doneCount, totalFree: s.totals.freeDone || 0,
    voice: s.totals.voice || 0, typed: s.totals.typed || 0, clicks: s.totals.clicks || 0, rescues: s.totals.rescues || 0, fails: s.totals.fails || 0, heartsLost: s.totals.heartsLost || 0,
    playMs: s.totals.playMs || 0,
    doneCount, totalMissionCount: TOTAL_MISSIONS, freeCount: getFreeCount(s), freeTotal: FREE_DESTS.length,
    tierCode: tier ? tier.code : 'none', tierMin: tier ? tier.min : 0,
    cmdTotals, stamps: s.stamps, freeDone: s.freeDone,
    daily7, recent: (s.log || []).slice(-60).reverse(),
  };
}

// ================= 관리자 · 선생님 미리보기용 샘플 데이터 (가상의 기록 · 🧪 배지) =================
export function sampleLearners() {
  const now = Date.now();
  const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
  const mk = (id, name, nameKey, lang, missionIds, extra) => ({ id: `sample-${id}`, demo: true, name, nameKey, lang, missionIds, ...extra });
  const baseCmd = () => ({ ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 });
  return [
    mk('jimin', '지민 (초1 샘플)', 'admin.sampleNameJi', 'ko', ['m1', 'm2', 'm3'], {
      freeDone: 1, commands: 26, voice: 13, typed: 7, clicks: 6, rescues: 3, fails: 5, playMs: 11 * 60000 + 20000, lastAt: iso(5),
      cmdStats: { straight: { ok: 7, fail: 1, voice: 4, key: 2, click: 1, rescue: 1 }, right: { ok: 5, fail: 1, voice: 2, key: 2, click: 1, rescue: 1 }, uturn: { ok: 3, fail: 2, voice: 1, key: 1, click: 1, rescue: 1 }, stop: { ok: 3, fail: 1, voice: 1, key: 1, click: 1, rescue: 0 }, go: { ok: 2, fail: 0, voice: 1, key: 1, click: 0, rescue: 0 }, park: { ok: 3, fail: 0, voice: 3, key: 0, click: 0, rescue: 0 }, left: { ok: 1, fail: 0, voice: 1, key: 0, click: 0, rescue: 0 }, slow: { ok: 1, fail: 0, voice: 0, key: 0, click: 1, rescue: 0 }, honk: { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 }, laneLeft: { ok: 1, fail: 0, voice: 0, key: 0, click: 1, rescue: 0 }, laneRight: { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 } },
      log: [
        { ts: iso(5), type: 'mission', missionId: 'm3', dest: 'hospital', lang: 'ko', mode: 'voice', fails: 1, rescues: 1 },
        { ts: iso(8), type: 'step', cmd: 'park', missionId: 'm3', stepIndex: 5, lang: 'ko', mode: 'voice', ok: true, text: '주차해' },
        { ts: iso(12), type: 'step', cmd: 'uturn', missionId: 'm3', stepIndex: 4, lang: 'ko', mode: 'rescue', ok: true, text: '' },
        { ts: iso(18), type: 'fail', cmd: 'stop', wrongCmd: 'go', missionId: 'm3', stepIndex: 1, lang: 'ko', mode: 'voice', ok: false, text: '가' },
        { ts: iso(22), type: 'step', cmd: 'stop', missionId: 'm3', stepIndex: 1, lang: 'ko', mode: 'voice', ok: true, text: '멈춰' },
      ],
    }),
    mk('seoyun', '서윤 (초2 샘플)', 'admin.sampleNameSeo', 'ko', ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'], {
      freeDone: 2, commands: 58, voice: 26, typed: 19, clicks: 13, rescues: 2, fails: 6, playMs: 24 * 60000 + 40000, lastAt: iso(14),
      cmdStats: { straight: { ok: 15, fail: 1, voice: 7, key: 5, click: 3, rescue: 0 }, right: { ok: 11, fail: 1, voice: 5, key: 4, click: 2, rescue: 1 }, uturn: { ok: 6, fail: 1, voice: 3, key: 2, click: 1, rescue: 0 }, stop: { ok: 5, fail: 1, voice: 2, key: 2, click: 1, rescue: 0 }, go: { ok: 3, fail: 0, voice: 2, key: 1, click: 0, rescue: 0 }, park: { ok: 6, fail: 0, voice: 3, key: 2, click: 1, rescue: 0 }, left: { ok: 3, fail: 1, voice: 1, key: 1, click: 1, rescue: 0 }, slow: { ok: 2, fail: 0, voice: 1, key: 1, click: 0, rescue: 0 }, honk: { ok: 1, fail: 0, voice: 1, key: 0, click: 0, rescue: 0 }, laneLeft: { ok: 4, fail: 1, voice: 1, key: 1, click: 1, rescue: 1 }, laneRight: { ok: 2, fail: 0, voice: 1, key: 1, click: 0, rescue: 0 } },
      log: [
        { ts: iso(14), type: 'mission', missionId: 'm6', dest: 'hospital', lang: 'ko', mode: 'key', fails: 1, rescues: 0 },
        { ts: iso(17), type: 'step', cmd: 'park', missionId: 'm6', stepIndex: 5, lang: 'ko', mode: 'key', ok: true, text: '주차' },
        { ts: iso(21), type: 'step', cmd: 'stop', missionId: 'm6', stepIndex: 3, lang: 'ko', mode: 'voice', ok: true, text: '멈춰줘' },
        { ts: iso(25), type: 'step', cmd: 'right', missionId: 'm6', stepIndex: 2, lang: 'ko', mode: 'key', ok: true, text: '우회전' },
      ],
    }),
    mk('sunja', '순자 어르신 (70대 샘플)', 'admin.sampleNameSun', 'ko', ['m1', 'm2', 'm4'], {
      freeDone: 1, commands: 34, voice: 6, typed: 3, clicks: 25, rescues: 7, fails: 11, playMs: 18 * 60000 + 50000, lastAt: iso(26),
      cmdStats: { straight: { ok: 9, fail: 3, voice: 2, key: 1, click: 6, rescue: 2 }, right: { ok: 5, fail: 2, voice: 1, key: 1, click: 3, rescue: 1 }, uturn: { ok: 3, fail: 2, voice: 0, key: 0, click: 3, rescue: 2 }, stop: { ok: 2, fail: 1, voice: 1, key: 0, click: 1, rescue: 0 }, go: { ok: 1, fail: 1, voice: 0, key: 0, click: 1, rescue: 1 }, park: { ok: 3, fail: 0, voice: 1, key: 0, click: 2, rescue: 0 }, left: { ok: 2, fail: 1, voice: 1, key: 0, click: 1, rescue: 0 }, slow: { ok: 2, fail: 1, voice: 0, key: 0, click: 2, rescue: 1 }, honk: { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 }, laneLeft: { ok: 1, fail: 0, voice: 0, key: 0, click: 1, rescue: 0 }, laneRight: { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 } },
      log: [
        { ts: iso(26), type: 'mission', missionId: 'm4', dest: 'park', lang: 'ko', mode: 'click', fails: 2, rescues: 2 },
        { ts: iso(30), type: 'step', cmd: 'park', missionId: 'm4', stepIndex: 4, lang: 'ko', mode: 'click', ok: true, text: '주차' },
        { ts: iso(35), type: 'step', cmd: 'left', missionId: 'm4', stepIndex: 3, lang: 'ko', mode: 'voice', ok: true, text: '왼쪽' },
        { ts: iso(40), type: 'fail', cmd: 'slow', wrongCmd: 'timeout', missionId: 'm4', stepIndex: 1, lang: 'ko', mode: 'voice', ok: false, text: '' },
      ],
    }),
    mk('minh', 'Minh (English 학습 샘플)', 'admin.sampleNameMinh', 'en', ['m1', 'm2', 'm3', 'm5', 'm7', 'm8'], {
      freeDone: 3, commands: 66, voice: 34, typed: 20, clicks: 12, rescues: 2, fails: 7, playMs: 27 * 60000 + 10000, lastAt: iso(33),
      cmdStats: { straight: { ok: 14, fail: 1, voice: 8, key: 4, click: 2, rescue: 0 }, right: { ok: 9, fail: 1, voice: 5, key: 3, click: 1, rescue: 1 }, uturn: { ok: 7, fail: 1, voice: 4, key: 2, click: 1, rescue: 0 }, stop: { ok: 4, fail: 1, voice: 2, key: 1, click: 1, rescue: 0 }, go: { ok: 3, fail: 0, voice: 2, key: 0, click: 1, rescue: 0 }, park: { ok: 6, fail: 0, voice: 3, key: 2, click: 1, rescue: 0 }, left: { ok: 3, fail: 1, voice: 1, key: 1, click: 1, rescue: 0 }, slow: { ok: 2, fail: 0, voice: 1, key: 1, click: 0, rescue: 0 }, honk: { ok: 2, fail: 0, voice: 2, key: 0, click: 0, rescue: 0 }, laneLeft: { ok: 9, fail: 1, voice: 4, key: 3, click: 2, rescue: 1 }, laneRight: { ok: 7, fail: 1, voice: 2, key: 3, click: 2, rescue: 0 } },
      log: [
        { ts: iso(33), type: 'mission', missionId: 'm8', dest: 'airport', lang: 'en', mode: 'voice', fails: 1, rescues: 0 },
        { ts: iso(36), type: 'step', cmd: 'park', missionId: 'm8', stepIndex: 8, lang: 'en', mode: 'voice', ok: true, text: 'park' },
        { ts: iso(40), type: 'step', cmd: 'uturn', missionId: 'm8', stepIndex: 7, lang: 'en', mode: 'voice', ok: true, text: 'make a u-turn' },
        { ts: iso(45), type: 'step', cmd: 'right', missionId: 'm8', stepIndex: 6, lang: 'en', mode: 'key', ok: true, text: 'turn right' },
      ],
    }),
  ];
}

export function deviceLearnerRow(s = loadState()) {
  const sm = summary(s);
  return {
    id: 'device', demo: false, name: '이 기기 (실제 기록)', nameKey: 'admin.deviceName', lang: getLearningLang(),
    missionIds: getDoneIds(s), freeDone: sm.freeCount, commands: sm.totalCommands, voice: sm.voice, typed: sm.typed, clicks: sm.clicks, rescues: sm.rescues, fails: sm.fails, playMs: sm.playMs,
    lastAt: s.updatedAt || null, log: sm.recent.slice(0, 12),
  };
}

/** 8개 미션별 현황 (실제 + 샘플) */
export function missionBreakdown({ includeSample = true, state = null } = {}) {
  const s = state || loadState();
  const samples = includeSample ? sampleLearners() : [];
  return MISSIONS.map((m) => {
    const real = s.missionsDone[m.id] || null;
    let sampleDone = 0;
    samples.forEach((l) => { if ((l.missionIds || []).includes(m.id)) sampleDone++; });
    return {
      id: m.id, dest: m.dest, level: m.level, steps: m.steps.length,
      done: !!real, at: real ? real.at : null, mode: real ? real.mode : null, lang: real ? real.lang : null, fails: real ? real.fails || 0 : 0, rescues: real ? real.rescues || 0 : 0, sampleDone,
    };
  });
}

/** 11종 명령별 현황 (실제 + 샘플) */
export function cmdBreakdown({ includeSample = true, state = null } = {}) {
  const s = state || loadState();
  const samples = includeSample ? sampleLearners() : [];
  return CMD_IDS.map((c) => {
    const real = (s.cmdStats && s.cmdStats[c]) || { ok: 0, fail: 0, voice: 0, key: 0, click: 0, rescue: 0 };
    let sampleOk = 0; let sampleFail = 0; let sampleRescue = 0;
    samples.forEach((l) => { const st = l.cmdStats && l.cmdStats[c]; if (st) { sampleOk += st.ok || 0; sampleFail += st.fail || 0; sampleRescue += st.rescue || 0; } });
    return { id: c, ok: real.ok || 0, fail: real.fail || 0, voice: real.voice || 0, key: real.key || 0, click: real.click || 0, rescue: real.rescue || 0, sampleOk, sampleFail, sampleRescue };
  });
}

export { MISSIONS, MISSION_MAP, TOTAL_MISSIONS, CMD_IDS, DESTS, FREE_DESTS };
