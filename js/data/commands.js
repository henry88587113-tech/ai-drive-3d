// 🚗 AI 드라이브 · 내비게이션 3D — 핵심 음성 명령 11종 해석기 (오프라인 0원 규칙 기반 · 한국어/English · 무공백 OK!)
// 예) "우회전" · "오른쪽으로가" · "turnright" · "go straight" · "왼쪽차선으로바꿔" · "makeauturn" · "멈춰" · "park"
// 우선순위: 차선변경 → 유턴 → 정지 → 천천히 → 경적 → 주차 → 직진 → 좌회전 → 우회전 → 출발
import { CMD_IDS } from './game.js?v=20261221-muse1';

export function normOf(s) {
  return String(s || '').toLowerCase()
    .replace(/[\s.,!?~'"“”‘’()\[\]{}·:;\/\\_\-–—]/g, '');
}

// 각 명령: 포함(contains) 키워드 + 정확히 일치(exact)해야 하는 짧은 키워드(오인식 방지)
const TABLE = [
  { cmd: 'laneLeft', kws: [
    '왼쪽차선', '왼차선', '좌측차선', '차선왼쪽', '차선을왼쪽', '차선변경왼쪽', '차선을좌측', '왼쪽으로차선', '왼쪽차선으로',
    'changelaneleft', 'changelanetoleft', 'moveleftlane', 'leftlane', 'lanetotheleft', 'gotoleftlane', 'changeleft',
  ] },
  { cmd: 'laneRight', kws: [
    '오른쪽차선', '오른차선', '우측차선', '차선오른쪽', '차선을오른쪽', '차선변경오른쪽', '차선을우측', '오른쪽으로차선', '오른쪽차선으로',
    'changelaneright', 'changelanetoright', 'moverightlane', 'rightlane', 'lanetotheright', 'gotorightlane', 'changeright',
  ] },
  { cmd: 'uturn', kws: [
    '유턴', '돌아', '돌려', '되돌아', '유턴해', '유턴요', '유턴하', '돌아가', '유튼', 'makeauturn', 'makeuturn', 'uturn', 'turnaround', 'turnback', 'turnabout',
  ] },
  { cmd: 'stop', kws: [
    '정지', '멈춰', '멈춤', '멈춰줘', '멈춰요', '멈추', '멈쳐', '스톱', '스탑', '정차', '브레이크', '잠깐', 'stop', 'halt', 'freeze', 'brake',
  ], exact: ['서', '서줘'] },
  { cmd: 'slow', kws: [
    '천천히', '천천이', '느리게', '서행', '슬로우', '살살', '조심', '조심히', 'slowdown', 'slow', 'slowly', 'careful', 'carefully', 'slower',
  ] },
  { cmd: 'honk', kws: [
    '빵빵', '경적', '빠앙', '빵', '빵하고', 'honk', 'beep', 'horn', 'toot',
  ] },
  { cmd: 'park', kws: [
    '주차', '주차해', '파킹', '파크', '세워', '세워줘', 'parking', 'park', 'pullover', 'pullin',
  ] },
  { cmd: 'straight', kws: [
    '직진', '직진해', '직진요', '앞으로', '곧장', '똑바로', '앞쪽', '계속가', '쭉가', '쭈욱', '스트레이트', '고스트레이트', 'gostraight', 'straight', 'forward', 'goforward', 'driveon', 'ahead', 'keepgoing',
  ] },
  { cmd: 'left', kws: [
    '좌회전', '왼쪽', '왼편', '좌측', '레프트', '턴레프트', '자회전', '좌해전', 'turnleft', 'goleft', 'left',
  ] },
  { cmd: 'right', kws: [
    '우회전', '오른쪽', '오른편', '우측', '오른', '라이트', '턴라이트', '우애전', '우해전', 'turnright', 'goright', 'right',
  ] },
  { cmd: 'go', kws: [
    '출발', '출발해', '가요', '가줘', '가세요', '가자', '움직여', '시작', 'go', 'start', 'drive', 'proceed', 'move', 'letsgo',
  ], exact: ['가', '고', '고고'] },
];

function kwsOf(entry) {
  const out = [];
  (entry.kws || []).forEach((k) => { const n = normOf(k); if (n) out.push({ kw: n, exact: false, raw: k }); });
  (entry.exact || []).forEach((k) => { const n = normOf(k); if (n) out.push({ kw: n, exact: true, raw: k }); });
  return out;
}
const TABLE_N = TABLE.map((e) => ({ cmd: e.cmd, list: kwsOf(e) }));

/** 문장 하나 해석 → { ok, cmd, keyword, raw, norm } */
export function parseCommand(raw) {
  const text = String(raw || '').trim();
  const norm = normOf(text);
  const fail = { ok: false, cmd: null, keyword: '', raw: text, norm };
  if (!norm) return fail;
  for (const entry of TABLE_N) {
    let best = null;
    for (const k of entry.list) {
      if (k.exact) {
        if (norm === k.kw && (!best || k.kw.length > best.kw.length)) best = k;
      } else if (norm.includes(k.kw) && (!best || k.kw.length > best.kw.length)) {
        best = k;
      }
    }
    if (best) return { ok: true, cmd: entry.cmd, keyword: best.raw, raw: text, norm };
  }
  return fail;
}

/** 명령 id 목록 (참고용) */
export const PARSER_CMDS = CMD_IDS;

/** 3개 구조 칩 보기 만들기: 정답 1 + 가짜 보기 2 (셔플) */
export function makeRescueChoices(cmd, distractors, rng = Math.random) {
  const two = (distractors && distractors.length ? distractors : ['straight', 'left']).slice(0, 2);
  const arr = [cmd, ...two].filter((c, i, a) => a.indexOf(c) === i);
  while (arr.length < 3) arr.push(arr.length === 1 ? 'straight' : 'right');
  const out = arr.slice(0, 3);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
