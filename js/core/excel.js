// 🚗 AI 드라이브 · 내비게이션 3D — 전용 관리자 · 선생님 엑셀(.xlsx) 내보내기 (SheetJS 로컬 번들)
// · 정확히 6개 시트: 요약 · 학습자별 · 미션별 · 명령별 · 운전기록 · 날짜별
import {
  loadState, summary, deviceLearnerRow, sampleLearners, missionBreakdown, cmdBreakdown,
  MISSIONS, MISSION_MAP, CMD_IDS, DESTS, getLearningLang, getDoneCount,
} from './store.js?v=20261221-muse1';
import { DICT } from '../data/i18n-dict.js?v=20261221-muse1';

function missionKo(id) {
  const row = DICT[`mission.${id}.title`];
  return row ? row[0] : (id || '-');
}

function fmtDur(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const m = Math.floor(s / 60); const r = s % 60;
  return m > 0 ? `${m}분 ${r}초` : `${r}초`;
}
function fmtTs(iso) {
  if (!iso) return '-';
  try { return new Date(iso).toLocaleString('ko-KR'); } catch (_) { return String(iso); }
}
function modeKo(m) { return m === 'voice' ? '말로' : m === 'key' ? '자판' : m === 'click' ? '버튼' : m === 'rescue' ? '그림 칩' : (m || '-'); }
function levelKo(l) { return l === 3 ? '3단계 · 도전' : l === 2 ? '2단계 · 보통' : '1단계 · 쉬움'; }
function cmdKo(c) {
  const m = { straight: '직진', left: '좌회전', right: '우회전', uturn: '유턴', stop: '정지', slow: '천천히', go: '출발', honk: '빵빵(경적)', laneLeft: '왼쪽 차선', laneRight: '오른쪽 차선', park: '주차', timeout: '시간 초과' };
  return m[c] || c || '-';
}
function destKo(id) { const d = DESTS[id]; return d ? `${d.emoji} ${d.parkName.ko}` : (id || '-'); }

export function buildWorkbook({ includeSample = true, state = null } = {}) {
  const XLSX = window.XLSX;
  if (!XLSX) throw new Error('no-xlsx');
  const s = state || loadState();
  const sm = summary(s);
  const device = deviceLearnerRow(s);
  const samples = includeSample ? sampleLearners() : [];
  const learners = [...samples, device];
  const missions = missionBreakdown({ includeSample, state: s });
  const cmds = cmdBreakdown({ includeSample, state: s });
  const wb = XLSX.utils.book_new();

  const totalMissions = learners.reduce((n, l) => n + (l.missionIds ? l.missionIds.length : 0), 0);
  const totalCommands = learners.reduce((n, l) => n + (l.commands || 0), 0);
  const totalPlay = learners.reduce((n, l) => n + (l.playMs || 0), 0);
  const totalRescues = learners.reduce((n, l) => n + (l.rescues || 0), 0);
  const totalFails = learners.reduce((n, l) => n + (l.fails || 0), 0);

  // 1) 요약
  const summarySheet = [
    ['🚗 AI 드라이브 · 내비게이션 3D — 학습 기록 보고서'],
    ['생성 시각', fmtTs(new Date().toISOString())],
    ['포함 범위', includeSample ? `이 기기 실제 기록 + 샘플 학생 ${samples.length}명` : '이 기기 실제 기록만'],
    [],
    ['지표', '값'],
    ['학습자 수', learners.length],
    ['완료 미션 합계', `${totalMissions} / ${learners.length * MISSIONS.length}`],
    ['명령 성공 합계', totalCommands],
    ['그림 칩 구제 합계', totalRescues],
    ['실수 합계', totalFails],
    ['총 플레이 시간', fmtDur(totalPlay)],
    ['총 플레이 시간(분)', Math.round(totalPlay / 60000)],
    [],
    ['[이 기기 실제 기록]'],
    ['학습 언어', getLearningLang() === 'en' ? 'English (영고)' : '한국어 (말문클릭)'],
    ['완료 미션', `${getDoneCount(s)}/${MISSIONS.length}`],
    ['면허증 스탬프', sm.tierCode === 'global' ? '글로벌 드라이버' : sm.tierCode === 'veteran' ? '도심 베테랑' : sm.tierCode === 'rookie' ? '동네 초보' : '아직 없음'],
    ['오늘 명령', sm.todayCommands],
    ['전체 명령 성공', sm.totalCommands],
    ['말로 / 자판 / 버튼 / 그림 칩', `${sm.voice} / ${sm.typed} / ${sm.clicks} / ${sm.rescues}`],
    ['실수 / 잃은 하트', `${sm.fails} / ${sm.heartsLost}`],
    ['자유 길찾기 성공', `${sm.freeCount}/${sm.freeTotal}`],
    ['누적 플레이 시간', fmtDur(sm.playMs)],
    [],
    ['[11종 명령별 성공/실수/구제]', '이 기기 성공', '이 기기 실수', '이 기기 구제', '샘플 성공', '샘플 실수'],
    ...cmds.map((c) => [cmdKo(c.id), c.ok, c.fail, c.rescue, includeSample ? c.sampleOk : '', includeSample ? c.sampleFail : '']),
    [],
    ['[최근 7일]', '명령', '완료 미션', '실수', '플레이(초)'],
    ...sm.daily7.map((d) => [d.key, d.commands || 0, d.missions || 0, d.fails || 0, Math.round((d.playMs || 0) / 1000)]),
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(summarySheet);
  ws1['!cols'] = [{ wch: 34 }, { wch: 26 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws1, '요약');

  // 2) 학습자별
  const lHead = ['이름', '구분', '학습 언어', '완료 미션', '자유 길찾기', '명령 성공', '말로', '자판', '버튼', '그림 칩 도움', '실수', '플레이 시간(초)', '플레이 시간', '최근 활동'];
  const lRows = learners.map((l) => [
    l.name, l.demo ? '샘플' : '실제 기록', (l.lang || 'ko') === 'en' ? 'English' : '한국어',
    (l.missionIds || []).length, l.freeDone || 0, l.commands || 0, l.voice || 0, l.typed || 0, l.clicks || 0, l.rescues || 0, l.fails || 0,
    Math.round((l.playMs || 0) / 1000), fmtDur(l.playMs), fmtTs(l.lastAt),
  ]);
  const ws2 = XLSX.utils.aoa_to_sheet([lHead, ...lRows]);
  ws2['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 12 }, { wch: 7 }, { wch: 13 }, { wch: 12 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws2, '학습자별');

  // 3) 미션별 (8)
  const mHead = ['ID', '미션', 'Destination', '단계', '난이도', '목적지', '이 기기 완료', '완료 시각', '방법', '실수', '구제', '샘플 완료 학생'];
  const mRows = missions.map((m) => [
    m.id, missionKo(m.id), m.dest, m.steps, levelKo(m.level), destKo(m.dest),
    m.done ? 'O' : 'X', fmtTs(m.at), m.done ? modeKo(m.mode) : '-', m.done ? m.fails : '', m.done ? m.rescues : '', includeSample ? m.sampleDone : '',
  ]);
  const ws3 = XLSX.utils.aoa_to_sheet([mHead, ...mRows]);
  ws3['!cols'] = [{ wch: 7 }, { wch: 34 }, { wch: 12 }, { wch: 7 }, { wch: 14 }, { wch: 20 }, { wch: 11 }, { wch: 22 }, { wch: 9 }, { wch: 7 }, { wch: 7 }, { wch: 13 }];
  XLSX.utils.book_append_sheet(wb, ws3, '미션별');

  // 4) 명령별 (11종)
  const cHead = ['명령', 'Command id', '이 기기 성공', '이 기기 실수', '말로', '자판', '버튼', '그림 칩 구제', '샘플 성공', '샘플 실수', '샘플 구제'];
  const cRows = cmds.map((c) => [
    cmdKo(c.id), c.id, c.ok, c.fail, c.voice, c.key, c.click, c.rescue,
    includeSample ? c.sampleOk : '', includeSample ? c.sampleFail : '', includeSample ? c.sampleRescue : '',
  ]);
  const ws4 = XLSX.utils.aoa_to_sheet([cHead, ...cRows]);
  ws4['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws4, '명령별');

  // 5) 운전기록
  const gHead = ['시각', '학습자', '구분', '한 일', '목적지', '언어', '방법', '말·입력'];
  const gRows = [];
  learners.forEach((l) => {
    (l.log || []).forEach((g) => {
      const what = g.type === 'mission' ? `미션 완료: ${g.missionId ? missionKo(g.missionId) : ''}`
        : g.type === 'free' ? '자유 길찾기 도착'
        : g.type === 'fail' ? `실수 (기대: ${cmdKo(g.cmd)} / 실제: ${cmdKo(g.wrongCmd)})`
        : g.type === 'free-cmd' ? `자유 주행: ${cmdKo(g.cmd)}` : `단계 ${g.stepIndex || ''}: ${cmdKo(g.cmd)}`;
      gRows.push([fmtTs(g.ts), l.name, l.demo ? '샘플' : '실제 기록', what, destKo(g.dest) || '-', g.lang === 'en' ? 'English' : '한국어', modeKo(g.mode), g.text || '']);
    });
  });
  gRows.sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  const ws5 = XLSX.utils.aoa_to_sheet([gHead, ...gRows.slice(0, 800)]);
  ws5['!cols'] = [{ wch: 22 }, { wch: 22 }, { wch: 10 }, { wch: 30 }, { wch: 18 }, { wch: 9 }, { wch: 9 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, ws5, '운전기록');

  // 6) 날짜별 (이 기기 최근 7일)
  const dHead = ['날짜', '명령 성공', '완료 미션', '실수', '플레이 시간(초)'];
  const dRows = sm.daily7.map((d) => [d.key, d.commands || 0, d.missions || 0, d.fails || 0, Math.round((d.playMs || 0) / 1000)]);
  const ws6 = XLSX.utils.aoa_to_sheet([dHead, ...dRows]);
  ws6['!cols'] = [{ wch: 14 }, { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws6, '날짜별');

  return wb;
}

export function exportDrivingReport({ includeSample = true, state = null } = {}) {
  const XLSX = window.XLSX;
  const wb = buildWorkbook({ includeSample, state });
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  const filename = `AI드라이브3D_학습기록_${stamp}.xlsx`;
  XLSX.writeFile(wb, filename);
  return { filename, sheets: wb.SheetNames };
}
