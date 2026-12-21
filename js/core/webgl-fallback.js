// 🚗 AI 드라이브 · 내비게이션 3D — WebGL을 열 수 없을 때 안전 화면
// · 딱딱한 영문 오류 대신 7개국어 친절 안내 + [🔄 다시 시도] + [🎨 2D 마을 지도로 바로 놀기]
// · 3D 없이도 2D 마을 지도 모드(#/play?mode=2d)에서 미션·영수증 도감·AI 듣기가 그대로 동작합니다.
// · 오류는 error-reporter.js 로 runtime_errors 에 자동 보고합니다.
import { t, esc } from './i18n.js?v=20261221-muse1';

export function isWebGLError(err) {
  if (!err) return false;
  if (err.isWebGLError) return true;
  const msg = String(err.message || err || '');
  return /error creating webgl|webgl|webglrenderer|context[_ ]lost|contextlost|3d context|offscreen|gpu/i.test(msg);
}

export function reportWebGLError(err) {
  const msg = String((err && err.message) || err || 'Error creating WebGL context.').slice(0, 300);
  const stack = (err && err.stack) || '';
  try {
    if (window.BMNErrorReporter && typeof window.BMNErrorReporter.report === 'function') {
      window.BMNErrorReporter.report(msg, stack, 'webgl');
    } else if (typeof window.bmnReportError === 'function') {
      window.bmnReportError(msg);
    }
  } catch (_) { /* 보고 실패가 화면을 막지 않음 */ }
}

/**
 * 3D 없이 2D 마을 지도 모드로 바로 놀 수 있는 안전 화면을 그립니다.
 * @param {HTMLElement} root  #app
 * @param {{ error?: any, onRetry?: Function, on2d?: Function }} opts
 */
export function showWebGLFallback(root, opts = {}) {
  if (!root) return;
  const twoDBtn = typeof opts.on2d === 'function'
    ? `<button type="button" class="btn btn-green" id="webgl-2d-btn">🎨 ${esc(t('webgl.2d'))}</button>`
    : `<a class="btn btn-green" id="webgl-2d-btn" href="#/play?mode=2d">🎨 ${esc(t('webgl.2d'))}</a>`;
  root.innerHTML = `
  <div class="webgl-fallback notranslate" translate="no" data-webgl-fallback="1">
    <div class="webgl-fallback-card" role="alert">
      <div class="webgl-fallback-emoji" aria-hidden="true">🚗</div>
      <span class="webgl-fallback-room">🚗 ${esc(t('brand.short'))}</span>
      <h2>${esc(t('webgl.title'))}</h2>
      <p>${esc(t('webgl.body'))}</p>
      <div class="webgl-fallback-btns">
        <button type="button" class="btn btn-amber" id="webgl-retry-btn">🔄 ${esc(t('webgl.retry'))}</button>
        ${twoDBtn}
      </div>
      <p class="webgl-fallback-note">💡 ${esc(t('webgl.note'))}</p>
      <p class="webgl-fallback-note"><a href="#/">🏠 ${esc(t('webgl.home'))}</a></p>
    </div>
  </div>`;
  const retry = root.querySelector('#webgl-retry-btn');
  if (retry) {
    retry.addEventListener('click', () => {
      try {
        if (typeof opts.onRetry === 'function') opts.onRetry();
        else location.reload();
      } catch (_) { try { location.reload(); } catch (__) {} }
    });
  }
  if (typeof opts.on2d === 'function') {
    const q = root.querySelector('#webgl-2d-btn');
    if (q) q.addEventListener('click', () => { try { opts.on2d(); } catch (e) { console.warn('[webgl-fallback] 2d', e && e.message); } });
  }
}
