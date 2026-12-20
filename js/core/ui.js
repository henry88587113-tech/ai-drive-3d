// 🚗 AI 드라이브 · 내비게이션 3D — 모달 · 토스트 · 공통 유틸
export function openModal(html, { cls = '', wide = false, onMount = null } = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return null;
  root.style.display = 'flex';
  root.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  const x = root.querySelector('.x');
  if (x) x.addEventListener('click', closeModal);
  if (onMount) onMount(root.querySelector('.modal'));
  return root.querySelector('.modal');
}
export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.style.display = 'none';
  root.innerHTML = '';
  root.onclick = null;
}
export function isModalOpen() {
  const root = document.getElementById('modal-root');
  return !!root && root.style.display !== 'none' && root.innerHTML.trim() !== '';
}
export function toast(msg, ms = 2200) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
}
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch (_) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true;
  } catch (_) { return false; }
}
const p2 = (n) => String(n).padStart(2, '0');
export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
export function fmtTime(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const m = Math.floor(s / 60), r = s % 60;
  return `${p2(m)}:${p2(r)}`;
}
export function fmtDur(ms) {
  const s = Math.round((ms || 0) / 1000);
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) return `${Math.floor(m / 60)}시간 ${m % 60}분`;
  return r ? `${m}분 ${r}초` : `${m}분`;
}
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- 인라인 SVG 아이콘 (유니코드 글리프 깨짐(☒) 방지) ----------
export const ICON_X = '<svg class="ic-svg ic-x" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19"/></svg>';
export const ICON_REFRESH = '<svg class="ic-svg ic-refresh" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';

// ---------- Esc 키로 열린 모달 닫기 ----------
if (typeof window !== 'undefined' && !window.__adEscModalBound) {
  window.__adEscModalBound = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    const root = document.getElementById('modal-root');
    if (!root || root.style.display === 'none' || !root.innerHTML.trim()) return;
    const btn = root.querySelector('.modal-close, .x[data-close], .x, [data-close]');
    if (btn) { try { btn.click(); e.preventDefault(); return; } catch (_) {} }
    closeModal();
  });
}
