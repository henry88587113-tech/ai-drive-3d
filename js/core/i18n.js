// 🚗 AI 드라이브 · 내비게이션 3D — 7개국어 UI(i18n) 엔진 (KO · EN · JA · ZH · VI · ID · ES)
// · 브라우저 자동번역(notranslate)은 잠그고, 우리 사전(i18n-dict.js)으로만 번역합니다.
// · UI 언어(7개국어 드롭다운 🌐 한국어 ▾)와 별개로, 게임 안 학습 언어 [🇰🇷 한국어(말문클릭) | 🇺🇸 English(영고)]는
//   store.js / town.js 에서 따로 관리합니다. (UI=일본어 + 학습=한국어 조합 가능)
import { DICT, LANGS } from '../data/i18n-dict.js?v=20261221-muse1';

const IDX = { en: 1, ja: 2, zh: 3, vi: 4, id: 5, es: 6 };
const LS_KEY = 'ad3d_ui_lang_v1';
const listeners = new Set();

export { LANGS };

function detectLang() {
  try {
    const saved = localStorage.getItem(LS_KEY);
    if (saved && LANGS.some((l) => l.code === saved)) return saved;
  } catch (_) {}
  const nav = (navigator.language || 'ko').slice(0, 2).toLowerCase();
  return LANGS.some((l) => l.code === nav) ? nav : 'ko';
}
let lang = detectLang();

export function getLang() { return lang; }
export function langInfo(code = lang) { return LANGS.find((l) => l.code === code) || LANGS[0]; }
function applyDocTitle() {
  try {
    const row = DICT['doc.title'] || DICT['brand.name'];
    if (!row) return;
    document.title = lang === 'ko' ? row[0] : (row[IDX[lang]] ?? row[0]);
  } catch (_) {}
}
export function setLang(code) {
  if (!LANGS.some((l) => l.code === code)) return;
  const changed = code !== lang;
  lang = code;
  try { localStorage.setItem(LS_KEY, code); } catch (_) {}
  document.documentElement.lang = langInfo().htmlLang;
  applyDocTitle();
  if (changed) listeners.forEach((fn) => { try { fn(code); } catch (e) { console.error(e); } });
}
applyDocTitle();
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// 한 줄 번역. vars 로 {name} 치환.
export function t(key, vars) {
  const row = DICT[key];
  let s = row ? (lang === 'ko' ? row[0] : (row[IDX[lang]] ?? row[0])) : key;
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
// 학습 언어(ko/en)에 맞춘 한 줄 번역 — 내비 배지처럼 "배우는 언어"로 보여야 하는 문장에 사용
export function tFor(code, key, vars) {
  const row = DICT[key];
  const i = code === 'en' ? 1 : 0;
  let s = row ? (row[i] ?? row[0]) : key;
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
// 배열로 주어진 [ko,en,...] 값에서 현재 UI 언어 고르기 (액션 번역 등 데이터용)
export function pick(arr) {
  if (!arr) return '';
  if (typeof arr === 'string') return arr;
  if (lang === 'ko') return arr[0];
  return arr[IDX[lang]] ?? arr[0] ?? '';
}
// 학습 언어(ko|en)로 데이터에서 고르기 — loc(obj, 'ko') 형태
export function loc(obj, code = 'ko') {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[code] ?? obj.ko ?? obj.en ?? '';
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
