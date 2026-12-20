// 🚗 AI 드라이브 · 내비게이션 3D — AI 안내 듣기 (0원)
// 1순위: 우리 무료 성우 음성 서버 younggo-voice-api (Edge-TTS)
//    GET https://younggo-voice-api.vercel.app/api/tts?text=...&voice=ko-KR-SunHiNeural&rate=+0%
//    · 한국어 ko-KR-SunHiNeural (선희) · English en-US-JennyNeural (Jenny)
//    · 0.75배속(느리게) = rate=-25% · 보통 = rate=+0%
//    · 메모리 캐시(Map → blob URL) · 2.5초 타임아웃 · 공용 <audio> 재사용 · CORS audio/mpeg
// 2순위: 실패·오프라인·차단 시 window.speechSynthesis 자동 폴백 (rate 0.75배속 그대로)
// 3순위: 음성이 아예 없는 기기에서도 게임이 막히지 않게 조용히 false
export const VOICE_API_BASE = 'https://younggo-voice-api.vercel.app/api/tts';
export const VOICES = { ko: 'ko-KR-SunHiNeural', en: 'en-US-JennyNeural' };
const LANG_TAG = { ko: 'ko-KR', en: 'en-US' };
export const VOICE_TIMEOUT_MS = 2500;
const CACHE_LIMIT = 60;

const cache = new Map();      // key → { url, bytes, ts }
const inflight = new Map();   // key → Promise<entry>
let audioEl = null;
let silentUrl = null;
let audioCtx = null;
let seq = 0;
let current = null;           // 진행 중 재생 상태 { token, el, resolve, cancelled }

// QA·디버그용 기록
try {
  window.__adTtsLog = window.__adTtsLog || [];
  window.__adLastTts = window.__adLastTts || null;
} catch (_) {}

export function ttsSupported() {
  return (typeof window !== 'undefined' && ('speechSynthesis' in window) && typeof window.SpeechSynthesisUtterance === 'function')
    || typeof fetch === 'function';
}
export function voiceApiUrl() { return VOICE_API_BASE; }

function cleanText(text) {
  return String(text || '').replace(/[🚗🏙️🔊🇰🇷🇺🇸👇📍⬆⬅➡↩⏱🐢❤️🅿️]/g, '').replace(/\s+/g, ' ').trim();
}
/** 0.75 → '-25%' · 1 → '+0%' (서버 규칙: ^[+-]?\d{1,3}%$) */
export function rateToPct(rate) {
  const r = Number(rate) || 1;
  let pct = Math.round((r - 1) * 100);
  pct = Math.max(-50, Math.min(50, pct));
  return pct === 0 ? '+0%' : (pct > 0 ? `+${pct}%` : `${pct}%`);
}

function getAudioEl() {
  if (audioEl) return audioEl;
  try {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    audioEl = el;
  } catch (_) { audioEl = null; }
  return audioEl;
}
function silentWavUrl() {
  if (silentUrl) return silentUrl;
  try {
    const sr = 8000; const n = Math.floor(sr * 0.2);
    const buf = new ArrayBuffer(44 + n); const view = new DataView(buf);
    const put = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
    put(0, 'RIFF'); view.setUint32(4, 36 + n, true); put(8, 'WAVE'); put(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sr, true); view.setUint32(28, sr, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
    put(36, 'data'); view.setUint32(40, n, true);
    const bytes = new Uint8Array(buf); bytes.fill(128, 44);
    silentUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  } catch (_) { silentUrl = ''; }
  return silentUrl;
}
/** 사용자 제스처(버튼·마이크·입력) 안에서 부르면 모바일 자동재생 잠금을 미리 풀어 둡니다. */
export function unlockAudio() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) { if (!audioCtx) audioCtx = new C(); if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {}); }
  } catch (_) {}
  try {
    if (current && current.playing) return;
    const el = getAudioEl(); if (!el) return;
    if (el.dataset.unlocked === '1') return;
    const url = silentWavUrl(); if (!url) return;
    el.loop = true; el.src = url;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        el.dataset.unlocked = '1';
        setTimeout(() => { if (current && current.playing) return; try { el.pause(); } catch (_) {} }, 900);
      }).catch(() => {});
    }
  } catch (_) {}
}

function cacheKey(text, voice, pct) { return `${voice}|${pct}|${text}`; }
function remember(key, entry) {
  if (cache.size >= CACHE_LIMIT) {
    const first = cache.keys().next().value;
    const old = cache.get(first);
    cache.delete(first);
    try { if (old && old.url) URL.revokeObjectURL(old.url); } catch (_) {}
  }
  cache.set(key, entry);
}

function fetchVoiceClip(text, voice, pct, timeoutMs = VOICE_TIMEOUT_MS) {
  const key = cacheKey(text, voice, pct);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return Promise.resolve({ ...hit, cached: true }); }
  const running = inflight.get(key);
  if (running) return running;
  const task = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, timeoutMs);
    try {
      const params = new URLSearchParams();
      params.set('text', text); params.set('voice', voice); params.set('rate', pct);
      const res = await fetch(`${VOICE_API_BASE}?${params.toString()}`, {
        mode: 'cors', signal: ctrl.signal, headers: { Accept: 'audio/mpeg' },
      });
      if (!res.ok) { const e = new Error(`tts_http_${res.status}`); e.status = res.status; throw e; }
      const blob = await res.blob();
      if (!blob || blob.size < 256) throw new Error('tts_empty');
      const url = URL.createObjectURL(blob);
      const entry = { url, bytes: blob.size, status: res.status, contentType: blob.type || 'audio/mpeg', ts: Date.now() };
      remember(key, entry);
      return entry;
    } finally { clearTimeout(timer); inflight.delete(key); }
  })();
  inflight.set(key, task);
  task.catch(() => {});
  return task;
}

function playUrl(url, token, estMs, onPlaying) {
  return new Promise((resolve) => {
    const el = getAudioEl();
    if (!el) { resolve({ ok: false, error: 'no_audio_el' }); return; }
    let done = false; let started = false;
    const startOnce = () => { if (!started) { started = true; try { onPlaying && onPlaying(); } catch (_) {} } };
    const finish = (ok, err) => {
      if (done) return; done = true;
      el.onended = null; el.onerror = null; el.onplaying = null;
      resolve({ ok, error: err || '' });
    };
    const st = { token, el, playing: false, cancelled: false, resolve: () => finish(true, 'cancelled'), url };
    current = st;
    el.loop = false;
    el.onended = () => finish(true);
    el.onerror = () => finish(false, 'audio_error');
    el.onplaying = () => { st.playing = true; startOnce(); };
    try { el.src = url; } catch (e) { finish(false, 'src_error'); return; }
    let p;
    try { p = el.play(); } catch (e) { finish(false, 'play_throw'); return; }
    if (p && typeof p.then === 'function') {
      p.then(() => { st.playing = true; startOnce(); }).catch((err) => finish(false, (err && err.name) || 'play_rejected'));
    }
    // 일부 브라우저·헤드리스는 onended 를 놓침 → 넉넉한 안전 타이머
    setTimeout(() => finish(true, 'guard'), Math.max(2500, Math.min(20000, estMs + 1800)));
  });
}

// ---------- 2순위: 브라우저 내장 음성 (폴백) ----------
function pickSynthVoice(langTag) {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const pref = langTag === 'ko-KR' ? /^ko/i : /^en[-_]US/i;
    return voices.find((v) => pref.test(v.lang) && /Google|Samantha|Microsoft|Yuna|Heemi|Jenny/i.test(v.name))
      || voices.find((v) => pref.test(v.lang)) || null;
  } catch (_) { return null; }
}
function speakFallback(text, lang, rate, rec) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  if (!supported) { rec.source = 'none'; return Promise.resolve(false); }
  return new Promise((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = LANG_TAG[lang] || 'ko-KR';
      u.rate = rate;
      u.pitch = 1.05; u.volume = 1;
      const v = pickSynthVoice(u.lang);
      if (v) u.voice = v;
      let done = false;
      const fin = (ok) => { if (done) return; done = true; resolve(ok); };
      u.onend = () => fin(true);
      u.onerror = () => fin(false);
      window.speechSynthesis.speak(u);
      setTimeout(() => fin(true), Math.min(14000, 1200 + (text.length * 260) / Math.max(0.5, rate)));
    } catch (_) { resolve(false); }
  });
}

export function stopSpeak() {
  seq += 1;
  const st = current; current = null;
  if (st) {
    st.cancelled = true;
    try { st.el.pause(); } catch (_) {}
    try { st.resolve && st.resolve(); } catch (_) {}
    try { st.el.removeAttribute('src'); st.el.load(); } catch (_) {}
  }
  try { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (_) {}
}

/**
 * AI 안내 읽기.
 * @param {string} text
 * @param {'ko'|'en'} lang
 * @param {{rate?: number, pitch?: number, tag?: string, timeoutMs?: number}} opts  rate 0.75 = 느리게(rate=-25%)
 * @returns {Promise<boolean>} 소리를 냈으면 true
 */
export function speak(text, lang = 'ko', opts = {}) {
  const clean = cleanText(text);
  const rate = Number(opts.rate) || 1;
  const lg = lang === 'en' ? 'en' : 'ko';
  const voice = VOICES[lg];
  const pct = rateToPct(rate);
  const rec = { text: clean.slice(0, 140), lang: LANG_TAG[lg], learning: lg, voice, rate, ratePct: pct, tag: opts.tag || '', ts: Date.now(), apiOk: false, status: 0, bytes: 0, source: 'pending' };
  try {
    window.__adLastTts = rec;
    window.__adTtsLog.push(rec);
    if (window.__adTtsLog.length > 60) window.__adTtsLog.splice(0, window.__adTtsLog.length - 60);
  } catch (_) {}
  if (!clean) { rec.source = 'empty'; return Promise.resolve(false); }

  stopSpeak();
  const token = ++seq;
  const t0 = Date.now();
  const useApi = typeof fetch === 'function';

  if (!useApi) {
    rec.source = 'speechSynthesis';
    return speakFallback(clean, lg, rate, rec);
  }

  return (async () => {
    let entry = null;
    try {
      entry = await fetchVoiceClip(clean, voice, pct, opts.timeoutMs || VOICE_TIMEOUT_MS);
      rec.apiOk = true; rec.status = entry.status || 200; rec.bytes = entry.bytes; rec.cached = !!entry.cached;
      rec.apiMs = Date.now() - t0;
      rec.contentType = entry.contentType;
    } catch (err) {
      rec.apiOk = false; rec.apiError = String((err && (err.status ? `http_${err.status}` : err.message)) || err);
      rec.apiMs = Date.now() - t0;
    }
    if (token !== seq) { rec.source = 'cancelled'; return false; }

    if (entry) {
      // 대략적인 재생 시간(안전 타이머용): 한국어 글자당 ~240ms · 영어 단어당 ~380ms
      const estMs = lg === 'ko' ? (400 + clean.length * 240) : (500 + clean.split(/\s+/).length * 380);
      const played = await playUrl(entry.url, token, estMs / Math.max(0.6, rate), () => {
        if (token === seq && rec.source === 'pending') { rec.source = 'voice-api'; rec.playing = true; rec.sourceMs = Date.now() - t0; }
      });
      if (token !== seq) { rec.source = 'cancelled'; return false; }
      if (played.ok) { rec.source = 'voice-api'; if (!rec.playing) { rec.sourceMs = Date.now() - t0; } rec.playError = ''; return true; }
      rec.playError = played.error || 'play_failed';
    }
    // 실패 → 브라우저 내장 음성으로 자동 폴백
    rec.fallbackFrom = rec.apiOk ? 'audio_play' : 'voice-api';
    rec.fallbackTried = true;
    rec.source = 'speechSynthesis';
    const ok = await speakFallback(clean, lg, rate, rec);
    if (!ok) rec.source = 'none';
    return ok;
  })();
}

export function getLastTts() { try { return window.__adLastTts; } catch (_) { return null; } }
export function getTtsLog() { try { return (window.__adTtsLog || []).slice(); } catch (_) { return []; } }
export function clearTtsLog() { try { window.__adTtsLog = []; window.__adLastTts = null; } catch (_) {} }
