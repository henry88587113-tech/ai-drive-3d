// 🚗 AI 드라이브 · 내비게이션 3D — 공통 헤더(🌐 7개국어 드롭다운 · 🏠 홈 · 📲 앱 설치) · 사용법 모달 · 푸터
import { t, getLang, setLang, LANGS, esc } from '../core/i18n.js?v=20261221-muse1';
import { openModal, closeModal, ICON_X } from '../core/ui.js?v=20261221-muse1';
import { mountInstallButtons } from '../core/pwa.js?v=20261221-muse1';

export const HUB_URL = 'https://henry88587113-tech.github.io/playon-3d/#/';
export const HUB_HOME = 'https://henry88587113-tech.github.io/playon-3d/#/';

export function langDropHtml() {
  const cur = LANGS.find((l) => l.code === getLang()) || LANGS[0];
  return `<label class="lang-pick" title="Language">
    <span class="lp-globe" aria-hidden="true">🌐</span>
    <span class="lp-label" data-lang-label>${esc(cur.name)}</span>
    <span class="lp-caret" aria-hidden="true">▾</span>
    <select class="lang-select" id="lang-select" aria-label="Language">
      ${LANGS.map((l) => `<option value="${l.code}"${getLang() === l.code ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}
    </select>
  </label>`;
}

export function header(active = 'home') {
  // 일반 화면에는 관리자 버튼을 노출하지 않습니다. (선생님 전용 관리자는 주소 끝에 #/admin 을 붙여 열어요.)
  const nav = [
    ['play', '#/play', t('nav.play')],
    ['book', '#/book', t('nav.book')],
  ];
  return `
  <header class="topbar notranslate" translate="no">
    <a class="hub-link" href="${HUB_URL}" id="hub-back-link" target="_blank" rel="noopener">${esc(t('nav.hub'))}</a>
    <a class="brand" href="#/">
      <span class="brand-ico">🚗</span>
      <span>${esc(t('brand.name'))}<small>${esc(t('brand.sub'))}</small></span>
    </a>
    <nav class="topnav" aria-label="Main">
      <a class="hub-home-link" href="${HUB_HOME}" id="hub-home-link" target="_blank" rel="noopener" title="PLAY ON 3D ${esc(t('nav.hubHome').replace('🏠 ', ''))}">${esc(t('nav.hubHome'))}</a>
      ${nav.map(([id, href, label]) => `<a href="${href}" class="${active === id ? 'on' : ''}" data-nav="${id}">${esc(label)}</a>`).join('')}
      <button type="button" id="nav-how">${esc(t('nav.guide'))}</button>
    </nav>
    <div class="header-tools">
      <div class="langbar" id="langbar">${langDropHtml()}</div>
      <span data-install-slot></span>
    </div>
  </header>`;
}

export function bindHeader(root, { rerender } = {}) {
  root.querySelector('#lang-select')?.addEventListener('change', (e) => {
    const code = e.target.value;
    if (code === getLang()) return;
    setLang(code);
    const cur = LANGS.find((l) => l.code === code) || LANGS[0];
    document.querySelectorAll('[data-lang-label]').forEach((el) => { el.textContent = cur.name; });
    if (rerender) rerender();
  });
  root.querySelector('#nav-how')?.addEventListener('click', openHowTo);
  try { mountInstallButtons(root); } catch (e) { console.warn('[pwa]', e && e.message); }
}

export function openHowTo() {
  const steps = [1, 2, 3, 4, 5, 6].map((i) => `
    <div class="pwa-step">
      <div class="pwa-step-icon" style="font-size:26px">${['🔊', '🎤', '🖼️', '🐢', '🧠', '📖'][i - 1]}</div>
      <div><b>${esc(t(`how.s${i}t`))}</b><p>${esc(t(`how.s${i}d`))}</p></div>
    </div>`).join('');
  openModal(`
    <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
    <h3>${esc(t('how.title'))}</h3>
    <div class="pwa-steps" style="margin-top:12px">${steps}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <a class="btn btn-green" href="#/play" id="how-go-play" data-close>${esc(t('how.cta'))}</a>
      <button type="button" class="btn btn-white" data-close>${esc(t('common.ok'))}</button>
    </div>`);
}

export function footer() {
  return `<footer class="site-foot notranslate" translate="no">
    <span>${esc(t('home.foot'))}</span>
    <span>© 2026 AI DRIVE 3D · <a href="${HUB_HOME}" target="_blank" rel="noopener">PLAY ON 3D</a></span>
  </footer>`;
}

export { closeModal };
