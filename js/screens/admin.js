// 🚗 AI 드라이브 · 내비게이션 3D — ⚙️ 전용 관리자 · 선생님 (샘플 데이터 배지 + 실제 기록 전환 + 엑셀 .xlsx 6시트)
import { t, esc } from '../core/i18n.js?v=20261221-muse1';
import { header, bindHeader, footer } from './common.js?v=20261221-muse1';
import { openModal, closeModal, toast, ICON_X } from '../core/ui.js?v=20261221-muse1';
import * as sfx from '../core/sfx.js?v=20261221-muse1';
import * as store from '../core/store.js?v=20261221-muse1';
import { exportDrivingReport } from '../core/excel.js?v=20261221-muse1';
import { DESTS, TOTAL_MISSIONS } from '../data/game.js?v=20261221-muse1';

function fmtDur(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const m = Math.floor(s / 60); const r = s % 60;
  if (m >= 60) return `${Math.floor(m / 60)}${t('common.hour')} ${m % 60}${t('common.min')}`;
  return m > 0 ? `${m}${t('common.min')} ${r}${t('common.sec')}` : `${r}${t('common.sec')}`;
}
function fmtTs(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch (_) { return '—'; }
}
function modeLabel(m) {
  return m === 'voice' ? t('admin.modeVoice') : m === 'key' ? t('admin.modeKey') : m === 'click' ? t('admin.modeClick') : m === 'rescue' ? t('admin.modeRescue') : (m || '—');
}
function levelLabel(l) { return l === 3 ? t('admin.level3') : l === 2 ? t('admin.level2') : t('admin.level1'); }
function dictT(key) { return t(key); }
function cmdName(c) { return t(`cmd.${c}.name`); }

export function mountAdmin(root, { rerender } = {}) {
  let includeSample = true;

  root.innerHTML = `
  <div class="page notranslate" translate="no">
    ${header('admin')}
    <main class="page-main" id="admin-main"></main>
    ${footer()}
  </div>`;
  const main = root.querySelector('#admin-main');

  function draw() {
    const st = store.loadState();
    const sm = store.summary(st);
    const device = store.deviceLearnerRow(st);
    const samples = store.sampleLearners();
    const learners = includeSample ? [...samples, device] : [device];
    const missions = store.missionBreakdown({ includeSample, state: st });
    const cmds = store.cmdBreakdown({ includeSample, state: st });

    const totalMissionsDone = learners.reduce((n, l) => n + (l.missionIds ? l.missionIds.length : 0), 0);
    const totalCommands = learners.reduce((n, l) => n + (l.commands || 0), 0);
    const totalPlay = learners.reduce((n, l) => n + (l.playMs || 0), 0);

    const learnerRows = learners.map((l) => `<tr class="${l.demo ? 'is-demo' : 'is-real'}">
        <td><b>${esc(l.nameKey ? t(l.nameKey) : l.name)}</b></td>
        <td><span class="tag ${l.demo ? 'tag-sample' : 'tag-real'}">${esc(l.demo ? t('admin.sampleLearner') : t('admin.realLearner'))}</span></td>
        <td>${(l.lang || 'ko') === 'en' ? t('admin.langEn') : t('admin.langKo')}</td>
        <td><b>${(l.missionIds || []).length}</b> / ${TOTAL_MISSIONS}</td>
        <td>${l.freeDone || 0}</td>
        <td>${l.commands || 0}</td>
        <td>${l.voice || 0}</td>
        <td>${l.rescues || 0}</td>
        <td>${esc(fmtDur(l.playMs))}</td>
        <td>${esc(fmtTs(l.lastAt))}</td>
      </tr>`).join('');

    const missionRows = missions.map((m) => {
      const d = DESTS[m.dest];
      return `<tr class="${m.done ? 'is-done' : ''}">
        <td class="adm-mid">${esc(m.id)}</td>
        <td><b>${esc(dictT(`mission.${m.id}.title`))}</b></td>
        <td>${d ? d.emoji + ' ' + esc(dictT(d.nameKey)) : m.dest}</td>
        <td>${esc(levelLabel(m.level))}</td>
        <td>${m.done ? `<span class="tag tag-real">✅ ${esc(t('admin.missionDone'))}</span>` : `<span class="adm-todo">${esc(t('admin.missionTodo'))}</span>`}</td>
        <td>${m.done ? esc(modeLabel(m.mode)) : '—'}</td>
        <td>${m.done ? `${m.fails} / ${m.rescues}` : '—'}</td>
        <td>${esc(fmtTs(m.at))}</td>
        ${includeSample ? `<td class="sample-col">${m.sampleDone}</td>` : ''}
      </tr>`;
    }).join('');

    const cmdRows = cmds.map((c) => `<tr class="${c.ok ? 'has-real' : ''}">
        <td><b>${esc(cmdName(c.id))}</b> <small class="adm-mid">${esc(c.id)}</small></td>
        <td><b>${c.ok}</b></td>
        <td>${c.fail}</td>
        <td>${c.voice}</td>
        <td>${c.key}</td>
        <td>${c.click}</td>
        <td>${c.rescue}</td>
        ${includeSample ? `<td class="sample-col">${c.sampleOk} / ${c.sampleFail} / ${c.sampleRescue}</td>` : ''}
      </tr>`).join('');

    const logRows = [];
    learners.forEach((l) => {
      (l.log || []).slice(0, 8).forEach((g) => {
        const pl = g.dest && DESTS[g.dest] ? DESTS[g.dest].emoji + ' ' + dictT(DESTS[g.dest].nameKey) : (g.missionId ? dictT(`mission.${g.missionId}.title`) : '—');
        const what = g.type === 'mission' ? `🏆 ${t('play.mission')}`
          : g.type === 'free' ? `🧠 ${t('admin.freeDone')}`
          : g.type === 'fail' ? `💥 ${t('admin.colFail')} (${cmdName(g.cmd)} / ${g.wrongCmd === 'timeout' ? '⏱' : cmdName(g.wrongCmd)})`
          : g.type === 'free-cmd' ? `🎤 ${cmdName(g.cmd)}` : `📍 ${g.stepIndex || ''}: ${cmdName(g.cmd)}`;
        logRows.push(`<tr class="${l.demo ? 'is-demo' : 'is-real'}">
          <td>${esc(fmtTs(g.ts))}</td>
          <td>${esc(l.nameKey ? t(l.nameKey) : l.name)}</td>
          <td>${esc(what)}</td>
          <td>${esc(pl)}</td>
          <td>${g.lang === 'en' ? '🇺🇸' : '🇰🇷'} ${esc(modeLabel(g.mode))}</td>
          <td class="adm-text learn-ko">${esc(g.text || '—')}</td>
        </tr>`);
      });
    });
    const logHtml = logRows.length ? logRows.join('') : `<tr><td colspan="6" class="hr-empty">${esc(t('admin.noData'))}</td></tr>`;

    main.innerHTML = `
      <section class="page-head">
        <div>
          <h1>${esc(t('admin.title'))}</h1>
          <p>${esc(t('admin.sub'))}</p>
        </div>
        <div class="row admin-actions">
          <div class="seg" role="group" aria-label="data mode">
            <button type="button" class="seg-btn ${includeSample ? 'on' : ''}" id="adm-sample" aria-pressed="${includeSample}">${esc(t('admin.toggleSample'))}</button>
            <button type="button" class="seg-btn ${!includeSample ? 'on' : ''}" id="adm-real" aria-pressed="${!includeSample}">${esc(t('admin.toggleReal'))}</button>
          </div>
          <button type="button" class="btn btn-hero" id="adm-export">${esc(t('admin.export'))}</button>
        </div>
      </section>

      <div class="adm-badge ${includeSample ? 'sample' : 'real'}" id="adm-badge">${includeSample ? esc(t('admin.sampleBadge')) : esc(t('admin.realBadge'))}</div>
      ${includeSample ? `<p class="adm-note">${esc(t('admin.sampleNote'))}</p>` : ''}

      <section class="stat-grid">
        <div class="stat-card s1"><span>${esc(t('admin.totalLearners'))}</span><b>${learners.length}</b><small>${includeSample ? `${esc(t('admin.sampleLearner'))} ${samples.length} + ${esc(t('admin.realLearner'))} 1` : esc(t('admin.realLearner')) + ' 1'}</small></div>
        <div class="stat-card s2"><span>${esc(t('admin.totalMissions'))}</span><b>${totalMissionsDone}</b><small>/ ${learners.length * TOTAL_MISSIONS}</small></div>
        <div class="stat-card s3"><span>${esc(t('admin.totalCommands'))}</span><b>${totalCommands}</b><small>${esc(t('admin.deviceRecord'))}: ${sm.totalCommands}</small></div>
        <div class="stat-card s4"><span>${esc(t('admin.totalPlay'))}</span><b>${esc(fmtDur(totalPlay))}</b><small>${esc(t('admin.deviceRecord'))}: ${esc(fmtDur(sm.playMs))} · 🧠 ${totalMissionsDone}</small></div>
      </section>

      <section class="panel">
        <h2>👩‍🏫 ${esc(t('admin.learners'))}</h2>
        <div class="table-wrap">
          <table class="adm-table">
            <thead><tr>
              <th>${esc(t('admin.colName'))}</th><th>${esc(t('admin.colType'))}</th><th>${esc(t('admin.colLang'))}</th><th>${esc(t('admin.colMissions'))}</th><th>${esc(t('admin.freeDone'))}</th><th>${esc(t('admin.colCommands'))}</th><th>${esc(t('admin.colVoice'))}</th><th>${esc(t('admin.colHelp'))}</th><th>${esc(t('admin.colPlay'))}</th><th>${esc(t('admin.colLast'))}</th>
            </tr></thead>
            <tbody>${learnerRows}</tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2>${esc(t('admin.missionTable'))}</h2>
        <div class="table-wrap">
          <table class="adm-table adm-missions">
            <thead><tr>
              <th>ID</th><th>${esc(t('admin.colMission'))}</th><th>${esc(t('admin.colDest'))}</th><th>${esc(t('admin.colLevel'))}</th><th>${esc(t('admin.colDone'))}</th><th>${esc(t('admin.colMode'))}</th><th>${esc(t('admin.colFail'))} / ${esc(t('admin.colHelp'))}</th><th>${esc(t('admin.colTime'))}</th>
              ${includeSample ? `<th class="sample-col">${esc(t('admin.sampleLearner'))}</th>` : ''}
            </tr></thead>
            <tbody>${missionRows}</tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2>${esc(t('admin.cmdTable'))}</h2>
        <div class="table-wrap">
          <table class="adm-table adm-cmds">
            <thead><tr>
              <th>${esc(t('admin.colCmd'))}</th><th>${esc(t('admin.colOK'))}</th><th>${esc(t('admin.colFail'))}</th><th>${esc(t('admin.colVoice'))}</th><th>${esc(t('admin.modeKey'))}</th><th>${esc(t('admin.modeClick'))}</th><th>${esc(t('admin.modeRescue'))}</th>
              ${includeSample ? `<th class="sample-col">${esc(t('admin.sampleLearner'))} (OK / ${esc(t('admin.colFail'))} / ${esc(t('admin.modeRescue'))})</th>` : ''}
            </tr></thead>
            <tbody>${cmdRows}</tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2>${esc(t('admin.logTable'))}</h2>
        <div class="table-wrap">
          <table class="adm-table">
            <thead><tr>
              <th>${esc(t('admin.colTime'))}</th><th>${esc(t('admin.colName'))}</th><th>${esc(t('admin.colAction'))}</th><th>${esc(t('admin.colDest'))}</th><th>${esc(t('admin.colMode'))}</th><th>${esc(t('admin.colText'))}</th>
            </tr></thead>
            <tbody>${logHtml}</tbody>
          </table>
        </div>
      </section>

      <div class="row" style="margin-top:14px">
        <button type="button" class="btn btn-white" id="adm-reset">${esc(t('admin.reset'))}</button>
        <button type="button" class="btn btn-hero" id="adm-export2">${esc(t('admin.export'))}</button>
      </div>`;

    main.querySelector('#adm-sample')?.addEventListener('click', () => { sfx.sfxTap(); includeSample = true; draw(); });
    main.querySelector('#adm-real')?.addEventListener('click', () => { sfx.sfxTap(); includeSample = false; draw(); });
    main.querySelectorAll('#adm-export, #adm-export2').forEach((b) => b.addEventListener('click', doExport));
    main.querySelector('#adm-reset')?.addEventListener('click', () => {
      sfx.sfxTap();
      openModal(`
        <button class="x" data-close aria-label="${esc(t('common.close'))}">${ICON_X}</button>
        <h3>${esc(t('admin.resetTitle'))}</h3>
        <p style="margin-top:8px">${esc(t('admin.resetBody'))}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
          <button type="button" class="btn btn-red" id="adm-reset-yes">${esc(t('admin.resetYes'))}</button>
          <button type="button" class="btn btn-white" data-close>${esc(t('common.cancel'))}</button>
        </div>`);
      document.querySelector('#adm-reset-yes')?.addEventListener('click', () => {
        store.resetAll(); closeModal(); toast(t('admin.resetDone'), 1800); draw();
      });
    });
  }

  function doExport() {
    sfx.sfxTap();
    try {
      const st = store.loadState();
      const res = exportDrivingReport({ includeSample, state: st });
      toast(`📊 ${t('admin.exported')} (${res.sheets.length} sheets)`, 2400);
      window.__adLastExport = { ok: true, ...res, ts: Date.now(), includeSample };
    } catch (e) {
      console.warn('[excel]', e);
      toast(t('admin.exportFail'), 2600);
      window.__adLastExport = { ok: false, error: String(e && e.message), ts: Date.now() };
    }
  }

  bindHeader(root, { rerender });
  draw();

  window.__adAdmin = {
    get includeSample() { return includeSample; },
    setSample(on) { includeSample = !!on; draw(); },
    export: () => { doExport(); return window.__adLastExport; },
  };

  return () => { try { delete window.__adAdmin; } catch (_) { window.__adAdmin = null; } };
}
