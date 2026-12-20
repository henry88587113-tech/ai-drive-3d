// 🚗 AI 드라이브 · 내비게이션 3D — 홈(랜딩): 첫 화면에서 3D 도로로 바로 출발!
import { t, esc } from '../core/i18n.js?v=20261220-ad2';
import { header, bindHeader, openHowTo, footer } from './common.js?v=20261220-ad2';
import { summary, TOTAL_MISSIONS } from '../core/store.js?v=20261220-ad2';
import { DEST_IDS, DESTS, CMD_IDS, CMD_ICON } from '../data/game.js?v=20261220-ad2';

export function mountHome(root, { rerender } = {}) {
  const sm = summary();
  const missionPct = Math.round((sm.doneCount / TOTAL_MISSIONS) * 100);
  const tierName = t(`stamp.${sm.tierCode || 'none'}`);
  const steps = [1, 2, 3].map((i) => `
    <div class="safe-step s${i}">
      <div class="ss-num">${i}</div>
      <h3>${esc(t(`home.step${i}t`))}</h3>
      <p>${esc(t(`home.step${i}d`))}</p>
    </div>`).join('');
  const feats = [1, 2, 3, 4, 5, 6].map((i) => `
    <div class="feat-card">
      <h3>${esc(t(`home.f${i}t`))}</h3>
      <p>${esc(t(`home.f${i}d`))}</p>
    </div>`).join('');
  const destCards = DEST_IDS.map((id) => {
    const d = DESTS[id];
    return `
    <div class="place-card" style="--c:${d.accent}">
      <div class="pc-emoji">${d.emoji}</div>
      <div class="pc-body">
        <b>${esc(t(d.nameKey))}</b>
        <p>${esc(t(`dest.${id}.desc`))}</p>
      </div>
    </div>`;
  }).join('');
  const cmdChips = CMD_IDS.map((c) => `<span class="cmd-chip-home"><span class="cch-ico">${CMD_ICON[c]}</span><b>${esc(t(`cmd.${c}.name`))}</b></span>`).join('');

  root.innerHTML = `
  <div class="landing notranslate" translate="no">
    ${header('home')}
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-copy">
          <span class="hero-badge">${esc(t('home.badge'))}</span>
          <h1>${esc(t('home.title'))}</h1>
          <p class="hero-lead">${esc(t('home.lead'))}</p>
          <div class="hero-cta">
            <a class="btn btn-hero btn-xl" href="#/play" id="cta-play">${esc(t('home.ctaPlay'))}</a>
            <a class="btn btn-white" href="#/book" id="cta-book">${esc(t('home.ctaBook'))}</a>
            <a class="btn btn-white btn-ghosty" href="#/play?mode=2d" id="cta-2d">${esc(t('home.cta2d'))}</a>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><b>8</b><span>${esc(t('home.statMissions'))}</span></div>
            <div class="hero-stat"><b>10</b><span>${esc(t('home.statCmds'))}</span></div>
            <div class="hero-stat"><b>7</b><span>${esc(t('home.statLangs'))}</span></div>
            <div class="hero-stat"><b>0</b><span>${esc(t('home.statFree'))}</span></div>
          </div>
          ${sm.doneCount > 0 || sm.totalCommands > 0 ? `
          <div class="hero-progress">
            <div class="hp-label">${esc(t('home.progress', { m: sm.doneCount, t: tierName }))}</div>
            <div class="hp-bar"><i style="width:${missionPct}%"></i></div>
          </div>` : ''}
        </div>
        <div class="hero-visual" id="hero-visual">
          <img class="hero-img" src="./assets/hero-drive.jpg" alt="AI 드라이브 3D 미리보기" onerror="this.style.display='none'">
          <div class="hero-scene-fallback" aria-hidden="true">🚗🛣️🚦🏙️🌳</div>
          <div class="hero-tagline">👂 → 🎤 → 🚗</div>
        </div>
      </div>
    </section>

    <section class="section" id="modes">
      <div class="section-head">
        <div>
          <div class="kicker">TWO DRIVING MODES</div>
          <h2>${esc(t('home.modesTitle'))}</h2>
        </div>
      </div>
      <div class="mode-grid">
        <div class="mode-card mode-a">
          <h3>${esc(t('home.modeAt'))}</h3>
          <p>${esc(t('home.modeAd'))}</p>
          <div class="mode-chat"><span class="mc-ai">🧭</span><span class="mc-say">“${esc(t('cmd.right.name'))}!” · 🚗💨</span></div>
        </div>
        <div class="mode-card mode-b">
          <h3>${esc(t('home.modeBt'))}</h3>
          <p>${esc(t('home.modeBd'))}</p>
          <div class="mode-chat"><span class="mc-ai">🧠</span><span class="mc-say">🏥 → 🅿️</span></div>
        </div>
      </div>
    </section>

    <section class="section" id="steps">
      <div class="section-head">
        <div>
          <div class="kicker">SAFE 3-STEP LOOP</div>
          <h2>${esc(t('home.stepsTitle'))}</h2>
        </div>
      </div>
      <div class="safe-grid">${steps}</div>
    </section>

    <section class="section" id="cmds">
      <div class="section-head">
        <div>
          <div class="kicker">10 VOICE COMMANDS</div>
          <h2>${esc(t('home.cmdsTitle'))}</h2>
          <p class="section-sub">${esc(t('home.cmdsSub'))}</p>
        </div>
      </div>
      <div class="cmd-grid-home">${cmdChips}</div>
      <p class="section-sub" style="margin-top:8px">${esc(t('home.cmdsHint'))}</p>
    </section>

    <section class="section" id="dests">
      <div class="section-head">
        <div>
          <div class="kicker">5 DESTINATIONS</div>
          <h2>${esc(t('home.destsTitle'))}</h2>
          <p class="section-sub">${esc(t('home.destsSub'))}</p>
        </div>
      </div>
      <div class="place-grid place-grid-5">${destCards}</div>
    </section>

    <section class="section" id="features">
      <div class="section-head">
        <div>
          <div class="kicker">FEATURES</div>
          <h2>${esc(t('home.featTitle'))}</h2>
        </div>
      </div>
      <div class="feat-grid">${feats}</div>
    </section>

    <section class="section quick-row">
      <a class="quick-card" href="#/book"><b>${esc(t('nav.book'))}</b><span>${esc(t('book.sub'))}</span></a>
      <a class="quick-card" href="#/admin"><b>${esc(t('nav.admin'))}</b><span>${esc(t('admin.sub'))}</span></a>
      <button type="button" class="quick-card qc-btn" id="home-how"><b>${esc(t('nav.guide'))}</b><span>${esc(t('how.title'))}</span></button>
    </section>
    ${footer()}
  </div>`;

  bindHeader(root, { rerender });
  root.querySelector('#home-how')?.addEventListener('click', openHowTo);
  return () => {};
}
