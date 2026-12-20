// 🚗 AI 드라이브 · 내비게이션 3D — 음성 인식(SpeechRecognition) 래퍼 (한국어 · English)
// · 마이크가 없거나 거부돼도 자판 입력·그림 칩으로 그대로 플레이할 수 있습니다.
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function speechSupported() { return !!SR; }

export function createRecognizer({ lang = 'ko-KR', onResult, onError, onStart, onEnd } = {}) {
  if (!SR) return null;
  let recog = null;
  try { recog = new SR(); } catch (_) { return null; }
  recog.lang = lang;
  recog.interimResults = false;
  recog.maxAlternatives = 3;
  recog.continuous = false;
  recog.onstart = () => onStart && onStart();
  recog.onresult = (ev) => {
    const alts = [];
    for (let i = 0; i < ev.results.length; i++) for (let j = 0; j < ev.results[i].length; j++) alts.push(ev.results[i][j].transcript);
    onResult && onResult(alts.join(' ').trim(), alts);
  };
  recog.onerror = (e) => onError && onError(e && e.error ? e.error : 'error');
  recog.onend = () => onEnd && onEnd();
  return recog;
}

export const SPEECH_LANG = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', vi: 'vi-VN', id: 'id-ID', es: 'es-ES' };
