// 🚗 AI 드라이브 · 내비게이션 3D — 3D 도심 도로 운전 화면
// · ① 내비 따라 운전(안내 → 카운트다운 → 말/자판/버튼 → 부드럽게 실행) ② 자유 길찾기(목적지를 주고 스스로 말로 운전)
// · 실수/미응답 → "빵빵! 쿵!" 하트 -1 · 두 번 실수하면 큰 그림 칩 3개 구제 · 하트 0 → 재도전 팝업
// · 황금 표준: 모바일 3D 80%+ 오픈 · 상단 1줄 📍 지금 할 일 · 하단 슬림바 · 🐢 느리게(0.75배속·시간 제한 없음) 기본 ON
import { createStage, THREE } from '../three/engine.js?v=20261221-muse1';
import { createCity } from '../three/drive3d.js?v=20261221-muse1';
import { t, tFor, esc, setLang, getLang, LANGS } from '../core/i18n.js?v=20261221-muse1';
import { toast, ICON_X, openModal, closeModal } from '../core/ui.js?v=20261221-muse1';
import * as sfx from '../core/sfx.js?v=20261221-muse1';
import { speak, stopSpeak, unlockAudio } from '../core/tts.js?v=20261221-muse1';
import * as store from '../core/store.js?v=20261221-muse1';
import { speechSupported, createRecognizer, SPEECH_LANG } from '../core/voice.js?v=20261221-muse1';
import { reportWebGLError, showWebGLFallback, isWebGLError } from '../core/webgl-fallback.js?v=20261221-muse1';
import { langDropHtml, HUB_URL } from './common.js?v=20261221-muse1';
import { mountInstallButtons, triggerInstall } from '../core/pwa.js?v=20261221-muse1';
import {
  MISSIONS, MISSION_MAP, TOTAL_MISSIONS, DESTS, DEST_IDS, CMD_IDS, CMD_ICON, CMD_DISTRACTORS, FREE_DESTS, FREE_START, FREE_HINTS,
  navTextFor, praiseFor, failHintFor, BUMP_TEXT, initDriveState, buildManeuver, pathLength, pointAt,
  centerOf, stopLine, bayPoint, DIRV, rotLeft, rotRight, oppDir, yawOfDir, tierFor, pickMission, TIERS,
} from '../data/game.js?v=20261221-muse1';
import { parseCommand, makeRescueChoices } from '../data/commands.js?v=20261221-muse1';

const FREE_MODE = 'free', LISTEN_MODE = 'listen';

function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
function sameAt(a, b) { return !!a && !!b && a[0] === b[0] && a[1] === b[1]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function mountPlay(root, { query = {}, rerender } = {}) {
  let cleaned = false;
  const cleanups = [];

  const S = {
    lang: store.getLearningLang(),
    slow: store.getSlowMode(),
    playMode: query.mode === 'free' ? FREE_MODE : LISTEN_MODE,
    use2d: query.mode === '2d',
    mission: null, stepIndex: 0, round: 0, lastMissionId: null,
    phase: 'answer',             // answer | moving | rescue | retry | done | free | free-moving
    failsStep: 0, hearts: 3, missionFails: 0, missionRescues: 0, lastMode: 'key',
    rescue: null,
    countdown: { total: 5, remain: 5, running: false, deadline: 0, lastTick: 0 },
    listening: false,
    car: initDriveState(FREE_START),
    anim: null,
    free: { dest: null, hintShown: false, round: 0, atDest: false },
    playMsAcc: 0,
    panelExpanded: (typeof window !== 'undefined' ? window.innerWidth : 1200) > 980,
  };
  let city = null; let stage = null; let board = null; let recog = null;
  let raf2d = 0; let last2dTs = 0;

  // =====================================================================
  // 카운트다운 일시정지 (내비 음성 재생 중 · 마이크 듣는 중 → 완전 정지)
  // =====================================================================
  const CD_SPEECH_MAX_MS = 5000;        // 내비 음성이 아무리 길어도 최대 5초만 멈춤
  const cdPause = { reasons: {}, since: 0, speechTimer: 0 };
  let listenResumeTimer = 0;
  let voiceSess = 0;
  function countdownPaused() { return Object.keys(cdPause.reasons).length > 0; }
  function pauseCountdownFor(reason) {
    if (!cdPause.reasons[reason]) {
      if (!countdownPaused()) cdPause.since = performance.now();
      cdPause.reasons[reason] = true;
    }
    if (reason === 'speech') {
      clearTimeout(cdPause.speechTimer);
      cdPause.speechTimer = setTimeout(() => { resumeCountdownFor('speech'); }, CD_SPEECH_MAX_MS);
    }
  }
  function resumeCountdownFor(reason) {
    if (!cdPause.reasons[reason]) return;
    delete cdPause.reasons[reason];
    if (reason === 'speech') { clearTimeout(cdPause.speechTimer); cdPause.speechTimer = 0; }
    if (countdownPaused()) return;
    const now = performance.now();
    const held = cdPause.since ? Math.max(0, now - cdPause.since) : 0;
    cdPause.since = 0;
    if (held > 0 && S.countdown.running && S.phase === 'answer') S.countdown.deadline += held;
  }
  function resetCountdownPause() {
    clearTimeout(cdPause.speechTimer); cdPause.speechTimer = 0;
    cdPause.reasons = {}; cdPause.since = 0;
  }

  // =====================================================================
  // 화면 뼈대 (황금 표준 레이아웃)
  // =====================================================================
  root.innerHTML = `
  <div class="play-page pmode-listen notranslate" translate="no" id="pg-page">
    <div class="play-top">
      <a class="pt-btn pt-home" href="#/" id="pg-home" title="${esc(t('nav.hubHome'))}">🏠</a>
      <span class="pt-title">🚗 <span class="hide-sm">${esc(t('brand.short'))}</span></span>
      <span class="pt-pill hide-sm">🎯 <b id="pg-done">0</b>/${TOTAL_MISSIONS}</span>
      <a class="pt-pill pt-bagp" href="#/book" id="pg-book-link" title="${esc(t('nav.book'))}">🪪 <b id="pg-stamps">0</b></a>
      <span class="spacer"></span>
      <button type="button" class="pt-btn" id="pg-sound" aria-label="sound">${sfx.isMuted() ? '🔇' : '🔊'}</button>
      <span class="pt-install hide-sm" data-install-slot></span>
      <span class="pt-lang" id="pg-langbar">${langDropHtml()}</span>
    </div>

    <div class="play-stage" id="pg-stage">
      <div class="play-canvas-wrap" id="pg-canvas">
        ${S.use2d ? '' : '<canvas id="city-canvas" aria-label="3D 도심 도로"></canvas>'}
      </div>
      <div class="board2d hidden" id="board2d"></div>

      <div class="nav-task" id="pg-nav" role="status" aria-live="polite">
        <span class="nt-ico" aria-hidden="true">📍</span>
        <span class="nt-main" id="pg-nav-text"></span>
        <span class="nt-meta" id="pg-nav-meta"></span>
      </div>

      <div class="countdown" id="pg-countdown" hidden>
        <div class="cd-ring"><b id="pg-cd-num">5</b><small id="pg-cd-unit">${esc(t('common.sec'))}</small></div>
        <div class="cd-bar"><i id="pg-cd-fill"></i></div>
      </div>

      <div class="hud-row" id="pg-hudrow">
        <div class="learn-lang" role="group" aria-label="Learning language">
          <button type="button" class="ll-btn" data-learn="ko" id="pg-learn-ko"></button>
          <button type="button" class="ll-btn" data-learn="en" id="pg-learn-en"></button>
        </div>
        <div class="hud-right">
          <span class="hearts" id="pg-hearts" role="img" aria-label="hearts">❤️❤️❤️</span>
          <button type="button" class="hud-pill slow-btn" id="pg-slow" aria-label="slow"></button>
        </div>
      </div>

      <div class="mission-card" id="pg-missioncard">
        <div class="mc-top"><span class="mc-kicker" id="pg-mc-kicker"></span><span class="mc-round" id="pg-mc-round"></span></div>
        <div class="mc-phrase" id="pg-mc-phrase"></div>
        <div class="mc-hint" id="pg-mc-hint"></div>
      </div>

      <div class="dock-area" id="pg-dockarea">
        <div class="assistant-bubble hide" id="pg-bubble" role="status" aria-live="polite"></div>
        <div class="rescue-box hidden" id="pg-rescue">
          <div class="rescue-head"><b id="pg-rescue-title"></b><span id="pg-rescue-sub"></span></div>
          <div class="rescue-chips" id="pg-rescue-chips"></div>
        </div>
        <div class="mode-dock" id="pg-dock">
          <div class="dock-listen">
            <button type="button" class="btn-listen" id="pg-listen"><b id="pg-listen-b"></b><small id="pg-listen-s"></small></button>
            <button type="button" class="btn-mic" id="pg-mic"><span class="mic-ico" aria-hidden="true">🎤</span><span class="mic-txt"><b id="pg-mic-b"></b><small id="pg-mic-s"></small></span></button>
          </div>
          <div class="vcmd-row">
            <input type="text" class="vcmd-input" id="pg-cmd-input" maxlength="120" autocomplete="off" spellcheck="false" enterkeyhint="send">
            <button type="button" class="vcmd-send" id="pg-cmd-send">▶</button>
          </div>
          <div class="vcmd-chips" id="pg-chips"></div>
        </div>
      </div>

      <div class="complete-card hidden" id="pg-completecard"></div>
      <div class="retry-card hidden" id="pg-retrycard"></div>
    </div>

    <div class="panel-slim" id="pg-panelslim">
      <div class="ps-modes" role="tablist" aria-label="Driving mode">
        <button type="button" class="ps-mode" data-pmode="listen" id="pg-pm-listen"></button>
        <button type="button" class="ps-mode" data-pmode="free" id="pg-pm-free"></button>
      </div>
      <button type="button" class="ps-toggle" id="pg-panel-toggle" aria-expanded="false">
        <span class="ps-text" id="pg-panelslim-text"></span>
        <span class="ps-act" id="pg-panelslim-act"></span>
      </button>
    </div>
    <div class="play-panel" id="pg-panel"></div>
  </div>`;

  const $ = (s) => root.querySelector(s);
  const el = {
    page: $('#pg-page'), stage: $('#pg-stage'), canvas: $('#city-canvas'), board2d: $('#board2d'),
    nav: $('#pg-nav'), navText: $('#pg-nav-text'), navMeta: $('#pg-nav-meta'),
    done: $('#pg-done'), stamps: $('#pg-stamps'), sound: $('#pg-sound'), langbar: $('#pg-langbar'),
    countdown: $('#pg-countdown'), cdNum: $('#pg-cd-num'), cdUnit: $('#pg-cd-unit'), cdFill: $('#pg-cd-fill'),
    hudrow: $('#pg-hudrow'), learnKo: $('#pg-learn-ko'), learnEn: $('#pg-learn-en'), hearts: $('#pg-hearts'), slow: $('#pg-slow'),
    missionCard: $('#pg-missioncard'), mcKicker: $('#pg-mc-kicker'), mcRound: $('#pg-mc-round'), mcPhrase: $('#pg-mc-phrase'), mcHint: $('#pg-mc-hint'),
    bubble: $('#pg-bubble'), rescue: $('#pg-rescue'), rescueTitle: $('#pg-rescue-title'), rescueSub: $('#pg-rescue-sub'), rescueChips: $('#pg-rescue-chips'),
    dock: $('#pg-dock'), listen: $('#pg-listen'), listenB: $('#pg-listen-b'), listenS: $('#pg-listen-s'), mic: $('#pg-mic'), micB: $('#pg-mic-b'), micS: $('#pg-mic-s'),
    cmdInput: $('#pg-cmd-input'), cmdSend: $('#pg-cmd-send'), chips: $('#pg-chips'),
    completeCard: $('#pg-completecard'), retryCard: $('#pg-retrycard'),
    panelSlim: $('#pg-panelslim'), pmListen: $('#pg-pm-listen'), pmFree: $('#pg-pm-free'), panelToggle: $('#pg-panel-toggle'), panel: $('#pg-panel'),
    psText: $('#pg-panelslim-text'), psAct: $('#pg-panelslim-act'),
  };
  if (S.use2d) el.page.classList.add('is-2d');

  // 첫 사용자 동작에서 오디오 잠금 해제 (모바일 자동재생 정책)
  const unlockOnce = () => { try { unlockAudio(); } catch (_) {} };
  root.addEventListener('pointerdown', unlockOnce, { capture: true });
  root.addEventListener('keydown', unlockOnce, { capture: true });

  // =====================================================================
  // 2D 미니맵 운전 보드 (WebGL 없이 안전 우회)
  // =====================================================================
  const MAP = { x: (x) => ((x + 52) / 104) * 100, z: (z) => ((z + 52) / 104) * 100 };
  const ROADS_2D = [-24, 0, 24];
  const boardSigForce = new Map();
  const boardT0 = Date.now();
  const b2 = { car: null, arrow: null, ped: null, bus: null, constr: null, ring: null, destTiles: {} };
  let board2dSignalTimer = 0;
  function mount2DBoard() {
    el.board2d.classList.remove('hidden');
    let html = `<div class="b2d-map" id="b2d-map"><div class="b2d-pad"></div>`;
    // 인도
    [-24, 0, 24].forEach((r) => {
      html += `<div class="b2d-walk v" style="left:${MAP.x(r - 6)}%;width:${(12 / 104) * 100}%"></div>`;
      html += `<div class="b2d-walk h" style="top:${MAP.z(r - 6)}%;height:${(12 / 104) * 100}%"></div>`;
    });
    // 도로
    [-24, 0, 24].forEach((r) => {
      html += `<div class="b2d-road v" style="left:${MAP.x(r - 4)}%;width:${(8 / 104) * 100}%"></div>`;
      html += `<div class="b2d-road h" style="top:${MAP.z(r - 4)}%;height:${(8 / 104) * 100}%"></div>`;
    });
    // 사거리 + 신호등 점 (남북 ns · 동서 ew 두 표시가 항상 서로 반대 색 → 한 색만 켜짐)
    ROADS_2D.forEach((cx, i) => ROADS_2D.forEach((cz, j) => {
      html += `<div class="b2d-cross" style="left:${MAP.x(cx - 4)}%;top:${MAP.z(cz - 4)}%;width:${(8 / 104) * 100}%;height:${(8 / 104) * 100}%"></div>`;
      html += `<span class="b2d-sig" data-at="${i},${j}" data-axis="ns" style="left:${MAP.x(cx + 5)}%;top:${MAP.z(cz + 5)}%">🟢</span>`;
      html += `<span class="b2d-sig" data-at="${i},${j}" data-axis="ew" style="left:${MAP.x(cx - 5)}%;top:${MAP.z(cz - 5)}%">🔴</span>`;
    }));
    // 주차 베이 + 목적지 타일
    DEST_IDS.forEach((id) => {
      const d = DESTS[id];
      html += `<div class="b2d-bay" data-dest="${id}" style="left:${MAP.x(d.bay.x)}%;top:${MAP.z(d.bay.z)}%">P</div>`;
      html += `<div class="b2d-dest" data-dest="${id}" style="left:${MAP.x(d.coord.x)}%;top:${MAP.z(d.coord.z)}%;--c:${d.accent}"><span>${d.emoji}</span><b>${esc(t(d.nameKey))}</b></div>`;
    });
    html += `<div class="b2d-ring hidden" id="b2d-ring"></div>`;
    html += `<div class="b2d-arrow hidden" id="b2d-arrow"></div>`;
    html += `<div class="b2d-constr hidden" id="b2d-constr">🚧</div>`;
    html += `<div class="b2d-bus hidden" id="b2d-bus">🚌</div>`;
    html += `<div class="b2d-ped hidden" id="b2d-ped">🚶</div>`;
    html += `<div class="b2d-car" id="b2d-car"><i class="b2dc-nose"></i><i class="b2dc-win"></i></div>`;
    html += `</div>`;
    html += `<div class="b2d-hint" id="b2d-hint">🗺️ ${esc(t('play.2dBadge'))} · ${esc(t('play.2dHint'))}</div>`;
    el.board2d.innerHTML = html;
    const mapEl = el.board2d.querySelector('#b2d-map');
    const sizeMap = () => {
      const r = el.stage.getBoundingClientRect();
      const sz = Math.max(200, Math.floor(Math.min(r.width, r.height)));
      mapEl.style.width = sz + 'px'; mapEl.style.height = sz + 'px';
    };
    sizeMap();
    window.addEventListener('resize', sizeMap);
    cleanups.push(() => window.removeEventListener('resize', sizeMap));
    b2.car = el.board2d.querySelector('#b2d-car');
    b2.arrow = el.board2d.querySelector('#b2d-arrow');
    b2.ped = el.board2d.querySelector('#b2d-ped');
    b2.bus = el.board2d.querySelector('#b2d-bus');
    b2.constr = el.board2d.querySelector('#b2d-constr');
    b2.ring = el.board2d.querySelector('#b2d-ring');
    board2dSignalTimer = setInterval(() => {
      const cyc = ((Date.now() - boardT0) / 1000) % 16;
      let ns = 'green', ew = 'red';
      if (cyc >= 7 && cyc < 8.5) { ns = 'yellow'; ew = 'red'; }
      else if (cyc >= 8.5 && cyc < 14.5) { ns = 'red'; ew = 'green'; }
      else if (cyc >= 14.5) { ns = 'red'; ew = 'yellow'; }
      el.board2d.querySelectorAll('.b2d-sig').forEach((s) => {
        const f = boardSigForce.get(s.dataset.at || '');
        const st = s.dataset.axis === 'ns' ? (f && f.ns ? f.ns : ns) : (f && f.ew ? f.ew : ew);
        s.textContent = st === 'green' ? '🟢' : st === 'yellow' ? '🟡' : '🔴';
      });
    }, 400);
    cleanups.push(() => clearInterval(board2dSignalTimer));
    board = {
      setHint(kind, x, z, yaw) {
        if (!kind) { b2.arrow.classList.add('hidden'); return; }
        const icon = { arrow: '⬆️', uturn: '↩️', stop: '🛑', go: '▶️', slow: '⚠️', honk: '📣', park: '🅿️', lane: '⬆️' }[kind] || '⬆️';
        b2.arrow.textContent = icon;
        b2.arrow.style.left = MAP.x(x) + '%'; b2.arrow.style.top = MAP.z(z) + '%';
        b2.arrow.style.setProperty('--deg', `${Math.round((Math.PI - yaw) * 180 / Math.PI)}deg`);
        b2.arrow.classList.remove('hidden');
      },
      hideHint() { b2.arrow.classList.add('hidden'); },
      setDestination(destId) {
        if (!destId || !DESTS[destId]) { b2.ring.classList.add('hidden'); return; }
        const d = DESTS[destId];
        b2.ring.style.left = MAP.x(d.bay.x) + '%'; b2.ring.style.top = MAP.z(d.bay.z) + '%'; b2.ring.classList.remove('hidden');
      },
      showPedestrian(at, dir) {
        const c = centerOf(at); const v = DIRV[dir];
        b2.ped.style.left = MAP.x(c.x - v[0] * 4.9) + '%'; b2.ped.style.top = MAP.z(c.z - v[1] * 4.9) + '%';
        b2.ped.dataset.cx = c.x - v[0] * 4.9; b2.ped.dataset.cz = c.z - v[1] * 4.9; b2.ped.dataset.t = '0';
        b2.ped.classList.remove('hidden');
      },
      hidePedestrian() { b2.ped.classList.add('hidden'); },
      setConstruction(x, z) { b2.constr.style.left = MAP.x(x) + '%'; b2.constr.style.top = MAP.z(z) + '%'; b2.constr.classList.remove('hidden'); },
      clearConstruction() { b2.constr.classList.add('hidden'); },
      showBusAhead(x, z) { b2.bus.style.left = MAP.x(x) + '%'; b2.bus.style.top = MAP.z(z) + '%'; b2.bus.classList.remove('hidden'); b2.bus.dataset.x0 = x; b2.bus.dataset.z0 = z; },
      busHonk() { b2.bus.dataset.honk = '1'; setTimeout(() => { if (b2.bus) b2.bus.classList.add('hidden'); }, 900); },
      hideBus() { b2.bus.classList.add('hidden'); },
      bounce() { b2.car.classList.remove('bounce'); void b2.car.offsetWidth; b2.car.classList.add('bounce'); },
      honkWaves() { b2.car.classList.remove('honk'); void b2.car.offsetWidth; b2.car.classList.add('honk'); },
      setSignal(at, axisState) { if (!at) return; boardSigForce.set(at.join(','), axisState ? { ...axisState } : null); },
      clearAllSignals() { boardSigForce.clear(); },
    };
  }
  function update2D(dt) {
    if (!b2.car) return;
    b2.car.style.left = MAP.x(S.car.x) + '%'; b2.car.style.top = MAP.z(S.car.z) + '%';
    b2.car.style.setProperty('--deg', `${(Math.PI - S.car.yaw) * 180 / Math.PI}deg`);
    if (b2.ped && !b2.ped.classList.contains('hidden')) {
      const t0 = Number(b2.ped.dataset.t || 0) + dt; b2.ped.dataset.t = String(t0);
      const cyc = (t0 % 3.4) / 3.4; const tri = cyc < 0.5 ? cyc * 2 : 2 - cyc * 2;
      const cx = Number(b2.ped.dataset.cx), cz = Number(b2.ped.dataset.cz);
      b2.ped.style.left = MAP.x(cx + (tri - 0.5) * 8.8) + '%'; b2.ped.style.top = MAP.z(cz + (tri - 0.5) * 3.4) + '%';
    }
    if (b2.bus && b2.bus.dataset.honk === '1') {
      const x0 = Number(b2.bus.dataset.x0 || 0); const cz = Number(b2.bus.dataset.z0 || 0);
      b2.bus.style.left = MAP.x(x0 + 6) + '%'; b2.bus.style.top = MAP.z(cz) + '%';
      b2.bus.dataset.honk = '0';
    }
  }

  // =====================================================================
  // 3D 스테이지
  // =====================================================================
  function visApi() { return city || board; }
  function setup3D() {
    try {
      stage = createStage(el.canvas, { shadowSize: 1024, pixelRatioCap: 1.25 });
    } catch (err) {
      if (!isWebGLError(err)) throw err;
      reportWebGLError(err);
      showWebGLFallback(root, {
        error: err,
        onRetry: () => location.reload(),
        on2d: () => { location.hash = '#/play?mode=2d'; if (location.hash === '#/play?mode=2d') rerender && rerender(); },
      });
      return false;
    }
    stage.resize();
    if (query.low === '1') { try { stage.setLowQuality(true); } catch (_) {} }
    city = createCity(stage);
    try { city.setDestNames(cityDestNames()); } catch (_) {}
    stage.addUpdate((dt) => tick(dt));
    stage.start();
    return true;
  }

  // =====================================================================
  // 말풍선 · UI 도우미
  // =====================================================================
  let bubbleTimer = 0;
  function setBubble(text, kind = 'info', ms = 3600) {
    el.bubble.textContent = text || '';
    el.bubble.className = 'assistant-bubble' + (text ? '' : ' hide') + (text ? ' b-' + kind : '');
    clearTimeout(bubbleTimer);
    if (text) bubbleTimer = setTimeout(() => { el.bubble.classList.add('hide'); }, ms);
  }
  function hideBubble() { clearTimeout(bubbleTimer); el.bubble.classList.add('hide'); el.bubble.textContent = ''; }
  function hideRescue() { el.rescue.classList.add('hidden'); el.rescueChips.innerHTML = ''; S.rescue = null; }
  function hideComplete() { el.completeCard.classList.add('hidden'); el.completeCard.innerHTML = ''; }
  function hideRetry() { el.retryCard.classList.add('hidden'); el.retryCard.innerHTML = ''; }
  function clearOverlays() { hideComplete(); hideRetry(); hideRescue(); hideBubble(); el.page.classList.remove('is-done'); }
  function setBumpFlash() {
    el.nav.classList.remove('bump'); void el.nav.offsetWidth; el.nav.classList.add('bump');
  }

  let ttsSeq = 0;
  function speakSafe(text, lang = S.lang, { rate, tag } = {}) {
    const r = rate ?? (S.slow ? 0.75 : 1.0);
    const seq = ++ttsSeq;
    try { window.__adLastTtsUi = { text: String(text || '').slice(0, 140), lang, rate: r, tag: tag || '', seq, ts: Date.now() }; } catch (_) {}
    // 🛑 내비 음성이 다 말할 때까지 카운트다운 완전 일시정지 (최대 5초 안전 타임아웃)
    pauseCountdownFor('speech');
    const done = () => { if (seq === ttsSeq) resumeCountdownFor('speech'); };
    let p;
    try { p = speak(text, lang, { rate: r, tag }); } catch (_) { done(); return Promise.resolve(false); }
    return Promise.resolve(p).then((ok) => { done(); return ok; }, () => { done(); return false; });
  }

  // =====================================================================
  // 단계 표시 · 비주얼
  // =====================================================================
  function isFree() { return S.playMode === FREE_MODE; }
  function currentStep() { return S.mission ? S.mission.steps[S.stepIndex] : null; }
  function destIdNow() { return isFree() ? S.free.dest : (S.mission ? S.mission.dest : null); }

  function clearTransientVisuals() {
    const v = visApi(); if (!v) return;
    v.hideHint(); v.hidePedestrian(); v.clearConstruction(); v.hideBus(); v.clearAllSignals();
  }

  // 3D 간판·목적지 라벨을 화면 언어에 맞춥니다 (영문 화면에 한글 간판 누출 0)
  function cityDestNames() { const o = {}; DEST_IDS.forEach((id) => { o[id] = t(`dest.${id}`); }); return o; }
  function cityDestLabel(id) {
    const d = DESTS[id]; if (!d) return '';
    const l = getLang();
    if (l === 'ko') return d.parkName.ko;
    if (l === 'en') return d.parkName.en;
    return `${t(d.nameKey)} · P`;
  }
  function applyCityLang() {
    if (city) { try { city.setDestNames(cityDestNames()); } catch (_) {} }
    if (el.board2d) {
      el.board2d.querySelectorAll('.b2d-dest').forEach((n) => {
        const b = n.querySelector('b'); const id = n.dataset.dest;
        if (b && DESTS[id]) b.textContent = t(DESTS[id].nameKey);
      });
    }
    const v = visApi();
    if (v && destIdNow()) {
      if (S.phase === 'answer' && S.mission) setupStepVisuals(currentStep());
      else if (isFree()) v.setDestination(destIdNow(), cityDestLabel(destIdNow()));
    }
  }

  function setupStepVisuals(step) {
    const v = visApi(); if (!v) return;
    clearTransientVisuals();
    v.setDestination(destIdNow(), cityDestLabel(destIdNow()));
    const c = S.car; const C = centerOf(c.at); const vv = DIRV[c.dir];
    const yawDir = yawOfDir(c.dir);
    if (!step) return;
    const cmd = step.cmd;
    if (cmd === 'left' || cmd === 'right' || cmd === 'straight' || cmd === 'uturn') {
      const nd = cmd === 'left' ? rotLeft(c.dir) : cmd === 'right' ? rotRight(c.dir) : cmd === 'uturn' ? oppDir(c.dir) : c.dir;
      if (cmd === 'uturn') v.setHint('uturn', C.x, C.z, yawDir);
      else v.setHint('arrow', C.x, C.z, yawOfDir(nd));
    } else if (cmd === 'go') {
      v.setHint('go', C.x, C.z, yawDir);
      const axis = (c.dir === 'N' || c.dir === 'S') ? 'ns' : 'ew'; const other = axis === 'ns' ? 'ew' : 'ns';
      v.setSignal(c.at, { [axis]: 'green', [other]: 'red' });
    } else if (cmd === 'slow') {
      v.setHint('slow', c.x + vv[0] * 7.5, c.z + vv[1] * 7.5, yawDir);
      const r = [-vv[1], vv[0]];
      v.setConstruction(c.x + vv[0] * 12 + r[0] * 2.8, c.z + vv[1] * 12 + r[1] * 2.8, yawDir);
    } else if (cmd === 'stop') {
      v.setHint('stop', c.x + vv[0] * 3.4, c.z + vv[1] * 3.4, yawDir);
      if (step.kind === 'red') {
        const axis = (c.dir === 'N' || c.dir === 'S') ? 'ns' : 'ew'; const other = axis === 'ns' ? 'ew' : 'ns';
        v.setSignal(c.at, { [axis]: 'red', [other]: 'green' });
      } else if (step.kind === 'ped') {
        v.showPedestrian(c.at, c.dir);
      }
    } else if (cmd === 'honk') {
      v.setHint('honk', c.x + vv[0] * 6.5, c.z + vv[1] * 6.5, yawDir);
      v.showBusAhead(c.x + vv[0] * 11, c.z + vv[1] * 11, yawDir);
    } else if (cmd === 'laneLeft' || cmd === 'laneRight') {
      const lv = cmd === 'laneLeft' ? -1 : 1;
      v.setHint('arrow', c.x + vv[0] * 3.2 + (-vv[1]) * lv * 3.4, c.z + vv[1] * 3.2 + (vv[0]) * lv * 3.4, yawDir - lv * 0.7);
    } else if (cmd === 'park') {
      const d = DESTS[destIdNow()];
      if (d) v.setHint('park', d.bay.x, d.bay.z, yawDir);
    }
  }

  function setupFreeVisuals() {
    const v = visApi(); if (!v) return;
    clearTransientVisuals();
    v.setDestination(S.free.dest, cityDestLabel(S.free.dest));
  }

  // =====================================================================
  // UI 갱신
  // =====================================================================
  function heartsStr(n) { return '❤️'.repeat(Math.max(0, n)) + '🤍'.repeat(Math.max(0, 3 - n)); }
  function updateCounts() {
    const st = store.loadState();
    el.done.textContent = String(store.getDoneCount(st));
    el.stamps.textContent = String(Object.values(st.stamps || {}).filter(Boolean).length);
  }
  function updateHearts() { el.hearts.textContent = heartsStr(S.hearts); el.hearts.dataset.n = String(S.hearts); }
  function updateLangUi() {
    el.learnKo.innerHTML = `${esc(t('play.langKo'))} <small>${esc(t('play.langKoSub'))}</small>`;
    el.learnEn.innerHTML = `${esc(t('play.langEn'))} <small>${esc(t('play.langEnSub'))}</small>`;
    el.learnKo.classList.toggle('on', S.lang === 'ko');
    el.learnEn.classList.toggle('on', S.lang === 'en');
  }
  function updateSlowUi() {
    el.slow.textContent = S.slow ? t('play.slowOn') : t('play.slowOff');
    el.slow.classList.toggle('on', S.slow);
  }
  function updateModeUi() {
    el.page.classList.toggle('pmode-listen', !isFree());
    el.page.classList.toggle('pmode-free', isFree());
    el.pmListen.textContent = t('play.modeListen');
    el.pmFree.textContent = t('play.modeFree');
    el.pmListen.classList.toggle('on', !isFree());
    el.pmFree.classList.toggle('on', isFree());
  }
  function updateStaticLabels() {
    el.cdUnit.textContent = t('common.sec');
    el.listenB.textContent = t('play.listen');
    el.listenS.textContent = t('play.listenSub');
    el.micB.textContent = t('play.speak');
    el.micS.textContent = t('play.speakSub');
    el.cmdInput.placeholder = t('play.cmdPlaceholder');
    el.cmdSend.setAttribute('aria-label', t('play.cmdSend'));
    el.cmdSend.textContent = '▶';
    el.rescueTitle.textContent = t('play.rescueTitle');
    el.rescueSub.textContent = t('play.rescueSub');
    el.psAct.textContent = S.panelExpanded ? t('play.panelHide') : t('play.panelShow');
    el.nav.querySelector('.nt-ico').textContent = isFree() ? '🧠' : '📍';
    if (S.use2d && el.board2d.querySelector('#b2d-hint')) el.board2d.querySelector('#b2d-hint').textContent = `🗺️ ${t('play.2dBadge')} · ${t('play.2dHint')}`;
  }

  function navAndCardText() {
    let nav = '', meta = '', kicker = '', round = '', phrase = '', hint = '';
    if (isFree()) {
      const destName = tFor(S.lang, DESTS[S.free.dest].nameKey);
      nav = S.free.atDest ? tFor(S.lang, 'play.freeArriveNav') : tFor(S.lang, 'play.freeNav', { dest: destName });
      meta = '🧠';
      kicker = t('play.freeTitle');
      round = `${S.free.round || 1}`;
      phrase = nav;
      hint = t('book.legend');
    } else if (S.mission) {
      const step = currentStep();
      nav = step ? navTextFor(step, S.lang) : '';
      meta = `${S.stepIndex + 1}/${S.mission.steps.length}`;
      kicker = `${t('play.mission')} · ${t(`mission.${S.mission.id}.title`)}`;
      round = `${S.round}`;
      phrase = nav;
      hint = t(`mission.${S.mission.id}.hint`);
      if (S.phase === 'rescue') { nav = `${t('play.rescueTitle')}`; }
    } else {
      nav = t('play.allDoneTitle'); meta = '';
    }
    return { nav, meta, kicker, round, phrase, hint };
  }

  function updateNavCard() {
    const x = navAndCardText();
    el.navText.textContent = x.nav;
    el.navMeta.textContent = x.meta;
    el.nav.classList.toggle('is-done', S.phase === 'done');
    el.mcKicker.textContent = x.kicker;
    el.mcRound.textContent = x.round;
    el.mcPhrase.textContent = x.phrase;
    el.mcHint.textContent = x.hint;
    el.psText.textContent = isFree() ? `🧠 ${t('play.freeTitle')} · ${t(DESTS[S.free.dest] ? DESTS[S.free.dest].nameKey : 'dest.cafe')}` : (S.mission ? `📍 ${t(`mission.${S.mission.id}.title`)}` : '📍');
  }

  function renderChips() {
    const items = CMD_IDS.map((c) => {
      const label = tFor(S.lang, `cmd.${c}.name`);
      return `<button type="button" class="vcmd-chip" data-cmd="${c}" data-text="${esc(label)}">${CMD_ICON[c]} ${esc(label)}</button>`;
    }).join('');
    el.chips.innerHTML = items;
    el.chips.querySelectorAll('.vcmd-chip').forEach((b) => {
      b.addEventListener('click', () => { sfx.sfxTap(); unlockOnce(); handleCommand([b.dataset.text], 'click', b.dataset.text); });
    });
  }

  function applyPanelUi() {
    const narrow = window.innerWidth <= 980;
    el.panel.classList.toggle('desktop', !narrow);
    el.panel.classList.toggle('m-collapsed', !S.panelExpanded);
    el.panel.classList.toggle('open', narrow && S.panelExpanded);
    el.panelSlim.classList.toggle('is-open', narrow && S.panelExpanded);
    el.panelToggle.setAttribute('aria-expanded', S.panelExpanded ? 'true' : 'false');
    el.psAct.textContent = S.panelExpanded ? t('play.panelHide') : t('play.panelShow');
    el.missionCard.classList.toggle('desk-hidden', !narrow && !isFree());
  }

  function renderPanel() {
    if (isFree()) {
      const d = DESTS[S.free.dest];
      const nm = t(d.nameKey);
      const hintCmds = FREE_HINTS[S.free.dest] || [];
      const hintHtml = S.free.hintShown ? `<div class="pp-cmd-sug"><div class="pp-cmd-label">${esc(t('play.freeHintLabel'))}</div><div class="pp-steps">${hintCmds.map((c, i) => `<div class="pp-step"><span class="pp-st-n">${i + 1}</span><span class="pp-st-emoji">${CMD_ICON[c]}</span><span class="pp-st-txt"><b>${esc(t(`cmd.${c}.name`))}</b> <small>${esc(tFor(S.lang, `cmd.${c}.name`))}</small></span></div>`).join('')}</div></div>` : '';
      el.panel.innerHTML = `
        <div class="pp-head">
          <span class="pp-kicker">🧠 ${esc(t('play.modeFree'))} · ${esc(t('stamp.progress', { d: store.getDoneCount() }))}</span>
          <h2>${d.emoji} ${esc(nm)}</h2>
        </div>
        <div class="pp-say">${esc(tFor(S.lang, 'play.freeNav', { dest: tFor(S.lang, d.nameKey) }))}</div>
        <div class="pp-btn-row">
          <button type="button" class="btn btn-blue btn-sm" data-pp="listen">${esc(t('play.listen').replace('🔊 ', '🔊 '))}</button>
          <button type="button" class="btn btn-white btn-sm" data-pp="hint">${esc(S.free.hintShown ? t('play.freeHintHide') : t('play.freeHintShow'))}</button>
        </div>
        ${hintHtml}
        <div class="pp-hint">💡 ${esc(t('book.legend'))}</div>
        <div class="pp-links">
          <a href="#/book">${esc(t('nav.book'))}</a>
          <a href="${HUB_URL}" target="_blank" rel="noopener">${esc(t('nav.hub'))}</a>
        </div>`;
    } else if (S.mission) {
      const step = currentStep();
      const total = S.mission.steps.length;
      const stepRows = S.mission.steps.map((st, i) => {
        const cls = i < S.stepIndex ? 'done' : i === S.stepIndex ? 'cur' : 'todo';
        return `<div class="pp-step ${cls}"><span class="pp-st-n">${i < S.stepIndex ? '✅' : i + 1}</span><span class="pp-st-emoji">${CMD_ICON[st.cmd]}</span><span class="pp-st-txt"><b>${esc(t(`cmd.${st.cmd}.name`))}</b> <small>${esc(tFor(S.lang, `cmd.${st.cmd}.name`))}</small></span></div>`;
      }).join('');
      el.panel.innerHTML = `
        <div class="pp-head">
          <span class="pp-kicker">🎯 ${esc(t('play.mission'))} ${S.round} / ${TOTAL_MISSIONS} · ✅ ${store.getDoneCount()}</span>
          <h2>${esc(t(`mission.${S.mission.id}.title`))}</h2>
        </div>
        <div class="pp-say">“${esc(step ? navTextFor(step, S.lang) : '')}”</div>
        <div class="pp-btn-row">
          <button type="button" class="btn btn-blue btn-sm" data-pp="listen">${esc(t('play.listen'))}${S.slow ? ' (0.75×)' : ''}</button>
          <span class="pp-step-i">${esc(t('play.stepN', { i: S.stepIndex + 1, n: total }))}</span>
        </div>
        <div class="pp-steps">${stepRows}</div>
        <div class="pp-hint">💡 ${esc(t(`mission.${S.mission.id}.hint`))}</div>
        <div class="pp-links">
          <a href="#/book">${esc(t('nav.book'))}</a>
          <a href="${HUB_URL}" target="_blank" rel="noopener">${esc(t('nav.hub'))}</a>
        </div>`;
    } else {
      el.panel.innerHTML = `<div class="pp-empty">${esc(t('play.allDoneTitle'))}</div>`;
    }
    el.panel.querySelectorAll('[data-pp]').forEach((b) => b.addEventListener('click', () => {
      sfx.sfxTap(); unlockOnce();
      if (b.dataset.pp === 'listen') onListen();
      else if (b.dataset.pp === 'hint') { S.free.hintShown = !S.free.hintShown; renderPanel(); }
    }));
  }

  function updateAll() {
    updateStaticLabels(); updateLangUi(); updateSlowUi(); updateModeUi(); updateHearts(); updateCounts();
    updateNavCard(); renderChips(); renderPanel(); applyPanelUi(); updateCountdownUi();
  }

  // 카운트다운 표시
  function updateCountdownUi() {
    const active = S.phase === 'answer' && S.countdown.running;
    el.countdown.hidden = !active;
    el.page.classList.toggle('is-untimed', !active);
    if (!active) return;
    const remain = Math.max(0, S.countdown.remain);
    el.cdNum.textContent = String(Math.max(0, Math.ceil(remain)));
    el.cdFill.style.width = `${clamp((remain / S.countdown.total) * 100, 0, 100)}%`;
    el.countdown.classList.toggle('urgent', remain <= 2);
  }

  // =====================================================================
  // 내비 안내 · 듣기
  // =====================================================================
  function currentNavText() {
    if (isFree()) {
      const destName = tFor(S.lang, DESTS[S.free.dest].nameKey);
      return S.free.atDest ? tFor(S.lang, 'play.freeArriveNav') : tFor(S.lang, 'play.freeNav', { dest: destName });
    }
    const step = currentStep();
    return step ? navTextFor(step, S.lang) : '';
  }
  function announce(step) {
    const text = navTextFor(step, S.lang);
    speakSafe(text, S.lang, { rate: S.slow ? 0.75 : 1.0, tag: 'nav' });
  }
  function onListen(auto = false) {
    if (S.phase === 'moving' || S.phase === 'done' || S.phase === 'free-moving' || S.phase === 'retry') return;
    if (!auto) { sfx.sfxTap(); unlockOnce(); }
    if (!auto) { el.listen.classList.remove('pulse'); void el.listen.offsetWidth; el.listen.classList.add('pulse'); }
    speakSafe(currentNavText(), S.lang, { rate: 0.75, tag: 'listen' });
  }

  // =====================================================================
  // 카운트다운 · 실패 · 구제 · 재도전
  // =====================================================================
  const NORMAL_LIMIT_SEC = 30; // 보통 모드: 초1·70대도 여유 있게 답할 수 있는 넉넉한 30초
  function startCountdown() {
    if (S.slow) {
      // 🐢 느리게 ON = 시간 제한 없음(무제한 연습): 타이머가 줄지 않고 시간 초과 실패도 없어요.
      S.countdown.total = 0; S.countdown.remain = 0; S.countdown.lastTick = 0; S.countdown.running = false;
      updateCountdownUi();
      return;
    }
    const total = NORMAL_LIMIT_SEC;
    S.countdown.total = total; S.countdown.remain = total; S.countdown.lastTick = Math.ceil(total);
    S.countdown.deadline = performance.now() + total * 1000;
    if (countdownPaused()) cdPause.since = performance.now(); // 멈춘 상태에서 새로 시작해도 꺼진 시점부터 정확히 재개
    S.countdown.running = true;
    updateCountdownUi();
  }
  function handleTimeout() {
    if (S.phase !== 'answer') return;
    const step = currentStep(); if (!step) return;
    S.countdown.running = false;
    failStep('timeout', 'timeout', 'voice', '');
  }

  function failStep(reason, wrongCmd, mode, text) {
    const step = currentStep(); if (!step) return;
    S.failsStep += 1; S.hearts = Math.max(0, S.hearts - 1); S.missionFails += 1;
    store.recordFail({ expected: step.cmd, wrongCmd: wrongCmd || 'timeout', mode, missionId: S.mission ? S.mission.id : null, stepIndex: S.stepIndex, lang: S.lang, text: text || '' });
    S.countdown.running = false;
    sfx.sfxBump();
    const v = visApi(); if (v) v.bounce();
    setBumpFlash();
    updateHearts(); updateCountdownUi();
    const bump = BUMP_TEXT[S.lang] || BUMP_TEXT.ko;
    const hint = failHintFor(step.cmd, S.lang);
    setBubble(`${bump} ${hint}`, 'hint', 3200);
    speakSafe(`${bump} ${hint}`, S.lang, { rate: S.slow ? 0.85 : 1.0, tag: 'fail' });
    if (S.hearts <= 0) { showRetryCard(); return; }
    if (S.failsStep >= 2) { showRescue(); return; }
    // 같은 단계에서 다시 카운트다운
    startCountdown();
    updateNavCard();
    renderPanel();
  }

  function showRetryCard() {
    S.phase = 'retry'; S.countdown.running = false; hideRescue(); updateCountdownUi(); updateNavCard();
    el.retryCard.classList.remove('hidden');
    el.retryCard.innerHTML = `
      <div class="fc-inner retry-inner">
        <div class="cp-emoji">🩹</div>
        <div class="fc-kicker">${esc(t('play.retryTitle'))}</div>
        <div class="fc-name">${esc(t('play.heartsEmptyTitle'))}</div>
        <p class="fc-desc">${esc(t('play.heartsEmptyBody'))}</p>
        <div class="cp-actions">
          <button type="button" class="btn btn-hero" id="pg-retry-here" data-cp="retry">${esc(t('play.retryHere'))}</button>
          <a class="btn btn-white" href="#/" id="pg-retry-home">${esc(t('play.goHome'))}</a>
        </div>
      </div>`;
    el.retryCard.querySelector('#pg-retry-here')?.addEventListener('click', () => { sfx.sfxTap(); onRetryHere(); });
    el.page.classList.add('is-modal');
  }

  function onRetryHere() {
    if (!isFree() && !S.mission) return;
    hideRetry(); el.page.classList.remove('is-modal');
    // 다시 시작할 때는 타이머·말풍선·애니메이션·하트·실수/구제 횟수를 모두 처음 상태로 맞춥니다.
    resetCountdownPause(); stopSpeak(); S.anim = null; S.countdown.running = false;
    try { recog && recog.abort && recog.abort(); } catch (_) {}
    setListening(false);
    S.hearts = 3; S.failsStep = 0; S.missionFails = 0; S.missionRescues = 0; updateHearts();
    if (isFree()) { S.phase = 'free'; setupFreeVisuals(); updateAll(); announceFree(); return; }
    S.phase = 'answer'; beginStep();
  }

  function showRescue() {
    const step = currentStep(); if (!step) return;
    S.phase = 'rescue'; S.countdown.running = false; updateCountdownUi();
    const choices = makeRescueChoices(step.cmd, CMD_DISTRACTORS[step.cmd]);
    S.rescue = { choices, expected: step.cmd };
    el.rescueTitle.textContent = t('play.rescueTitle');
    el.rescueSub.textContent = t('play.rescueSub');
    el.rescueChips.innerHTML = choices.map((c) => `<button type="button" class="chip cmd-chip" data-chip-cmd="${c}"><span class="chip-emoji">${CMD_ICON[c]}</span><span class="chip-name">${esc(tFor(S.lang, `cmd.${c}.name`))}</span></button>`).join('');
    el.rescueChips.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { sfx.sfxTap(); unlockOnce(); rescueSelect(b.dataset.chipCmd); }));
    el.rescue.classList.remove('hidden');
    updateNavCard(); renderPanel();
  }
  function rescueSelect(cmd) {
    if (S.phase !== 'rescue' || !S.rescue) return;
    const step = currentStep(); if (!step) return;
    if (cmd === step.cmd) {
      store.recordRescue({ expected: step.cmd, missionId: S.mission ? S.mission.id : null, stepIndex: S.stepIndex, lang: S.lang });
      S.missionRescues += 1;
      executeStep(cmd, 'rescue', cmd);
    } else {
      sfx.sfxSoft();
      setBubble(failHintFor(step.cmd, S.lang), 'hint', 2200);
    }
  }

  // =====================================================================
  // 명령 처리
  // =====================================================================
  function handleCommand(inputs, mode, rawText) {
    const list = Array.isArray(inputs) ? inputs : [inputs];
    if (S.phase === 'moving' || S.phase === 'free-moving' || S.phase === 'done' || S.phase === 'retry') return;
    let parsed = null; let used = '';
    for (const x of list) { const p = parseCommand(x); if (p.ok) { parsed = p; used = x; break; } }
    if (S.phase === 'rescue') {
      if (!parsed) { setBubble(t('play.rescueTitle'), 'hint', 1600); return; }
      rescueSelect(parsed.cmd);
      return;
    }
    if (!parsed) {
      if (mode !== 'click') { setBubble(t('play.unknownCmd'), 'hint', 3000); sfx.sfxSoft(); }
      return;
    }
    if (isFree()) { freeExecute(parsed.cmd, mode, used); return; }
    const step = currentStep(); if (!step) return;
    if (parsed.cmd === step.cmd) {
      executeStep(parsed.cmd, mode, used);
    } else {
      failStep('wrong', parsed.cmd, mode, used);
    }
  }

  // =====================================================================
  // 실행 · 애니메이션
  // =====================================================================
  function executeStep(cmd, mode, text) {
    const step = currentStep(); if (!step) return;
    S.countdown.running = false; S.phase = 'moving'; hideRescue(); updateCountdownUi();
    S.lastMode = mode;
    store.recordCommand({ cmd, mode, missionId: S.mission.id, stepIndex: S.stepIndex, lang: S.lang, text });
    sfx.sfxCorrect();
    setBubble(praiseFor(cmd, S.lang), 'good', 1900);
    el.navText.textContent = praiseFor(cmd, S.lang);
    el.navMeta.textContent = '';
    // 명령별 효과
    const v = visApi();
    if (cmd === 'honk') { if (v) { v.honkWaves(); v.busHonk(); } sfx.sfxHonk(); }
    if (cmd === 'stop') sfx.sfxBrake();
    if (cmd === 'park') sfx.sfxBrake();
    startManeuver(cmd, mode, { destId: S.mission.dest, onEnd: () => onListenManeuverEnd(cmd, mode) });
  }

  function startManeuver(cmd, mode, { destId, onEnd }) {
    const m = buildManeuver(S.car, cmd, { destId });
    S.anim = {
      points: m.points, len: Math.max(0.01, pathLength(m.points)), t: 0, dur: Math.max(0.25, m.duration), cmd, mode,
      moved: m.moved, toState: m.endState, onEnd,
      fromYaw: S.car.yaw,
    };
  }

  function stepAnim(dt) {
    const a = S.anim; if (!a) return;
    a.t = Math.min(a.dur, a.t + dt);
    const p = clamp(a.t / a.dur, 0, 1);
    const e = easeInOut(p);
    if (a.moved) {
      const pos = pointAt(a.points, e * a.len);
      S.car.x = pos.x; S.car.z = pos.z;
      S.car.yaw = pos.yaw;
    }
    // 도착 가속도: 남은 비율로 속도 추정
    a.speed = a.moved ? (easeInOut(Math.min(1, p + 0.02)) - easeInOut(Math.max(0, p - 0.02))) * a.len / Math.max(0.02, a.dur * 0.04) : 0;
    if (p >= 1) {
      const done = a; S.anim = null;
      S.car = { ...done.toState, at: [...done.toState.at] };
      try { done.onEnd && done.onEnd(); } catch (err) { console.error(err); }
    }
  }

  function onListenManeuverEnd(cmd, mode) {
    if (cleaned) return;
    if (cmd === 'park') { completeMission(); return; }
    if (cmd === 'slow') { const v = visApi(); if (v) v.clearConstruction(); }
    S.stepIndex += 1;
    if (!S.mission || S.stepIndex >= S.mission.steps.length) { completeMission(); return; }
    S.phase = 'answer'; S.failsStep = 0;
    beginStep();
  }

  function beginStep() {
    const step = currentStep(); if (!step) return;
    S.phase = 'answer'; S.failsStep = 0; S.rescue = null;
    hideRescue(); hideBubble(); hideRetry(); hideComplete(); el.page.classList.remove('is-modal');
    setupStepVisuals(step);
    startCountdown();
    updateAll();
    announce(step);
  }

  // =====================================================================
  // 미션 시작 · 완주
  // =====================================================================
  function startRound() {
    stopSpeak(); clearOverlays();
    resetCountdownPause();
    S.anim = null; S.playMode = LISTEN_MODE; S.free.dest = null;
    hideRetry(); el.page.classList.remove('is-modal');
    const st = store.loadState();
    if (store.isAllDone(st)) { showAllDone(); return; }
    const pick = pickMission(st, st.missionsDone, S.lastMissionId);
    if (!pick) { showAllDone(); return; }
    S.mission = pick; S.stepIndex = 0; S.lastMissionId = pick.id; S.round = (S.round || 0) + 1;
    S.missionFails = 0; S.missionRescues = 0; S.hearts = 3;
    S.car = initDriveState(pick.start);
    beginStep();
  }

  function completeMission() {
    S.phase = 'done'; S.countdown.running = false; updateCountdownUi();
    clearTransientVisuals();
    el.navText.textContent = praiseFor('park', S.lang);
    const res = store.completeMission(S.mission.id, { lang: S.lang, mode: S.lastMode, fails: S.missionFails, rescues: S.missionRescues });
    sfx.sfxFanfare(); sfx.sfxSparkle();
    updateCounts();
    if (res.doneCount >= TOTAL_MISSIONS) { showAllDone(res); return; }
    showMissionComplete(res);
  }

  function stampEarnedHtml(res) {
    const cur = res.tier;
    const got = res.newStamp;
    const tiers = TIERS.map((tr) => {
      const on = !!store.loadState().stamps[tr.code];
      return `<div class="stamp-mini ${on ? 'got' : 'locked'}" style="--c:${tr.color}"><span>${tr.icon}</span><b>${esc(t(`stamp.${tr.code}`))}</b>${on ? '<i>✓</i>' : '<i>🔒</i>'}</div>`;
    }).join('');
    return `
      ${got ? `<div class="mc-stamp-badge">${esc(t('play.stampGot'))} <b>${cur.icon} ${esc(t(`stamp.${cur.code}`))}</b><small>${esc(t(`stamp.${cur.code}Desc`))}</small></div>` : ''}
      <div class="stamp-row">${tiers}</div>
      <div class="mc-progress">${esc(t('stamp.progress', { d: res.doneCount }))}</div>`;
  }

  function showMissionComplete(res) {
    S.phase = 'done';
    el.completeCard.classList.remove('hidden');
    const d = DESTS[S.mission.dest];
    el.completeCard.innerHTML = `
      <div class="fc-inner">
        <button type="button" class="fc-x" id="pg-cc-x" aria-label="${esc(t('common.close'))}">${ICON_X}</button>
        <div class="cp-emoji">🏁</div>
        <div class="fc-kicker">${esc(t('play.completeTitle'))}</div>
        <div class="fc-name">${esc(t(`mission.${S.mission.id}.title`))}</div>
        <p class="fc-desc">${esc(tFor(S.lang, 'play.arrived'))} ${d.emoji} ${esc(t(d.nameKey))} · ${esc(t(`mission.${S.mission.id}.hint`))}</p>
        <div class="mc-license">
          <div class="mc-license-title">🪪 ${esc(t('play.license'))}</div>
          ${stampEarnedHtml(res)}
        </div>
        <div class="cp-actions">
          <button type="button" class="btn btn-hero" id="pg-next-mission" data-cp="next">${esc(t('play.nextMission'))}</button>
          <a class="btn btn-white" href="#/book" id="pg-cc-book">${esc(t('nav.book'))}</a>
        </div>
        <div class="fc-note">${esc(t('book.stampsSub'))}</div>
      </div>`;
    el.completeCard.querySelector('#pg-next-mission')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); startRound(); });
    el.completeCard.querySelector('#pg-cc-x')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); });
    el.page.classList.add('is-done');
  }

  function showAllDone(res = null) {
    S.phase = 'done'; S.countdown.running = false; updateCountdownUi(); clearTransientVisuals();
    const st = store.loadState();
    const doneCount = store.getDoneCount(st);
    el.completeCard.classList.remove('hidden');
    const tiers = TIERS.map((tr) => {
      const got = !!st.stamps[tr.code];
      return `<div class="stamp-mini ${got ? 'got' : 'locked'}" style="--c:${tr.color}"><span>${tr.icon}</span><b>${esc(t(`stamp.${tr.code}`))}</b>${got ? '<i>✓</i>' : '<i>🔒</i>'}</div>`;
    }).join('');
    el.completeCard.innerHTML = `
      <div class="fc-inner">
        <div class="cp-emoji">🏆</div>
        <div class="fc-kicker">${esc(t('play.allDoneTitle'))}</div>
        <div class="fc-name">🌍 ${esc(t('stamp.global'))}</div>
        <p class="fc-desc">${esc(t('play.allDoneBody'))}</p>
        <div class="stamp-row">${tiers}</div>
        <div class="mc-progress">${esc(t('stamp.progress', { d: doneCount }))}</div>
        <div class="cp-actions">
          <button type="button" class="btn btn-hero" id="pg-replay" data-cp="retry">${esc(t('play.replay'))}</button>
          <button type="button" class="btn btn-blue" id="pg-all-free" data-cp="free">${esc(t('play.modeFree'))}</button>
          <a class="btn btn-white" href="#/book">${esc(t('nav.book'))}</a>
        </div>
      </div>`;
    el.completeCard.querySelector('#pg-replay')?.addEventListener('click', () => { sfx.sfxTap(); store.resetChallenge(); hideComplete(); S.round = 0; S.lastMissionId = null; startRound(); });
    el.completeCard.querySelector('#pg-all-free')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); setPlayMode(FREE_MODE); });
    el.page.classList.add('is-done');
    updateAll();
  }

  // =====================================================================
  // 자유 길찾기
  // =====================================================================
  function chooseFreeDest() {
    const st = store.loadState();
    const counts = FREE_DESTS.map((d) => (st.freeDone[d] ? st.freeDone[d].count : 0));
    const min = Math.min(...counts);
    const cands = FREE_DESTS.filter((d, i) => counts[i] === min);
    return cands[(S.free.round || 0) % cands.length];
  }
  function startFree(dest) {
    stopSpeak(); clearOverlays(); resetCountdownPause(); S.anim = null;
    S.playMode = FREE_MODE; S.mission = null; S.stepIndex = 0; S.rescue = null;
    const d = dest || chooseFreeDest();
    S.free.dest = d; S.free.hintShown = false; S.free.atDest = false; S.free.round = (S.free.round || 0) + 1;
    S.hearts = 3; S.missionFails = 0; S.missionRescues = 0; S.failsStep = 0;
    S.car = initDriveState(FREE_START);
    S.phase = 'free'; S.countdown.running = false;
    setupFreeVisuals();
    updateAll();
    announceFree();
  }
  function freeAtDestNow() {
    const dd = DESTS[S.free.dest]; if (!dd) return false;
    return !S.car.edge && sameAt(S.car.at, dd.approach.at) && S.car.dir === dd.approach.dir;
  }
  function announceFree() {
    const destName = tFor(S.lang, DESTS[S.free.dest].nameKey);
    const text = S.free.atDest ? tFor(S.lang, 'play.freeArriveNav') : tFor(S.lang, 'play.freeNav', { dest: destName });
    speakSafe(text, S.lang, { rate: S.slow ? 0.75 : 1.0, tag: 'free-nav' });
  }
  function freeExecute(cmd, mode, text) {
    if (S.phase !== 'free') return;
    if (cmd === 'park') {
      if (!freeAtDestNow()) {
        sfx.sfxSoft();
        setBubble(tFor(S.lang, 'play.freeWrongPark'), 'hint', 3000);
        return;
      }
      S.phase = 'free-moving'; S.lastMode = mode;
      store.recordCommand({ cmd, mode, lang: S.lang, text, free: true, dest: S.free.dest });
      sfx.sfxCorrect(); sfx.sfxBrake();
      setBubble(praiseFor('park', S.lang), 'good', 1900);
      el.navText.textContent = praiseFor('park', S.lang);
      startManeuver('park', mode, { destId: S.free.dest, onEnd: () => onFreeManeuverEnd('park', mode, text) });
      return;
    }
    if (S.car.edge && cmd !== 'uturn') {
      sfx.sfxSoft(); setBubble(tFor(S.lang, 'play.freeEdge'), 'hint', 3000);
      return;
    }
    S.phase = 'free-moving'; S.lastMode = mode;
    store.recordCommand({ cmd, mode, lang: S.lang, text, free: true, dest: S.free.dest });
    sfx.sfxCorrect();
    setBubble(praiseFor(cmd, S.lang), 'good', 1800);
    el.navText.textContent = praiseFor(cmd, S.lang); el.navMeta.textContent = '';
    const v = visApi();
    if (cmd === 'honk') { if (v) v.honkWaves(); sfx.sfxHonk(); }
    if (cmd === 'stop') sfx.sfxBrake();
    startManeuver(cmd, mode, { destId: S.free.dest, onEnd: () => onFreeManeuverEnd(cmd, mode, text) });
  }
  function onFreeManeuverEnd(cmd, mode, text) {
    if (cleaned) return;
    const v = visApi();
    if (cmd === 'park') { freeComplete(mode, text); return; }
    S.phase = 'free';
    const wasAt = S.free.atDest;
    S.free.atDest = freeAtDestNow();
    updateNavCard(); renderPanel();
    if (S.car.edge) { setBubble(tFor(S.lang, 'play.freeEdge'), 'hint', 3000); speakSafe(tFor(S.lang, 'play.freeEdge'), S.lang, { tag: 'free-edge' }); return; }
    if (S.free.atDest && !wasAt) { announceFree(); setBubble(tFor(S.lang, 'play.freeArriveNav'), 'good', 3200); }
  }
  function freeComplete(mode, text) {
    S.phase = 'done';
    const st = store.completeFree(S.free.dest, { lang: S.lang, mode, text });
    sfx.sfxFanfare(); sfx.sfxSparkle(); updateCounts();
    const d = DESTS[S.free.dest];
    el.completeCard.classList.remove('hidden');
    el.completeCard.innerHTML = `
      <div class="fc-inner">
        <button type="button" class="fc-x" id="pg-fc-x" aria-label="${esc(t('common.close'))}">${ICON_X}</button>
        <div class="cp-emoji">${d.emoji}</div>
        <div class="fc-kicker">${esc(t('play.freeSuccessTitle'))}</div>
        <div class="fc-name">${d.emoji} ${esc(t(d.nameKey))} · ${esc(t('play.arrived'))}</div>
        <p class="fc-desc">${esc(t('play.freeSuccessBody', { dest: t(d.nameKey) }))}</p>
        <div class="mc-progress">${esc(t('play.freeCount', { n: store.getFreeCount(st) }))}</div>
        <div class="cp-actions">
          <button type="button" class="btn btn-hero" id="pg-free-next" data-cp="next">${esc(t('play.freeDoneNext'))}</button>
          <button type="button" class="btn btn-blue" id="pg-free-listen" data-cp="listen">${esc(t('play.modeListen'))}</button>
          <a class="btn btn-white" href="#/book">${esc(t('nav.book'))}</a>
        </div>
      </div>`;
    el.completeCard.querySelector('#pg-free-next')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); el.page.classList.remove('is-done'); startFree(); });
    el.completeCard.querySelector('#pg-free-listen')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); setPlayMode(LISTEN_MODE); });
    el.completeCard.querySelector('#pg-fc-x')?.addEventListener('click', () => { sfx.sfxTap(); hideComplete(); el.page.classList.remove('is-done'); });
    el.page.classList.add('is-done');
  }

  // =====================================================================
  // 모드 · 언어 · 느리게 전환
  // =====================================================================
  function setPlayMode(m) {
    if (m === S.playMode && (m === LISTEN_MODE ? S.mission : S.free.dest)) return;
    stopSpeak(); S.anim = null; voiceSess += 1;
    try { recog && recog.abort && recog.abort(); } catch (_) {}
    recog = null;
    clearTimeout(listenResumeTimer); listenResumeTimer = 0;
    S.listening = false; el.mic.classList.remove('listening');
    resetCountdownPause();
    if (m === FREE_MODE) startFree();
    else { hideComplete(); startRound(); }
    updateModeUi();
  }
  function setLearningLang(l) {
    const v = store.setLearningLang(l) === 'en' ? 'en' : 'ko';
    if (v === S.lang) return;
    S.lang = v;
    updateAll();
    if (isFree()) { if (S.phase === 'free') announceFree(); }
    else if (S.mission && (S.phase === 'answer')) announce(currentStep());
  }
  function toggleSlow() {
    S.slow = store.setSlowMode(!S.slow);
    updateSlowUi(); renderPanel();
    if (S.phase === 'answer') startCountdown(); // 느리게 ON → 무제한(타이머 숨김) · OFF → 30초 시작
    if (isFree() && S.phase === 'free') announceFree();
  }

  // =====================================================================
  // 음성 인식 · 입력 (실시간 interim 표시 + 정답 즉시 실행 + 원인별 안내)
  // =====================================================================
  function setListening(on) {
    const next = !!on;
    S.listening = next;
    el.mic.classList.toggle('listening', next);
    if (next) {
      clearTimeout(listenResumeTimer); listenResumeTimer = 0;
      pauseCountdownFor('listen');          // 🎤 듣는 동안 카운트다운 완전 정지
    } else if (cdPause.reasons.listen) {
      // 마이크가 꺼지고 0.3초 유예 뒤 결과가 없으면 그때 재개
      clearTimeout(listenResumeTimer);
      listenResumeTimer = setTimeout(() => {
        listenResumeTimer = 0;
        if (!S.listening) resumeCountdownFor('listen');
      }, 300);
    }
  }
  let flashTimer = 0;
  function flashQuickButtons() {
    const nodes = [el.chips, el.cmdInput.closest('.vcmd-row')].filter(Boolean);
    nodes.forEach((n) => { n.classList.remove('pulse-hint'); void n.offsetWidth; n.classList.add('pulse-hint'); });
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashTimer = 0;
      nodes.forEach((n) => { try { n.classList.remove('pulse-hint'); } catch (_) {} });
    }, 1500);
  }
  function expectedVoiceMatches(cmd, norm) {
    // 1글자 정확 일치('가'·'서'·'고')는 말이 더 이어질 수 있어(예: "서행") 최종 결과에서 실행
    if (String(norm || '').length < 2) return false;
    if (S.phase === 'rescue') return !!S.rescue && cmd === S.rescue.expected;
    if (S.phase === 'free') return true;         // 자유 길찾기는 모든 명령이 정답
    if (S.phase !== 'answer') return false;
    const step = currentStep();
    return !!step && cmd === step.cmd;
  }
  function onVoiceInterim(text) {
    const it = String(text || '').trim();
    if (!it || cleaned) return;
    const p = parseCommand(it);
    try { window.__adLastInterim = { text: it, cmd: p.ok ? p.cmd : null, ts: Date.now() }; } catch (_) {}
    setBubble(`🎤 ${t('play.heard')}: "${it}"`, 'info', 9000);
    if (!p.ok) return;
    if (!expectedVoiceMatches(p.cmd, p.norm)) return;
    // ⚡ 정답 명령과 일치하는 중간 인식 → 최종(isFinal) 기다리지 않고 즉시 실행!
    voiceSess += 1;                              // 뒤늦게 오는 최종 결과는 무시
    try { recog && recog.stop && recog.stop(); } catch (_) {}
    setListening(false);
    sfx.sfxTap();
    handleCommand([it], 'voice', it);
  }
  function onVoiceFinal(alts, text) {
    voiceSess += 1;
    setListening(false);
    handleCommand(alts && alts.length ? alts : [text], 'voice', text);
  }
  function handleVoiceError(code) {
    const c = String(code || 'error');
    setListening(false);
    if (c === 'aborted') return;
    if (c === 'not-allowed' || c === 'service-not-allowed') {
      setBubble(t('play.micNotAllowed'), 'hint', 6800); flashQuickButtons(); return;
    }
    if (c === 'no-speech') {
      setBubble(t('play.micNoSpeech'), 'info', 4800); flashQuickButtons(); return;
    }
    if (c === 'network' || c === 'audio-capture' || c === 'language-not-supported' || c === 'start-failed' || c === 'error') {
      setBubble(t('play.micBlocked'), 'hint', 6800); flashQuickButtons(); return;
    }
    setBubble(t('play.tryAgain'), 'info', 3600);
  }
  function onMic() {
    if (S.phase === 'moving' || S.phase === 'free-moving' || S.phase === 'done' || S.phase === 'retry') return;
    if (!speechSupported()) {
      setBubble(t('play.micBlocked'), 'hint', 4800); toast(t('play.micUnsupported'), 3200); flashQuickButtons();
      return;
    }
    if (S.listening) {                           // 한 번 더 누르면 중지
      voiceSess += 1;
      try { recog && recog.stop && recog.stop(); } catch (_) {}
      setListening(false);
      return;
    }
    stopSpeak(); sfx.sfxTap(); unlockOnce();
    // 이미 돌던 인식기가 있으면 안전하게 abort() 후 새로 시작
    if (recog) { try { recog.abort && recog.abort(); } catch (_) {} recog = null; }
    const sess = ++voiceSess;
    const make = () => createRecognizer({
      lang: SPEECH_LANG[S.lang] || 'ko-KR',
      onStart: () => {
        if (sess !== voiceSess) return;
        setListening(true);
        setBubble(t('play.listening'), 'info', 9000);
      },
      onInterim: (it) => { if (sess === voiceSess) onVoiceInterim(it); },
      onResult: (text, alts) => { if (sess === voiceSess) onVoiceFinal(alts, text); },
      onError: (code) => { if (sess === voiceSess) handleVoiceError(code); },
      onEnd: () => { if (sess === voiceSess) setListening(false); },
    });
    recog = make();
    if (!recog) { setBubble(t('play.micBlocked'), 'hint', 4800); flashQuickButtons(); return; }
    setListening(true);
    setBubble(t('play.listening'), 'info', 9000);
    try {
      recog.start();
    } catch (_) {
      // start() 예외(예: 이미 돌던 인식기) → abort 후 한 번만 새로 시작
      try { recog.abort && recog.abort(); } catch (_e) {}
      recog = make();
      try { recog.start(); } catch (_e2) { handleVoiceError('start-failed'); }
    }
  }
  function sendInput() {
    const txt = el.cmdInput.value.trim();
    if (!txt) return;
    unlockOnce(); sfx.sfxTap();
    handleCommand([txt], 'key', txt);
    el.cmdInput.value = '';
  }

  // =====================================================================
  // 메인 tick (3D·2D 공용)
  // =====================================================================
  let lastTickTs = performance.now();
  let perfChecked = false; const mountTs = performance.now();
  function tick(dtRaw) {
    if (cleaned) return;
    const now = performance.now();
    const dtReal = Math.max(0, Math.min(0.35, (now - lastTickTs) / 1000 || dtRaw || 0.016));
    lastTickTs = now;
    // 느린 기기(소프트웨어 렌더링 등)는 그림자·해상도를 자동으로 가볍게
    if (stage && !perfChecked && now - mountTs > 4500) {
      perfChecked = true;
      if (stage.fps > 0 && stage.fps < 20) { S.lowQ = true; try { stage.setLowQuality(true); } catch (_) {} }
    }
    // 애니메이션
    if (S.anim) stepAnim(Math.max(dtReal, 0.0001));
    // 카운트다운 (내비 음성 재생 중 · 마이크 듣는 중에는 완전 일시정지)
    if (S.phase === 'answer' && S.countdown.running) {
      const cdNow = countdownPaused() ? (cdPause.since || now) : now;
      S.countdown.remain = Math.max(0, (S.countdown.deadline - cdNow) / 1000);
      const ce = Math.ceil(S.countdown.remain);
      if (ce !== S.countdown.lastTick) {
        S.countdown.lastTick = ce;
        if (ce > 0) sfx.sfxTick(ce <= 2);
      }
      updateCountdownUi();
      if (S.countdown.remain <= 0) handleTimeout();
    }
    // 차 표시
    if (!S.use2d && city) {
      const a = S.anim;
      const cmd = a ? a.cmd : null;
      const moving = !!a && a.moved && (a.t / a.dur) < 0.97;
      city.setCarPose(S.car.x, S.car.z, S.car.yaw, {
        brake: cmd === 'stop' || cmd === 'park' || S.phase === 'answer' || S.phase === 'rescue' || S.phase === 'retry',
        signalL: cmd === 'left' || cmd === 'uturn' || cmd === 'laneLeft',
        signalR: cmd === 'right' || cmd === 'park' || cmd === 'laneRight',
        spin: moving ? 1 : 0,
      });
    }
    if (S.use2d) update2D(dtReal);
  }

  // =====================================================================
  // 시작
  // =====================================================================
  try { mountInstallButtons(root); } catch (_) {}
  const installSlot = root.querySelector('.pt-install');
  if (installSlot && !installSlot.querySelector('[data-pwa-install]')) {
    installSlot.innerHTML = `<button type="button" class="pwa-install-btn pt-install-btn" id="pg-install" title="${esc(t('nav.install'))}">📲</button>`;
    installSlot.querySelector('#pg-install')?.addEventListener('click', () => triggerInstall());
  }

  // 이벤트 연결
  el.learnKo.addEventListener('click', () => { sfx.sfxTap(); setLearningLang('ko'); });
  el.learnEn.addEventListener('click', () => { sfx.sfxTap(); setLearningLang('en'); });
  el.slow.addEventListener('click', () => { sfx.sfxTap(); toggleSlow(); });
  el.listen.addEventListener('click', () => onListen());
  el.mic.addEventListener('click', onMic);
  el.cmdSend.addEventListener('click', sendInput);
  el.cmdInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendInput(); } });
  el.sound.addEventListener('click', () => {
    sfx.setMuted(!sfx.isMuted()); el.sound.textContent = sfx.isMuted() ? '🔇' : '🔊'; if (sfx.isMuted()) stopSpeak();
  });
  el.pmListen.addEventListener('click', () => { sfx.sfxTap(); setPlayMode(LISTEN_MODE); });
  el.pmFree.addEventListener('click', () => { sfx.sfxTap(); setPlayMode(FREE_MODE); });
  el.panelToggle.addEventListener('click', () => { sfx.sfxTap(); S.panelExpanded = !S.panelExpanded; applyPanelUi(); try { el.panelToggle.blur(); } catch (_) {} });
  el.langbar.querySelector('#lang-select')?.addEventListener('change', (e) => {
    const code = e.target.value; if (code === getLang()) return;
    setLang(code);
    const cur = LANGS.find((l) => l.code === code) || LANGS[0];
    document.querySelectorAll('[data-lang-label]').forEach((n) => { n.textContent = cur.name; });
    updateAll(); if (S.mission || isFree()) renderPanel(); applyCityLang();
  });
  const onResize = () => { applyPanelUi(); };
  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));

  // 플레이 시간 누적
  const playTimer = setInterval(() => {
    if (cleaned || document.visibilityState === 'hidden') return;
    S.playMsAcc += 5000;
    if (S.playMsAcc >= 5000) { try { store.addPlayMs(S.playMsAcc); } catch (_) {} S.playMsAcc = 0; }
  }, 5000);
  cleanups.push(() => { clearInterval(playTimer); if (S.playMsAcc > 0) { try { store.addPlayMs(S.playMsAcc); } catch (_) {} S.playMsAcc = 0; } });

  updateAll();
  if (S.use2d) {
    mount2DBoard();
    lastTickTs = performance.now();
    const loop = () => { if (cleaned) return; tick(0.016); raf2d = requestAnimationFrame(loop); };
    raf2d = requestAnimationFrame(loop);
    cleanups.push(() => cancelAnimationFrame(raf2d));
  } else {
    const ok = setup3D();
    if (!ok) return () => { cleaned = true; };
  }
  if (S.playMode === FREE_MODE) startFree(query.dest || undefined);
  else startRound();
  applyPanelUi();

  // QA · 디버그 훅
  window.__adPlay = {
    state: () => ({
      playMode: S.playMode, phase: S.phase, missionId: S.mission ? S.mission.id : null, stepIndex: S.stepIndex,
      steps: S.mission ? S.mission.steps.length : 0, stepCmd: currentStep() ? currentStep().cmd : null,
      stepKind: currentStep() ? (currentStep().kind || '') : '', dest: destIdNow(),
      countdown: { total: S.countdown.total, remain: +S.countdown.remain.toFixed(2), running: S.countdown.running },
      failsStep: S.failsStep, hearts: S.hearts, rescueOpen: !el.rescue.classList.contains('hidden'),
      rescueChoices: S.rescue ? S.rescue.choices.slice() : [], rescueExpected: S.rescue ? S.rescue.expected : null,
      completeOpen: !el.completeCard.classList.contains('hidden'), retryOpen: !el.retryCard.classList.contains('hidden'),
      doneCount: store.getDoneCount(), freeCount: store.getFreeCount(),
      lang: S.lang, slow: S.slow, use2d: S.use2d, round: S.round, listening: S.listening, countdownPaused: countdownPaused(), cdPauseReasons: Object.keys(cdPause.reasons),
      panelExpanded: S.panelExpanded, panelCollapsed: el.panel.classList.contains('m-collapsed'),
      car: { x: +S.car.x.toFixed(2), z: +S.car.z.toFixed(2), at: [...S.car.at], dir: S.car.dir, lane: S.car.lane, edge: S.car.edge, yaw: +S.car.yaw.toFixed(3) },
      freeDest: S.free.dest, freeAtDest: S.free.atDest, freeHintShown: S.free.hintShown,
      navText: el.navText.textContent, bubble: el.bubble.classList.contains('hide') ? '' : el.bubble.textContent,
      countdownVisible: !el.countdown.hidden, animating: !!S.anim,
    }),
    car: () => ({ ...S.car, at: [...S.car.at] }),
    mission: () => (S.mission ? { id: S.mission.id, dest: S.mission.dest, start: S.mission.start, stepIndex: S.stepIndex, steps: S.mission.steps.map((x) => ({ ...x })) } : null),
    navText: () => el.navText.textContent,
    send: (text) => handleCommand([text], 'key', text),
    micCmd: (text) => handleCommand(Array.isArray(text) ? text : [text], 'voice'),
    pressChip: (cmd) => { const b = el.chips.querySelector(`[data-cmd="${cmd}"]`); if (b) b.click(); },
    pressRescue: (cmd) => { const b = el.rescueChips.querySelector(`[data-chip-cmd="${cmd}"]`); if (b) b.click(); },
    clickListen: () => el.listen.click(),
    clickMic: () => el.mic.click(),
    timeoutNow: () => { if (S.phase === 'answer') handleTimeout(); },
    expireCountdown: () => { if (S.phase === 'answer') { S.countdown.deadline = performance.now() - 5; S.countdown.remain = 0; } },
    resetCountdown: () => { if (S.phase === 'answer') startCountdown(); },
    holdCountdown: (on) => {
      if (on) { if (S.phase === 'answer' && S.countdown.running) { S.countdown.holdRemain = Math.max(0.5, (S.countdown.deadline - performance.now()) / 1000); S.countdown.running = false; updateCountdownUi(); } }
      else if (S.phase === 'answer' && !S.countdown.running && S.countdown.holdRemain != null) { S.countdown.deadline = performance.now() + S.countdown.holdRemain * 1000; S.countdown.holdRemain = null; S.countdown.running = true; updateCountdownUi(); }
    },
    finishAnim: () => { let guard = 0; while (S.anim && guard++ < 400) stepAnim(0.05); },
    // P0 검증용 훅: 카운트다운 일시정지 상태 · 마이크 듣는 상태 시뮬레이션 · 긴 음성 테스트
    countdownPause: () => ({
      paused: countdownPaused(), reasons: Object.keys(cdPause.reasons), since: cdPause.since,
      remain: +S.countdown.remain.toFixed(2), deadline: S.countdown.deadline, total: S.countdown.total,
    }),
    simListening: (on) => setListening(on),
    speakTest: (text) => { speakSafe(String(text || ''), S.lang, { rate: 1, tag: 'qa' }); },
    speechPauseTest: () => { ++ttsSeq; pauseCountdownFor('speech'); },
    retryHere: () => onRetryHere(),
    nextMission: () => startRound(),
    startRound,
    startFree: (d) => startFree(d),
    setMode: (m) => setPlayMode(m),
    setLang: (l) => setLearningLang(l),
    setSlowMode: (on) => { if (!!on !== S.slow) toggleSlow(); },
    toggleSlow,
    listen: () => onListen(),
    city: () => city, stage: () => stage, board: () => board,
    store,
    limits: () => ({ normal: NORMAL_LIMIT_SEC, slow: 0 }),
  };

  return () => {
    cleaned = true;
    resetCountdownPause(); clearTimeout(listenResumeTimer); listenResumeTimer = 0; clearTimeout(flashTimer); flashTimer = 0;
    try { stopSpeak(); } catch (_) {}
    try { if (recog) recog.abort && recog.abort(); } catch (_) {}
    clearTimeout(bubbleTimer);
    try { closeModal(); } catch (_) {}
    try { stage && stage.dispose && stage.dispose(); } catch (_) {}
    if (window.__adPlay) { try { delete window.__adPlay; } catch (_) { window.__adPlay = null; } }
    cleanups.forEach((fn) => { try { fn(); } catch (_) {} });
  };
}
