// 🚗 AI 드라이브 · 내비게이션 3D — 📖 한/영 운전 표현 도감 + 🪪 면허증 스탬프 (카드별 한/영 🔊)
import { t, esc } from '../core/i18n.js?v=20261221-muse1';
import { header, bindHeader, footer } from './common.js?v=20261221-muse1';
import * as sfx from '../core/sfx.js?v=20261221-muse1';
import { speak, stopSpeak, unlockAudio } from '../core/tts.js?v=20261221-muse1';
import * as store from '../core/store.js?v=20261221-muse1';
import { TIERS, TOTAL_MISSIONS } from '../data/game.js?v=20261221-muse1';
import { BOOK_CARDS } from '../data/i18n-dict.js?v=20261221-muse1';

function stampCard(tier, s) {
  const got = s.stamps && s.stamps[tier.code];
  const when = got && got.at ? new Date(got.at) : null;
  const whenStr = when ? `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}` : '';
  return `<div class="stamp-card ${got ? 'got' : 'locked'}" data-stamp="${tier.code}" style="--c:${tier.color}">
    <div class="sc-ico">${tier.icon}</div>
    <div class="sc-body">
      <b>${esc(t(`stamp.${tier.code}`))}</b>
      <span>${esc(got ? t(`stamp.${tier.code}Desc`) : t('book.locked'))}</span>
      <small>${got ? `✅ ${esc(whenStr)} · ${esc(t('stamp.progress', { d: got.doneCount || tier.min }))}` : `🔒 ${esc(t('stamp.progress', { d: tier.min }))}`}</small>
    </div>
    ${got ? '<span class="sc-badge">✓</span>' : ''}
  </div>`;
}

export function mountBook(root, { rerender } = {}) {
  const st = store.loadState();
  const sm = store.summary(st);

  const cards = BOOK_CARDS.map((c) => `
    <article class="phrase-card" data-card="${c.id}">
      <div class="pc-top">
        <span class="pc-ico">${c.icon}</span>
        <div class="pc-name">
          <b>${esc(t(`cmd.${c.id}.name`))}</b>
          <small>${esc(t('book.exampleLabel'))}</small>
        </div>
      </div>
      <div class="pc-lang ko">
        <span class="pc-flag">🇰🇷</span>
        <div class="pc-text learn-ko">
          <b>${esc(c.ko)}</b>
          <small>${esc(c.exKo)}</small>
        </div>
        <button type="button" class="pc-say" data-say="ko" data-id="${c.id}" aria-label="${esc(t('book.sayKo'))}" title="${esc(t('book.sayKo'))}">🔊</button>
      </div>
      <div class="pc-lang en">
        <span class="pc-flag">🇺🇸</span>
        <div class="pc-text">
          <b>${esc(c.en)}</b>
          <small>${esc(c.exEn)}</small>
        </div>
        <button type="button" class="pc-say" data-say="en" data-id="${c.id}" aria-label="${esc(t('book.sayEn'))}" title="${esc(t('book.sayEn'))}">🔊</button>
      </div>
    </article>`).join('');

  root.innerHTML = `
  <div class="page notranslate" translate="no">
    ${header('book')}
    <main class="page-main">
      <section class="page-head">
        <div>
          <h1>${esc(t('book.title'))}</h1>
          <p>${esc(t('book.sub'))}</p>
        </div>
        <div class="dex-progress">
          <div class="dp-top"><b>${esc(t('stamp.progress', { d: sm.doneCount }))}</b><span>${Math.round((sm.doneCount / TOTAL_MISSIONS) * 100)}%</span></div>
          <div class="hp-bar"><i style="width:${Math.round((sm.doneCount / TOTAL_MISSIONS) * 100)}%"></i></div>
          <div class="dp-sub">${esc(t('play.freeCount', { n: sm.freeCount }))} · ${esc(t('play.cmdStats', { ok: sm.totalCommands, r: sm.rescues }))}</div>
        </div>
      </section>

      <section class="panel">
        <h2>${esc(t('book.stampsTitle'))}</h2>
        <p class="panel-sub">${esc(t('book.stampsSub'))}</p>
        <div class="stamp-grid" id="stamp-grid">
          ${TIERS.map((tr) => stampCard(tr, st)).join('')}
        </div>
      </section>

      <div class="dex-legend">${esc(t('book.legend'))}</div>
      <section class="phrase-grid" id="phrase-grid">${cards}</section>

      <div class="row" style="margin-top:14px">
        <a class="btn btn-hero" href="#/play" id="book-go-play">${esc(t('book.goPlay'))}</a>
        <a class="btn btn-white" href="#/">${esc(t('nav.hubHome'))}</a>
      </div>
    </main>
    ${footer()}
  </div>`;

  bindHeader(root, { rerender });

  const say = (id, lang) => {
    const c = BOOK_CARDS.find((x) => x.id === id); if (!c) return;
    try { unlockAudio(); } catch (_) {}
    sfx.sfxTap();
    const text = lang === 'en' ? `${c.en}. ${c.exEn}` : `${c.ko}. ${c.exKo}`;
    stopSpeak();
    try { window.__adLastBookSay = { id, lang, text, ts: Date.now() }; } catch (_) {}
    speak(text, lang === 'en' ? 'en' : 'ko', { rate: 0.95, tag: 'book' });
  };
  root.querySelectorAll('.pc-say').forEach((b) => b.addEventListener('click', () => say(b.dataset.id, b.dataset.say)));
  window.__adBook = { cards: BOOK_CARDS.length, stamps: st.stamps, say };
  return () => { try { stopSpeak(); } catch (_) {} try { delete window.__adBook; } catch (_) { window.__adBook = null; } };
}
