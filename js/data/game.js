// 🚗 AI 드라이브 · 내비게이션 3D — 도심 도로 그리드 · 목적지 · 8개 미션 · 경로 계산 (순수 로직)
// · 3x3 사거리 격자(24 간격) + 외곽 도로. 오른쪽 통행(한국식) 2차선.
// · 모든 경로는 이 파일의 순수 함수로 계산되어 3D·2D 화면과 QA가 똑같이 검증할 수 있습니다.

export const DIRV = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const DIR_ORDER = ['N', 'E', 'S', 'W'];
export const STOP_DIST = 6.5;   // 정지선까지 거리(사거리 중심에서)
export const LANE_OFF = 2;      // 차선 중심 오프셋 (오른쪽 차선 +2 · 왼쪽 차선 -2)
export const BAY_OFF = 5.8;     // 주차 베이 오프셋 (도로 오른쪽 바깥)
export const GRID_MIN = 0, GRID_MAX = 2, GRID_STEP = 24;
export const WORLD_HALF = 52;   // 월드 [-52, 52]

export function rightVec(d) { const v = DIRV[d]; return [-v[1], v[0]]; }
export function rotRight(d) { return DIR_ORDER[(DIR_ORDER.indexOf(d) + 1) % 4]; }
export function rotLeft(d) { return DIR_ORDER[(DIR_ORDER.indexOf(d) + 3) % 4]; }
export function oppDir(d) { return DIR_ORDER[(DIR_ORDER.indexOf(d) + 2) % 4]; }
export function inGrid(at) { return !!at && at[0] >= GRID_MIN && at[0] <= GRID_MAX && at[1] >= GRID_MIN && at[1] <= GRID_MAX; }
export function centerOf(at) { return { x: -24 + GRID_STEP * at[0], z: -24 + GRID_STEP * at[1] }; }
export function stepAt(at, d) {
  const v = DIRV[d];
  const n = [at[0] + v[0], at[1] + v[1]];
  return inGrid(n) ? n : null;
}
export function yawOfDir(d) { // 3D 회전각: 북쪽(-z)이 0, 시계방향
  if (d === 'N') return Math.PI;
  if (d === 'E') return Math.PI / 2;
  if (d === 'S') return 0;
  return -Math.PI / 2;
}
export function yawFromVec(dx, dz) { return Math.atan2(dx, dz); } // three.js object.rotation.y: +z가 0

// 사거리 중심에서 정지선 위치 (차선 오프셋 포함)
export function stopLine(at, d, lane = LANE_OFF) {
  const c = centerOf(at); const v = DIRV[d]; const r = rightVec(d);
  return { x: c.x - v[0] * STOP_DIST + r[0] * lane, z: c.z - v[1] * STOP_DIST + r[1] * lane };
}
export function bayPoint(at, d) {
  const c = centerOf(at); const v = DIRV[d]; const r = rightVec(d);
  return { x: c.x - v[0] * STOP_DIST + r[0] * BAY_OFF, z: c.z - v[1] * STOP_DIST + r[1] * BAY_OFF };
}

// ---------- 목적지 5곳 ----------
// approach: 이 상태(사거리·방향)에서 '주차'하면 도착!  coord: 3D 목적지 건물/랜드마크 중심
export const DESTS = {
  cafe: {
    id: 'cafe', emoji: '☕', nameKey: 'dest.cafe', accent: '#b07a3f',
    approach: { at: [1, 0], dir: 'E' }, bay: bayPoint([1, 0], 'E'), coord: { x: -12, z: -11.5 },
    parkName: { ko: '카페 주차장', en: 'Cafe parking' },
  },
  hospital: {
    id: 'hospital', emoji: '🏥', nameKey: 'dest.hospital', accent: '#e2564a',
    approach: { at: [1, 1], dir: 'N' }, bay: bayPoint([1, 1], 'N'), coord: { x: 12, z: 11.5 },
    parkName: { ko: '병원 주차장', en: 'Hospital parking' },
  },
  store: {
    id: 'store', emoji: '🏪', nameKey: 'dest.store', accent: '#16a566',
    approach: { at: [2, 1], dir: 'N' }, bay: bayPoint([2, 1], 'N'), coord: { x: 36, z: 8 },
    parkName: { ko: '편의점 주차장', en: 'Store parking' },
  },
  airport: {
    id: 'airport', emoji: '✈️', nameKey: 'dest.airport', accent: '#2f8fe0',
    approach: { at: [1, 0], dir: 'W' }, bay: bayPoint([1, 0], 'W'), coord: { x: 12, z: -37 },
    parkName: { ko: '공항 주차장', en: 'Airport parking' },
  },
  park: {
    id: 'park', emoji: '🌳', nameKey: 'dest.park', accent: '#2e9e5b',
    approach: { at: [0, 2], dir: 'S' }, bay: bayPoint([0, 2], 'S'), coord: { x: -37, z: 24 },
    parkName: { ko: '공원 주차장', en: 'Park parking' },
  },
};
export const DEST_IDS = ['cafe', 'hospital', 'store', 'airport', 'park'];

// ---------- 핵심 음성 명령 (10종 · 차선 변경은 왼쪽/오른쪽 2키) ----------
export const CMD_IDS = ['straight', 'left', 'right', 'uturn', 'stop', 'slow', 'go', 'honk', 'laneLeft', 'laneRight', 'park'];
export const CMD_ICON = {
  straight: '⬆️', left: '⬅️', right: '➡️', uturn: '↩️', stop: '🛑', slow: '🐢', go: '▶️',
  honk: '📣', laneLeft: '🚗⬅️', laneRight: '🚗➡️', park: '🅿️',
};
// 구조 칩(3개)에 함께 보여 줄 가짜 보기
export const CMD_DISTRACTORS = {
  straight: ['left', 'right'], left: ['straight', 'right'], right: ['straight', 'left'],
  uturn: ['left', 'right'], stop: ['go', 'straight'], slow: ['go', 'straight'], go: ['stop', 'slow'],
  honk: ['stop', 'go'], laneLeft: ['laneRight', 'straight'], laneRight: ['laneLeft', 'straight'],
  park: ['straight', 'stop'],
};

// 내비 음성 안내 (학습 언어 ko / en)
export const NAV_TEXT = {
  straight: { ko: '직진하세요!', en: 'Go straight!' },
  left: { ko: '앞에서 좌회전하세요!', en: 'Turn left ahead!' },
  right: { ko: '앞에서 우회전하세요!', en: 'Turn right ahead!' },
  uturn: { ko: '여기서 유턴하세요!', en: 'Make a U-turn here!' },
  stop: {
    default: { ko: '잠깐! 멈춰 주세요!', en: 'Stop, please!' },
    red: { ko: '빨간불이에요! 멈춰 주세요!', en: 'Red light! Please stop!' },
    ped: { ko: '횡단보도에 보행자가 있어요! 멈춰 주세요!', en: 'A pedestrian is crossing! Please stop!' },
  },
  slow: { ko: '앞에 공사장이에요! 천천히 가세요!', en: 'Construction ahead! Slow down!' },
  go: { ko: '이제 출발하세요!', en: 'Now, let\'s go!' },
  honk: { ko: '앞에 버스가 있어요! 빵빵 하고 알려 주세요!', en: 'A bus is ahead! Honk your horn!' },
  laneLeft: { ko: '왼쪽 차선으로 바꾸세요!', en: 'Change to the left lane!' },
  laneRight: { ko: '오른쪽 차선으로 바꾸세요!', en: 'Change to the right lane!' },
  park: { ko: '목적지예요! 주차하세요!', en: 'You have arrived! Park the car!' },
};
export function navTextFor(step, lang = 'ko') {
  const cmd = step.cmd;
  const row = NAV_TEXT[cmd];
  if (!row) return '';
  if (cmd === 'stop') {
    const k = step.kind && row[step.kind] ? step.kind : 'default';
    return row[k][lang] || row[k].ko;
  }
  return row[lang] || row.ko;
}
// 짧은 성공 피드백 (학습 언어)
export const PRAISE = {
  straight: { ko: '직진! 잘했어요!', en: 'Straight! Good job!' },
  left: { ko: '좌회전 성공!', en: 'Nice left turn!' },
  right: { ko: '우회전 성공!', en: 'Nice right turn!' },
  uturn: { ko: '유턴 성공!', en: 'Nice U-turn!' },
  stop: { ko: '잘 멈췄어요!', en: 'Nice stop!' },
  slow: { ko: '천천히 통과! 안전해요!', en: 'Slow and safe!' },
  go: { ko: '출발! 잘했어요!', en: 'And we\'re off!' },
  honk: { ko: '빵빵! 버스가 비켜 줬어요!', en: 'Beep beep! The bus moved over!' },
  laneLeft: { ko: '왼쪽 차선으로 이동!', en: 'Into the left lane!' },
  laneRight: { ko: '오른쪽 차선으로 이동!', en: 'Into the right lane!' },
  park: { ko: '주차 완료! 도착했어요!', en: 'Parked! You made it!' },
};
export function praiseFor(cmd, lang = 'ko') { const r = PRAISE[cmd]; return r ? (r[lang] || r.ko) : ''; }
// 실패할 때 코믹한 소리 (학습 언어)
export const BUMP_TEXT = { ko: '빵빵! 쿵!', en: 'Beep beep! Bonk!' };
export function bumpTextFor(lang = 'ko') { return BUMP_TEXT[lang] || BUMP_TEXT.ko; }
// 실패 시 힌트 (학습 언어)
export const FAIL_HINT = {
  straight: { ko: '지금은 직진이에요!', en: 'Go straight now!' },
  left: { ko: '지금은 좌회전이에요!', en: 'Turn left now!' },
  right: { ko: '지금은 우회전이에요!', en: 'Turn right now!' },
  uturn: { ko: '지금은 유턴이에요!', en: 'Make a U-turn now!' },
  stop: { ko: '지금은 멈춰야 해요!', en: 'Stop now!' },
  slow: { ko: '지금은 천천히 가야 해요!', en: 'Slow down now!' },
  go: { ko: '지금은 출발이에요!', en: 'Let\'s go now!' },
  honk: { ko: '지금은 빵빵 하고 경적이에요!', en: 'Honk now!' },
  laneLeft: { ko: '지금은 왼쪽 차선이에요!', en: 'Left lane now!' },
  laneRight: { ko: '지금은 오른쪽 차선이에요!', en: 'Right lane now!' },
  park: { ko: '지금은 주차예요!', en: 'Park now!' },
};
export function failHintFor(cmd, lang = 'ko') { const r = FAIL_HINT[cmd]; return r ? (r[lang] || r.ko) : ''; }

// ---------- 8개 미션 ----------
// start: 차가 처음 서 있는 '사거리 접근 상태'. steps: 내비가 안내하는 명령 순서.
export const MISSIONS = [
  {
    id: 'm1', dest: 'cafe', level: 1, start: { at: [0, 1], dir: 'N' },
    steps: [{ cmd: 'straight' }, { cmd: 'right' }, { cmd: 'park' }],
  },
  {
    id: 'm2', dest: 'store', level: 1, start: { at: [0, 1], dir: 'E' },
    steps: [{ cmd: 'straight' }, { cmd: 'straight' }, { cmd: 'right' }, { cmd: 'uturn' }, { cmd: 'park' }],
  },
  {
    id: 'm3', dest: 'hospital', level: 2, start: { at: [1, 0], dir: 'S' },
    steps: [{ cmd: 'stop', kind: 'red' }, { cmd: 'go' }, { cmd: 'straight' }, { cmd: 'uturn' }, { cmd: 'park' }],
  },
  {
    id: 'm4', dest: 'park', level: 2, start: { at: [2, 1], dir: 'W' },
    steps: [{ cmd: 'slow', kind: 'construction' }, { cmd: 'straight' }, { cmd: 'left' }, { cmd: 'park' }],
  },
  {
    id: 'm5', dest: 'airport', level: 2, start: { at: [0, 1], dir: 'N' },
    steps: [{ cmd: 'laneLeft' }, { cmd: 'straight' }, { cmd: 'right' }, { cmd: 'straight' }, { cmd: 'uturn' }, { cmd: 'park' }],
  },
  {
    id: 'm6', dest: 'hospital', level: 3, start: { at: [2, 1], dir: 'S' },
    steps: [{ cmd: 'straight' }, { cmd: 'right' }, { cmd: 'stop', kind: 'ped' }, { cmd: 'right' }, { cmd: 'park' }],
  },
  {
    id: 'm7', dest: 'store', level: 3, start: { at: [0, 2], dir: 'E' },
    steps: [{ cmd: 'honk', kind: 'bus' }, { cmd: 'straight' }, { cmd: 'laneLeft' }, { cmd: 'straight' }, { cmd: 'left' }, { cmd: 'park' }],
  },
  {
    id: 'm8', dest: 'airport', level: 3, start: { at: [1, 2], dir: 'N' },
    steps: [{ cmd: 'laneLeft' }, { cmd: 'straight' }, { cmd: 'laneRight' }, { cmd: 'straight' }, { cmd: 'right' }, { cmd: 'uturn' }, { cmd: 'park' }],
  },
];
export const TOTAL_MISSIONS = MISSIONS.length;
export const MISSION_MAP = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

// ---------- 자유 길찾기 (4개 목적지 · 참고 경로) ----------
export const FREE_DESTS = ['hospital', 'cafe', 'store', 'airport'];
export const FREE_START = { at: [0, 1], dir: 'N', lane: LANE_OFF };
export const FREE_HINTS = {
  hospital: ['right', 'right', 'uturn', 'park'],
  cafe: ['straight', 'right', 'park'],
  store: ['right', 'straight', 'right', 'uturn', 'park'],
  airport: ['right', 'straight', 'left', 'left', 'park'],
};

// ---------- 상태 전이 (순수 함수) ----------
export function initDriveState(start = FREE_START) {
  const lane = start.lane ?? LANE_OFF;
  const p = stopLine(start.at, start.dir, lane);
  return { at: [...start.at], dir: start.dir, lane, edge: false, x: p.x, z: p.z, yaw: yawOfDir(start.dir) };
}
export function cloneDrive(st) { return { ...st, at: [...st.at] }; }

/**
 * 명령 하나를 실행했을 때의 다음 주행 상태 (순수 계산)
 * @returns {{ state:object, moved:boolean, endState?:object }}
 */
export function nextDriveState(st, cmd) {
  const s = cloneDrive(st);
  if (s.edge) {
    if (cmd === 'uturn') {
      const nd = oppDir(s.dir);
      const nAt = stepAt(s.at, nd);
      s.edge = false; s.dir = nd; s.lane = LANE_OFF;
      if (nAt) { s.at = nAt; const p = stopLine(nAt, nd, s.lane); s.x = p.x; s.z = p.z; s.yaw = yawOfDir(nd); }
      return { state: s, moved: true };
    }
    return { state: s, moved: false };
  }
  if (cmd === 'straight' || cmd === 'go' || cmd === 'slow') {
    const nAt = stepAt(s.at, s.dir);
    if (!nAt) { s.edge = true; return { state: s, moved: true }; }
    s.at = nAt; const p = stopLine(nAt, s.dir, s.lane); s.x = p.x; s.z = p.z; s.yaw = yawOfDir(s.dir);
    return { state: s, moved: true };
  }
  if (cmd === 'left' || cmd === 'right' || cmd === 'uturn') {
    const nd = cmd === 'left' ? rotLeft(s.dir) : cmd === 'right' ? rotRight(s.dir) : oppDir(s.dir);
    const nAt = stepAt(s.at, nd);
    s.dir = nd; s.lane = LANE_OFF;
    if (!nAt) { s.edge = true; return { state: s, moved: true }; }
    s.at = nAt; const p = stopLine(nAt, nd, s.lane); s.x = p.x; s.z = p.z; s.yaw = yawOfDir(nd);
    return { state: s, moved: true };
  }
  if (cmd === 'laneLeft') { s.lane = -LANE_OFF; const p = stopLine(s.at, s.dir, s.lane); s.x = p.x; s.z = p.z; return { state: s, moved: true }; }
  if (cmd === 'laneRight') { s.lane = LANE_OFF; const p = stopLine(s.at, s.dir, s.lane); s.x = p.x; s.z = p.z; return { state: s, moved: true }; }
  if (cmd === 'stop' || cmd === 'honk') return { state: s, moved: false };
  if (cmd === 'park') return { state: s, moved: false };
  return { state: s, moved: false };
}

// ---------- 보기 좋은 곡선 경로 만들기 (3D 자동차 애니메이션용) ----------
function bezier3(p0, p1, p2, p3, n = 22) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push({ x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, z: a * p0.z + b * p1.z + c * p2.z + d * p3.z });
  }
  return out;
}
function linePoints(a, b, n = 2) {
  const out = [];
  for (let i = 0; i < n; i++) { const t = i / n; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); }
  out.push({ x: b.x, z: b.z });
  return out;
}
export function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return L;
}
export function pointAt(pts, dist) { // 경로 위 dist 위치의 점과 진행방향
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (acc + seg >= dist || i === pts.length - 1) {
      const t = seg > 0 ? Math.max(0, Math.min(1, (dist - acc) / seg)) : 1;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t;
      return { x, z, yaw: Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) };
    }
    acc += seg;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, z: last.z, yaw: 0 };
}

/**
 * 명령 실행 애니메이션 경로 계산.
 * @returns {{ points:Array<{x,z}>, endState:object, moved:boolean, duration:number, kind:string }}
 */
export function buildManeuver(st, cmd, { destId = null } = {}) {
  const s = cloneDrive(st);
  const dur = { straight: 1.9, go: 1.9, slow: 3.6, left: 2.1, right: 2.1, uturn: 2.3, laneLeft: 0.75, laneRight: 0.75, park: 1.7, stop: 0.55, honk: 0.85 };
  const total = dur[cmd] ?? 1.5;

  // 도시 끝(edge)에서 유턴
  if (s.edge) {
    if (cmd !== 'uturn') return { points: [{ x: s.x, z: s.z }], endState: s, moved: false, duration: 0.2, kind: 'none' };
    const edgePos = { x: s.x, z: s.z };
    const nd = oppDir(s.dir);
    const nAt = stepAt(s.at, nd);
    if (!nAt) return { points: [edgePos], endState: s, moved: false, duration: 0.2, kind: 'none' };
    const right = rightVec(nd);
    const entry = { x: edgePos.x, z: edgePos.z };
    const pStop = stopLine(nAt, nd, LANE_OFF);
    // 도시 끝 작은 회차로: 가장자리에서 반원을 그려 반대 차선으로
    const laneEnd = { x: edgePos.x + right[0] * LANE_OFF - DIRV[s.dir][0] * 0, z: edgePos.z + right[1] * LANE_OFF };
    const v = DIRV[s.dir]; const r = rightVec(s.dir);
    const arcStart = { x: edgePos.x + r[0] * LANE_OFF, z: edgePos.z + r[1] * LANE_OFF };
    const arcEnd = { x: edgePos.x - r[0] * LANE_OFF + v[0] * 2, z: edgePos.z - v[1] * LANE_OFF + v[1] * 0 };
    const P0 = arcStart;
    const P1 = { x: arcStart.x + v[0] * 2.2 + r[0] * 2.4, z: arcStart.z + v[1] * 2.2 + r[1] * 2.4 };
    const P2 = { x: arcEnd.x + v[0] * 2.2 - r[0] * 2.4, z: arcEnd.z + v[1] * 2.2 - r[1] * 2.4 };
    const P3 = arcEnd;
    const pts = bezier3(P0, P1, P2, P3, 16).concat(linePoints(P3, pStop, 10).slice(1));
    const ns = { ...s, edge: false, dir: nd, lane: LANE_OFF, at: nAt, x: pStop.x, z: pStop.z, yaw: yawOfDir(nd) };
    return { points: pts, endState: ns, moved: true, duration: 2.4, kind: 'uturn' };
  }

  const cur = { x: s.x, z: s.z };
  const lane = s.lane;
  const d = s.dir;
  const v = DIRV[d]; const r = rightVec(d);

  if (cmd === 'stop' || cmd === 'honk') {
    return { points: [{ x: cur.x, z: cur.z }], endState: s, moved: false, duration: total, kind: cmd };
  }
  if (cmd === 'laneLeft' || cmd === 'laneRight') {
    const nl = cmd === 'laneLeft' ? -LANE_OFF : LANE_OFF;
    const p = stopLine(s.at, d, nl);
    const P1 = { x: cur.x + v[0] * 1.2 + r[0] * (nl - lane) * 0.5, z: cur.z + v[1] * 1.2 + r[1] * (nl - lane) * 0.5 };
    const P2 = { x: p.x - v[0] * 1.2, z: p.z - v[1] * 1.2 };
    const pts = bezier3(cur, P1, P2, p, 16);
    const ns = { ...s, lane: nl, x: p.x, z: p.z };
    return { points: pts, endState: ns, moved: true, duration: total, kind: cmd };
  }
  if (cmd === 'park') {
    const dest = destId && DESTS[destId];
    const bay = dest ? dest.bay : { x: cur.x, z: cur.z };
    const P1 = { x: cur.x + v[0] * 3.2, z: cur.z + v[1] * 3.2 };
    const P2 = { x: bay.x - v[0] * 4.2, z: bay.z - v[1] * 4.2 };
    const pts = bezier3(cur, P1, P2, bay, 24);
    const ns = { ...s, x: bay.x, z: bay.z, yaw: yawOfDir(d) };
    return { points: pts, endState: ns, moved: true, duration: total, kind: 'park' };
  }
  if (cmd === 'straight' || cmd === 'go' || cmd === 'slow') {
    const nAt = stepAt(s.at, d);
    let end;
    if (!nAt) {
      const c = centerOf(s.at);
      end = { x: c.x + v[0] * 24 + r[0] * lane, z: c.z + v[1] * 24 + r[1] * lane };
      const pts = linePoints(cur, end, 12);
      const ns = { ...s, edge: true, x: end.x, z: end.z };
      return { points: pts, endState: ns, moved: true, duration: 2.2, kind: 'edge' };
    }
    end = stopLine(nAt, d, lane);
    const pts = linePoints(cur, end, 12);
    const ns = { ...s, at: nAt, x: end.x, z: end.z };
    return { points: pts, endState: ns, moved: true, duration: total, kind: cmd };
  }
  if (cmd === 'left' || cmd === 'right' || cmd === 'uturn') {
    const nd = cmd === 'left' ? rotLeft(d) : cmd === 'right' ? rotRight(d) : oppDir(d);
    const nv = DIRV[nd]; const nr = rightVec(nd);
    const C = centerOf(s.at);
    const Q = { x: C.x + nv[0] * STOP_DIST + nr[0] * LANE_OFF, z: C.z + nv[1] * STOP_DIST + nr[1] * LANE_OFF };
    const P1 = { x: cur.x + v[0] * STOP_DIST, z: cur.z + v[1] * STOP_DIST };
    const P2 = { x: Q.x - nv[0] * STOP_DIST, z: Q.z - nv[1] * STOP_DIST };
    let pts;
    if (cmd === 'uturn') {
      // 유턴: 사거리 중심을 돌아 반대 차선으로 (반원 느낌의 베지어)
      const s0 = { x: C.x + r[0] * lane, z: C.z + r[1] * lane }; // 중심선 위 진입점
      const s1 = { x: C.x - r[0] * LANE_OFF, z: C.z - r[1] * LANE_OFF };
      const pre = linePoints(cur, s0, 4);
      const q1 = { x: s0.x + v[0] * 3.4, z: s0.z + v[1] * 3.4 };
      const q2 = { x: s1.x + v[0] * 3.4, z: s1.z + v[1] * 3.4 };
      const arc = bezier3(s0, q1, q2, s1, 20);
      pts = pre.slice(0, -1).concat(arc);
    } else {
      pts = bezier3(cur, P1, P2, Q, 22);
    }
    const nAt = stepAt(s.at, nd);
    let ns, tail = [];
    if (nAt) {
      const end = stopLine(nAt, nd, LANE_OFF);
      tail = linePoints(Q, end, 10).slice(1);
      ns = { ...s, at: nAt, dir: nd, lane: LANE_OFF, x: end.x, z: end.z, yaw: yawOfDir(nd) };
    } else {
      const edgeEnd = { x: C.x + nv[0] * 24 + nr[0] * LANE_OFF, z: C.z + nv[1] * 24 + nr[1] * LANE_OFF };
      tail = linePoints(Q, edgeEnd, 10).slice(1);
      ns = { ...s, dir: nd, lane: LANE_OFF, edge: true, x: edgeEnd.x, z: edgeEnd.z, yaw: yawOfDir(nd) };
    }
    return { points: pts.concat(tail), endState: ns, moved: true, duration: total, kind: cmd };
  }
  return { points: [cur], endState: s, moved: false, duration: 0.2, kind: 'none' };
}

// ---------- 면허증 스탬프 등급 ----------
export const TIERS = [
  { code: 'rookie', min: 1, icon: '🪪', color: '#16a566' },
  { code: 'veteran', min: 4, icon: '🏅', color: '#2f8fe0' },
  { code: 'global', min: 8, icon: '🌍', color: '#f59e0b' },
];
export function tierFor(doneCount) {
  let t = null;
  for (const x of TIERS) if (doneCount >= x.min) t = x;
  return t;
}
export function tierIndex(code) { return code === 'rookie' ? 0 : code === 'veteran' ? 1 : code === 'global' ? 2 : -1; }

export function pickMission(state, doneMap = {}, lastId = null) {
  const done = doneMap || {};
  const order = MISSIONS.filter((m) => !done[m.id]);
  if (!order.length) return null;
  const idx = order.findIndex((m) => m.id === lastId);
  if (idx >= 0 && order.length > 1) return order[(idx + 1) % order.length];
  return order[0];
}
export function missionDoneCount(doneMap = {}) { return MISSIONS.filter((m) => !!doneMap[m.id]).length; }
