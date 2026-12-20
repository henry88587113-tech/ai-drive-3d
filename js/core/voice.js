// 🚗 AI 드라이브 · 내비게이션 3D — 음성 인식(SpeechRecognition) 래퍼 (한국어 · English)
// · 마이크가 없거나 거부돼도 자판 입력·그림 칩으로 그대로 플레이할 수 있습니다.
// · interimResults = true → 말하는 도중에도 중간 인식(onInterim)을 실시간으로 받아 즉시 반응!
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function speechSupported() { return !!SR; }

export function createRecognizer({ lang = 'ko-KR', onResult, onInterim, onError, onStart, onEnd } = {}) {
  if (!SR) return null;
  let recog = null;
  try { recog = new SR(); } catch (_) { return null; }
  recog.lang = lang;
  recog.interimResults = true;      // 중간 인식 결과도 받아 0.2초 체감 반응
  recog.maxAlternatives = 3;
  recog.continuous = false;
  recog.onstart = () => onStart && onStart();
  recog.onresult = (ev) => {
    const results = (ev && ev.results) || [];
    const startIdx = Math.max(0, Number(ev && ev.resultIndex) || 0);
    const alts = [];                 // 최종(isFinal) 결과의 후보 문장들
    const finals = [];               // 최종 결과 첫 후보들
    let interim = '';                // 아직 말하는 중인 텍스트
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      if (!res) continue;
      if (res.isFinal) {
        for (let j = 0; j < res.length; j++) {
          const tr = res[j] && res[j].transcript ? String(res[j].transcript).trim() : '';
          if (tr) alts.push(tr);
        }
        const first = res[0] && res[0].transcript ? String(res[0].transcript).trim() : '';
        if (first) finals.push(first);
      } else if (i >= startIdx) {
        const tr = res[0] && res[0].transcript ? String(res[0].transcript).trim() : '';
        if (tr) interim += (interim ? ' ' : '') + tr;
      }
    }
    if (interim) { try { onInterim && onInterim(interim); } catch (_) {} }
    if (alts.length) {
      const text = finals.join(' ').trim() || alts[0];
      onResult && onResult(text, alts);
    }
  };
  recog.onerror = (e) => onError && onError(e && e.error ? e.error : 'error');
  recog.onend = () => onEnd && onEnd();
  return recog;
}

export const SPEECH_LANG = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', vi: 'vi-VN', id: 'id-ID', es: 'es-ES' };
