// 🚗 AI 드라이브 · 내비게이션 3D — Web Audio 효과음 (경적 빵빵 · 쿵 · 팡파레 · 반짝임 · 카운트다운 · 버튼)
// · 외부 오디오 파일 0개 — 0원 · 오프라인 동작. 실패해도 게임에는 영향 없음.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('ad3d_muted') === '1'; } catch (_) {}

function ac() {
  // 사용자가 한 번이라도 화면을 만지기 전에는 브라우저가 소리를 막으므로 AudioContext 를 만들지 않아요 (불필요한 오류·배터리 절약)
  try { if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null; } catch (_) {}
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { ctx = new C(); } catch (_) { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
export function isMuted() { return muted; }
export function setMuted(v) { muted = !!v; try { localStorage.setItem('ad3d_muted', muted ? '1' : '0'); } catch (_) {} }

function tone(freq, start, dur, { type = 'sine', gain = 0.14 } = {}) {
  const a = ac(); if (!a || muted) return;
  try {
    const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = a.currentTime + start;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  } catch (_) {}
}

export function sfxCorrect() {
  tone(660, 0, 0.1, { type: 'sine', gain: 0.12 });
  tone(880, 0.08, 0.14, { type: 'sine', gain: 0.12 });
  tone(1320, 0.17, 0.14, { type: 'triangle', gain: 0.08 });
}
export function sfxSparkle() {
  [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.055, 0.16, { type: 'sine', gain: 0.055 }));
}
export function sfxSoft() { tone(520, 0, 0.12, { type: 'sine', gain: 0.07 }); tone(440, 0.1, 0.16, { type: 'sine', gain: 0.06 }); }
export function sfxFanfare() {
  const notes = [523, 523, 523, 659, 784, 1046, 1318];
  const times = [0, 0.12, 0.24, 0.36, 0.5, 0.66, 0.86];
  notes.forEach((f, i) => tone(f, times[i], i === notes.length - 1 ? 0.7 : 0.18, { type: 'triangle', gain: 0.15 }));
  [523, 659, 784, 1046].forEach((f) => tone(f, 1.0, 0.85, { type: 'sine', gain: 0.11 }));
}
export function sfxTap() { tone(720, 0, 0.05, { type: 'square', gain: 0.045 }); }
export function sfxPop() { tone(880, 0, 0.08, { type: 'triangle', gain: 0.1 }); tone(1174, 0.06, 0.1, { type: 'triangle', gain: 0.08 }); }
export function sfxCoins() {
  [1318, 1568, 1976, 2637].forEach((f, i) => tone(f, i * 0.06, 0.14, { type: 'triangle', gain: 0.075 }));
}

// 🔔 경적 "빵빵!" — 두 번 나는 귀여운 자동차 경적
export function sfxHonk() {
  [0, 0.22].forEach((st) => {
    tone(392, st, 0.16, { type: 'sawtooth', gain: 0.075 });
    tone(494, st, 0.16, { type: 'sawtooth', gain: 0.06 });
  });
}
// 💥 코믹 "빵빵! 쿵!" — 무섭지 않은 장난감 쿵 소리 (실패 1회)
export function sfxBump() {
  tone(196, 0, 0.16, { type: 'sawtooth', gain: 0.07 });
  tone(262, 0.14, 0.18, { type: 'sawtooth', gain: 0.06 });
  // 쿵 — 낮게 톡 튀는 소리
  tone(110, 0.34, 0.22, { type: 'sine', gain: 0.16 });
  tone(72, 0.36, 0.28, { type: 'triangle', gain: 0.12 });
  tone(330, 0.52, 0.1, { type: 'triangle', gain: 0.05 });
}
// ⏱ 카운트다운 똑딱
export function sfxTick(last = false) {
  tone(last ? 880 : 620, 0, last ? 0.14 : 0.06, { type: 'square', gain: last ? 0.06 : 0.035 });
}
// 🅿 주차 완료 — 살짝 경쾌한 브레이크 소리
export function sfxBrake() {
  tone(420, 0, 0.1, { type: 'sine', gain: 0.05 });
  tone(300, 0.09, 0.16, { type: 'sine', gain: 0.045 });
}
// 🚦 신호등 바뀜 알림
export function sfxSignal() { tone(523, 0, 0.09, { type: 'sine', gain: 0.05 }); tone(659, 0.09, 0.12, { type: 'sine', gain: 0.05 }); }
