# 🚗 AI 드라이브 · 내비게이션 3D — 말문클릭 · 영고 전용

**내비가 “앞에서 우회전하세요!” 하고 말하면, “우회전!” 하고 말해 운전해요.**

[![Live](https://img.shields.io/badge/라이브-henry88587113--tech.github.io%2Fai--drive--3d-16a566)](https://henry88587113-tech.github.io/ai-drive-3d/)
[![0원](https://img.shields.io/badge/비용-100%25_0원-ffcf5a)](#-0원-구조)
[![미션](https://img.shields.io/badge/미션-8개_음성%EB%AA%85%EB%A0%B9-10%EC%A2%85-2f8fe0)](#-%EC%97%AC%EB%93%A4%EA%B0%9C-%EC%9D%8C%EC%84%B1-%EB%AA%85%EB%A0%B9-10%EC%A2%85)

> 🇰🇷 **한국어 학습 = 말문클릭** · 🇺🇸 **English 학습 = 영고** — 이 두 곳에서만 쓰는 음성 운전 게임!
> 열린 3D 도심 도로(사거리 · 횡단보도 · 신호등 · 유턴 · 공사장 우회 · 버스 · 목적지 5곳)에서
> **① 👂 내비 따라 운전** 과 **② 🧠 자유 길찾기** 두 가지 모드로 운전 표현을 몸으로 익혀요.
> 실수해도 **“빵빵! 쿵!”** 하고 살짝 튕길 뿐, 무섭지 않아요 — 초1 · 70대도 웃으며 하는 3단계 구제 루프!

👉 **바로 놀기: https://henry88587113-tech.github.io/ai-drive-3d/**
👉 허브: https://henry88587113-tech.github.io/playon-3d/#/  (앱 안의 `🏠 홈` 이 허브로 연결됩니다)

![AI 드라이브 3D 미리보기](assets/hero-drive.jpg)

---

## 🛣️ 열린 3D 도심 도로

| 요소 | 설명 |
|---|---|
| 🚦 **사거리 9곳** | 3×3 도심 도로(가로·세로 각 3줄) · 사거리마다 4방향 **횡단보도** + 정지선 + 신호등(빨강/노랑/초록 · 16초 주기) |
| 🚶 **보행자** | 횡단보도 미션에서는 보행자가 실제로 건너요 → 빨간불처럼 **정지**! |
| ↩️ **유턴 구간** | 사거리 중앙 유턴 표지 · 바닥 힌트 화살표가 도는 방향을 보여 줘요 |
| 🚧 **공사장 우회** | 서행 미션에서 앞에 공사장이 나타나요 → **천천히** |
| 🚌 **앞차 버스** | 경적 미션에서 버스가 앞을 막아요 → **빵빵!** |
| 🏥 ☕ 🏪 ✈️ 🌳 **목적지 5곳** | 병원 · 카페 · 편의점 · 공항 · 공원 (각 건물 + 주차 베이 P + 도착 링) |
| 🚗 **내 차** | 귀여운 노란 3D 자동차(앞유리 눈·미소) · 브레이크등 · 방향지시등 · 경적 파동 3링! |

## 🎤 핵심 음성 명령 10종 (무공백 한국어 · 영어 모두!)

| # | 명령 | 한국어 (예) | English (예) | 3D 동작 |
|---|---|---|---|---|
| 1 | ⬆️ 직진 | 직진 · 앞으로 · 앞으로가 · 곧장가 | go straight · gostraight · straight · forward | 다음 사거리까지 곧장 |
| 2 | ⬅️ 좌회전 | 좌회전 · 왼쪽 · 왼쪽으로 | turn left · turnleft · left | 왼쪽으로 90° |
| 3 | ➡️ 우회전 | 우회전 · 오른쪽 · 오른쪽으로 | turn right · turnright · right | 오른쪽으로 90° |
| 4 | ↩️ 유턴 | 유턴 · 돌아 · 돌아가 | make a u-turn · uturn · turn around | 반대 방향으로 |
| 5 | 🛑 정지 | 정지 · 멈춰 · 멈춰요 · 서 | stop · halt · brake | 정지선에서 멈춤 (브레이크등!) |
| 6 | 🐢 천천히 | 천천히 · 서행 | slow down · slow · slowly | 서행 (공사장 통과) |
| 7 | ▶️ 출발 | 출발 · 가 · 가세요 | go · start · drive | 신호 초록 → 출발 |
| 8 | 📣 경적 | 빵빵 · 경적 | honk · beep · horn | 빵빵! 파동 3링 → 버스 비켜요 |
| 9 | 🚗⬅️ 왼쪽 차선 | 왼쪽 차선 · 왼차선 · 차선을왼쪽으로 | change lane left · left lane | 왼쪽 차선으로 변경 |
| 9 | 🚗➡️ 오른쪽 차선 | 오른쪽 차선 · 오른차선 · 차선을오른쪽으로 | change lane right · right lane | 오른쪽 차선으로 변경 |
| 10 | 🅿️ 주차 | 주차해 · 주차 · 파킹 | park · parking · pull over | 목적지 주차 베이로 입차 → 완료! |

→ `js/data/commands.js` 의 파서가 **띄어쓰기 없이도** 인식하고, **QA에서 167개 문장(기본 125 + STT 오인식 보강 42) 전수 감사 0오류**입니다.

## 🎮 2가지 모드

### ① 👂 내비 따라 운전 (기본 추천)
- 내비가 **“앞에서 우회전하세요!”** / **“Turn right ahead!”** 하고 **성우 음성**으로 안내해요.
- **5초**(`🐢 느리게` 연습 모드는 **8초**!) 카운트다운 안에 **말로**(🎤 마이크) · **자판으로** · **그림 칩으로** 명령하면 차가 부드럽게 움직여요.
- 미션 **8개** — 카페·편의점·병원·공원·공항을 돌며 직진·좌회전·우회전·유턴·정지(빨간불/보행자)·출발·서행·경적·차선 변경·주차를 골고루 연습해요.
- 완료한 미션은 다시 나오지 않아요 (중복 0 · `m1` → `m8`).

### ② 🧠 자유 길찾기
- 목적지(**병원 · 카페 · 편의점 · 공항**)를 주면 **스스로 말로 운전**해 도착!
- 도착 지점에서 **“주차해!”** 하면 성공! 길을 잃으면 `💡 길 안내 보기` 로 참고 경로를 볼 수 있어요.
- 도시 끝에서 직진하면 부드럽게 “여기서는 유턴만 할 수 있어요!” 안내.

### 🧸 말을 안 하거나 늦으면? (초1 · 70대 안심 3단계 구제)
1. `🔊 AI 0.75배속 내비 듣기` — 천천히 다시 듣기 (무제한!)
2. `🎤 말로 운전하기` — 크고 시원한 마이크 버튼 · 큰 자판 · 큰 그림 명령 칩 11개
3. **2번 실수/미응답 → 큰 그림 칩 3개 구제!** 그중 정답을 누르면 바로 실행 (감점 없음)
- 미응답·오답은 무섭지 않게 **“빵빵! 쿵!”** + 차가 살짝 튕김 + **하트 ❤️ 3개 중 1개 감소**.
- 하트 0 → **재도전 팝업** (`🔄 이 구간부터 다시` / `🏠 홈으로`) — 같은 단계에서 하트 3개로 다시 시작!
- `🐢 느리게(연습 모드)` 토글은 **기본 ON** (내비 0.75배속 · 8초).

## 🪪 수집 · 성장 · 관리자

| 메뉴 | 내용 |
|---|---|
| 🪪 **면허증 스탬프** | 미션 **1개 → 동네 초보** · **4개 → 도심 베테랑** · **8개 → 글로벌 드라이버** (완주 카드 + 도감에 표시 · `localStorage`) |
| 📖 **운전 표현 도감 (`#/book`)** | 운전 표현 **11장 카드** — 카드마다 **🇰🇷 한국어 🔊** · **🇺🇸 English 🔊** (성우 음성!) + 예문 |
| ⚙️ **전용 관리자 (`#/admin`)** | 샘플(🧪 가상 학생 4명: 초1 지민 · 초2 서윤 · 70대 순자 · English 학습 Minh) ↔ **실제 기록만** 토글 · 학습자별·미션별·명령별·운전기록 표 · **엑셀 `.xlsx` 6시트**(요약·학습자별·미션별·명령별·운전기록·날짜별) 내보내기 |

## 🌐 황금 표준

- **7개국어 UI** (`ko · en · ja · zh · vi · id · es`) 드롭다운 + **`[🇰🇷 한국어 말문클릭 | 🇺🇸 English 영고]`** 1버튼 학습 언어 전환 (내비 문구·명령 칩·음성 언어가 함께 바뀜) — 비한국어 화면 **잔존 한글 0건** (QA 감사)
- **모바일 390px에서 3D 도로 80%+ 오픈** (상단 1줄 `📍 지금 할 일` 내비 배지 · 하단 슬림바 · 카운트다운은 미션 카드 옆)
- **PWA `📲 앱 설치`** + `sw.js` (network-first) · `manifest.webmanifest`
- **WebGL 차단 시 자동 우회**: 친절한 안내 → **`[🗺️ 2D 미니맵으로 바로 운전]`** (`#/play?mode=2d`) — 같은 미션·구제·스탬프가 2D에서도 그대로!
- **오류 수집기** `error-reporter.js` (`data-bmn-site="aidrive3d"`)
- **외부 CDN/서버/로그인 0** — Three.js r160 · SheetJS 로컬 번들. 유일한 외부 요청은 **무료 성우 음성 서버**(`younggo-voice-api.vercel.app/api/tts`) 1곳.

## 🔊 AI 음성 안내 — 무료 성우 서버 1순위

| 항목 | 값 |
|---|---|
| 1순위 | **`https://younggo-voice-api.vercel.app/api/tts`** (무료 · 추가 비용 0원) |
| 한국어 | `voice=ko-KR-SunHiNeural` · **0.75배속 = `rate=-25%`** · 보통 `+0%` |
| English | `voice=en-US-JennyNeural` · 0.75배속 `-25%` |
| 캐시 | 메모리 Map(최대 60개) + blob URL 재사용 · 같은 문장은 즉시 재생 |
| 안전장치 | **2.5초 타임아웃** · 실패/오프라인/재생 차단 시 **`speechSynthesis` 자동 폴백** |
| 검증 | QA에서 실제 `200 · audio/mpeg` 응답 · 파라미터(`voice`, `rate`) 확인 |

## 💸 0원 구조

- 정적 GitHub Pages (공개 저장소 `henry88587113-tech/ai-drive-3d`) — 서버·DB·로그인 없음
- 학습 기록은 브라우저 `localStorage` (`ad3d_v1` 등) — 비용 0
- 음성은 무료 성우 서버(1곳) + 브라우저 내장 `speechSynthesis` 폴백 — 비용 0
- 외부 CDN 없음 (Three.js · SheetJS 저장소 내 번들)

## 🗂️ 폴더 구조

```
index.html                  진입점 (error-reporter.js site=aidrive3d)
manifest.webmanifest   sw.js  PWA · network-first 캐시
assets/  icon-192.png · icon-512.png · hero-drive.jpg
css/style.css
js/app.js                   해시 라우터 (#/ · #/play · #/play?mode=2d · #/play?mode=free · #/book · #/admin)
js/core/  i18n · tts · voice · sfx · ui · pwa · webgl-fallback · error-reporter · store · excel
js/data/  game.js (도심 도로·목적지·8미션·경로 계산) · commands.js (음성 명령 파서 10종) · i18n-dict.js (7개국어 사전)
js/three/ engine.js · drive3d.js (3D 도심: 도로·건물·신호등·차·보행자·공사장·버스·카메라)
js/screens/ common · home · play · book · admin
js/vendor/ three.module.min.js (r160) · xlsx.full.min.js
docs/  PLAY-GUIDE.md · QA-REPORT.md
tests/ qa_ai_drive_3d.py   자동 QA (데스크톱 1280 · 모바일 390 · 2D 우회 · 7개국어 · 라이브)
```

## 🧪 자동 QA

```bash
python3 tests/qa_ai_drive_3d.py local     # 로컬 126/126 PASS
python3 tests/qa_ai_drive_3d.py live      # 라이브 126/126 PASS
```

자세한 결과는 [docs/QA-REPORT.md](docs/QA-REPORT.md), 사용법은 [docs/PLAY-GUIDE.md](docs/PLAY-GUIDE.md).

---

연결: **말문클릭** · **영고** 의 `#/more` 4번째 카드 · **플레이온 3D 허브** (`playon-3d/#/`)
