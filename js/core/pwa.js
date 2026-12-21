// 🚗 AI 드라이브 · 내비게이션 3D — PWA 앱 설치 (📲 앱 설치 버튼 · beforeinstallprompt · iOS/Android/PC 3단계 안내 모달)
import { openModal, closeModal } from './ui.js?v=20261221-muse1';
import { t } from './i18n.js?v=20261221-muse1';

let deferredPrompt = null;
let installed = false;

export function isStandalone() {
  try {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  } catch (_) { return false; }
}
export function canPrompt() { return !!deferredPrompt; }
export function isInstalled() { return installed || isStandalone(); }

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    refreshInstallButtons();
  });
  window.addEventListener('appinstalled', () => { installed = true; deferredPrompt = null; refreshInstallButtons(); });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
        window.__pwa = Object.assign(window.__pwa || {}, { sw: true, swScope: reg.scope, swState: reg.active ? 'active' : (reg.installing ? 'installing' : (reg.waiting ? 'waiting' : 'none')) });
      }).catch((err) => console.warn('[pwa sw]', err && err.message));
    });
  }
  window.__pwa = Object.assign(window.__pwa || {}, { init: true, canPrompt, isStandalone, isInstalled, openGuide: openInstallGuide, triggerInstall });
}

function refreshInstallButtons() {
  document.querySelectorAll('[data-pwa-install]').forEach((b) => {
    const lab = b.querySelector('.pwa-label');
    if (isInstalled()) { b.classList.add('pwa-installed'); if (lab) lab.textContent = t('pwa.installed'); }
    else { b.classList.remove('pwa-installed'); if (lab) lab.textContent = t('nav.install').replace('📲 ', ''); }
  });
}

export function installButtonHtml(cls = '') {
  return `<button type="button" class="pwa-install-btn ${cls}" data-pwa-install>📲 <span class="pwa-label">${t('nav.install').replace('📲 ', '')}</span></button>`;
}

export function mountInstallButtons(root) {
  root.querySelectorAll('[data-install-slot]').forEach((slot) => { slot.innerHTML = installButtonHtml(); });
  root.querySelectorAll('[data-pwa-install]').forEach((b) => {
    if (b.dataset.pwaBound) return; b.dataset.pwaBound = '1';
    b.addEventListener('click', (e) => { e.preventDefault(); triggerInstall(); });
  });
  refreshInstallButtons();
}

export async function triggerInstall() {
  if (isInstalled()) return;
  if (deferredPrompt) {
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') installed = true;
      deferredPrompt = null;
      refreshInstallButtons();
      return;
    } catch (_) { /* 안내 모달로 폴백 */ }
  }
  openInstallGuide();
}

function detectOs() {
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER|Line\//i.test(ua);
  return { iOS, android, inApp, desktop: !iOS && !android };
}

const SVG = {
  share: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><rect x="8" y="16" width="32" height="24" rx="5" fill="#fff3e2" stroke="#c98a3e" stroke-width="3"/><path d="M24 30V8M24 8l-7 7M24 8l7 7" fill="none" stroke="#c98a3e" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  menu: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="#fff3e2" stroke="#c98a3e" stroke-width="3"/><circle cx="24" cy="15" r="2.8" fill="#c98a3e"/><circle cx="24" cy="24" r="2.8" fill="#c98a3e"/><circle cx="24" cy="33" r="2.8" fill="#c98a3e"/></svg>`,
  home: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="9" fill="#fff3e2" stroke="#c98a3e" stroke-width="3"/><path d="M14 25l10-9 10 9v10H28v-7h-8v7H14z" fill="#c98a3e"/></svg>`,
  phone: `<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><rect x="13" y="4" width="22" height="40" rx="5" fill="#fff3e2" stroke="#c98a3e" stroke-width="3"/><rect x="17" y="10" width="14" height="22" rx="2" fill="#ffffff" stroke="#e2b780" stroke-width="2"/><circle cx="24" cy="38" r="2" fill="#c98a3e"/></svg>`,
  install: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#fff3e2" stroke="#c98a3e" stroke-width="3"/><path d="M24 12v16M24 28l-6-6M24 28l6-6M14 36h20" fill="none" stroke="#c98a3e" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  check: `<svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#e6fff2" stroke="#1fb573" stroke-width="3"/><path d="M15 25l6 6 12-13" fill="none" stroke="#1fb573" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

export function openInstallGuide() {
  const os = detectOs();
  const steps = os.iOS ? [
    { icon: SVG.share, title: t('pwa.ios1t'), text: t('pwa.ios1d') },
    { icon: SVG.home, title: t('pwa.ios2t'), text: t('pwa.ios2d') },
    { icon: SVG.check, title: t('pwa.ios3t'), text: t('pwa.ios3d') },
  ] : os.android ? [
    { icon: SVG.menu, title: t('pwa.and1t'), text: t('pwa.and1d') },
    { icon: SVG.install, title: t('pwa.and2t'), text: t('pwa.and2d') },
    { icon: SVG.check, title: t('pwa.and3t'), text: t('pwa.and3d') },
  ] : [
    { icon: SVG.install, title: t('pwa.des1t'), text: t('pwa.des1d') },
    { icon: SVG.menu, title: t('pwa.des2t'), text: t('pwa.des2d') },
    { icon: SVG.check, title: t('pwa.des3t'), text: t('pwa.des3d') },
  ];
  openModal(`<div class="pwa-modal notranslate" translate="no">
      <button class="x" data-close aria-label="close">✕</button>
      <div class="pwa-modal-head">${SVG.phone}<div><h3>${t('pwa.title')}</h3><p class="pwa-sub">${t('pwa.sub')}</p></div></div>
      ${os.inApp ? `<div class="pwa-inapp">${t('pwa.inapp')}</div>` : ''}
      <div class="pwa-steps">
        ${steps.map((s) => `<div class="pwa-step"><div class="pwa-step-icon">${s.icon}</div><div><b>${s.title}</b><p>${s.text}</p></div></div>`).join('')}
      </div>
      ${canPrompt() ? `<button type="button" class="btn btn-amber" id="pwa-prompt-btn" style="width:100%;margin-top:6px">${t('pwa.now')}</button>` : ''}
      <button type="button" class="btn btn-white" id="pwa-close-btn" style="width:100%;margin-top:8px">${t('pwa.close')}</button>
      <div class="pwa-note">${t('pwa.note')}</div>
    </div>`, { cls: 'modal-pwa' });
  document.querySelector('#pwa-close-btn')?.addEventListener('click', closeModal);
  document.querySelector('#pwa-prompt-btn')?.addEventListener('click', async () => { closeModal(); await triggerInstall(); });
}
