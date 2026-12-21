# 🧪 AI 드라이브 · 내비게이션 3D — QA 리포트

- 일시: **2026-12-20 (KST)** · P0 수리 검증 반영 (`?v=20261221-muse1`, `sw.js ad3d-v2`, 커밋 `66e33de`)
- 대상: 로컬 (`/workspace/ai-drive-3d/`) · 라이브 (`https://henry88587113-tech.github.io/ai-drive-3d/`)
- 자동 테스트: `tests/qa_ai_drive_3d.py` (Playwright · Chromium headless · SwiftShader)
- 스크린샷·증빙: `/workspace/downloads/qa-ai-drive-3d/` (`desktop_*`, `mobile_*`, `fallback_*`, `p0_*`, `live-desktop_*`, `live-mobile_*`, `live-fallback_*`, `live-p0_*`, `*.xlsx`, `qa_results_local.json`, `qa_results_live.json`)

## 결과 요약

| 실행 | 데스크톱 1280 | 모바일 390 | WebGL 우회 | 7개국어 | **P0 실전** | 합계 |
|---|---|---|---|---|---|---|
| **로컬** | 67/67 | 22/22 | 5/5 | 6/6 | **26/26** | **126/126 PASS** |
| **라이브 (GitHub Pages)** | 67/67 | 22/22 | 5/5 | 6/6 | **26/26** | **126/126 PASS** |

- 콘솔 오류 **0** · 404 **0** · pageerror **0** (라이브 전체)
- 가로 넘침 **0px** (데스크톱 · 모바일 390 · 2D 모드)
- 비한국어 화면 잔존 한글 **0건** (7개국어 사전 **281키** × 7언어 빈칸 0 + 실제 화면 6개 외국어 × 4페이지 감사)

---

## 1) 음성 명령 파서 전수 감사 — 10종(11개 id) · **167문장 0오류**

- 한국어 무공백/공백 · 영어 무공백/공백 · 단음절(`서`, `가`, `고`, `고고`) · 오인식 방지(`ahead` 제외) 포함 **기본 125건 + STT 오인식 보강 42건 = 167건 모두 기대한 명령으로 매핑** (`ok=167/167`, `bad=[]`)
- STT 보강: `자회전·우애전·오른·레프트·라이트·고스트레이트·쭉가·쭈욱·유튼·멈추·멈쳐·스탑·잠깐·느리게·천천이·조심·파크·출발해` 등 / `고`·`고고`·`서`·`가` 는 **exact 전용**(`고속도로`·`가서`·`서울` 등은 명령 아님)
- 11개 명령 id 모두 인식: `straight · left · right · uturn · stop · slow · go · honk · laneLeft · laneRight · park`
- 구제 칩 보기: 명령마다 **3개 · 정답 포함 · 중복 0** (11/11)

## 2) 8개 미션 경로 시뮬레이션

| 미션 | 목적지 | 명령 순서 | 결과 |
|---|---|---|---|
| m1 | ☕ 카페 | straight › right › park | ✅ |
| m2 | 🏪 편의점 | straight › straight › right › uturn › park | ✅ |
| m3 | 🏥 병원 | stop(빨간불) › go › straight › uturn › park | ✅ |
| m4 | 🌳 공원 | slow(공사장) › straight › left › park | ✅ |
| m5 | ✈️ 공항 | laneLeft › straight › right › straight › uturn › park | ✅ |
| m6 | 🏥 병원 | straight › right › stop(보행자) › right › park | ✅ |
| m7 | 🏪 편의점 | honk(버스) › straight › laneLeft › straight › left › park | ✅ |
| m8 | ✈️ 공항 | laneLeft › straight › laneRight › straight › right › uturn › park | ✅ |

- 모든 미션이 **목적지 접근 상태(위치·방향)** 에서 끝나고 `park` 로 종료 · 도시 밖(edge) 진입 **0회**
- 8개 미션 합계 명령 커버리지: straight 12 · park 8 · right 6 · uturn 4 · laneLeft 3 · stop 2 · left 2 · go 1 · slow 1 · honk 1 · laneRight 1 → **10종 전부 등장**
- 실제 화면에서도 m1~m8 을 순서대로 완주 (중복 0 · 각 미션 주차 직전 좌표 일치 실측)

## 3) 내비 따라 운전 · 실패/구제/재도전 실측 (데스크톱 REAL 1280)

| 검증 | 실측 결과 |
|---|---|
| 첫 진입 | `m1` · `내비 따라` · `🐢 느리게 기본 ON` · 카운트다운 **8초** · 내비 `직진하세요!` |
| 🔊 듣기 | 성우 서버 **`ko-KR-SunHiNeural`, `rate=-25%`**, HTTP **200**, `audio/mpeg`, **15,408 B**, `source=voice-api` |
| 정답 ‘직진’ | 부드럽게 실행 → 다음 단계 `앞에서 우회전하세요!` (차 위치 `z=-17.5` 정지선) |
| 틀린 명령 ‘좌회전’ | **`빵빵! 쿵! 지금은 우회전이에요!`** · ❤️ 3→2 · 같은 단계 유지 · 구제 아님 |
| 미응답(타임아웃) | ❤️ 2→1 · 2번째 실수 → **구제 칩 3개** (`right·left·straight`, 정답 포함 · 칩 높이 크게) |
| 구제 칩 오답 | 감점 없음 · 그대로 (하트 1 유지) |
| 구제 칩 정답 | 우회전 실행 → `목적지예요! 주차하세요!` → ‘주차해’ → **완료 카드 + 🪪 동네 초보** |
| 다음 미션 | m2 시작 · 하트 3 회복 |
| 🐢 느리게 OFF | 카운트다운 **5초**로 변경 |
| 실제 타이머 만료 | 미응답 → 하트 -1 · 2번째 실수 → 구제 칩 |
| 하트 0 | **재도전 팝업** (`🔄 이 구간부터 다시`) → 하트 3 · 같은 단계부터 재시작 |
| 8개 완주 | 8/8 · **동네 초보 → 도심 베테랑 → 글로벌 드라이버** 스탬프 3등급 저장 · 모두 완주 카드 |
| 🔄 다시 도전하기 | 미션 0/8 초기화 · **스탬프 보존** |

### 🇺🇸 English(영고) 학습 모드
- `🇺🇸 English` 전환 → 내비 `Go straight!` · 명령 칩 `Go straight / Turn left / Turn right …`
- 🔊 듣기 → **`en-US-JennyNeural`, `rate=-25%`**, 200, **14,112 B**, `source=voice-api`
- 무공백 명령 `gostraight` → `Turn right ahead!` · `turnright` → `You have arrived! Park the car!` · `park please` → 완주

### ② 🧠 자유 길찾기
- 전환 시 목적지 배정(병원) · 카운트다운 없음 · 내비 `🧠 병원에 가서 주차하세요!`
- 목적지 아닌 곳에서 ‘주차해’ → **완료 아님** · 부드러운 안내 `여기에는 주차할 곳이 없어요! 목적지 앞에서 "주차해"라고 말해 보세요.`
- 참고 경로 `right › right › uturn › park` 로 운전 → 도착 안내 → ‘주차해’ → **자유 길찾기 성공!** · 성공 1회 기록

## 4) 2D 미니맵 운전 (`#/play?mode=2d`) · WebGL 우회

| 검증 | 실측 |
|---|---|
| 2D 진입 | 지도(정사각형) · 목적지 5곳 · 주차 베이 5곳 · 내 차 마커 · 바닥 힌트 화살표 |
| 명령 실행 | ‘직진’ → 차 위치 이동 · 단계 진행 · 미션 완주까지 동일 동작 |
| 차 마커 | 지도 영역 안에 표시 |
| WebGL 차단 시 | `3D 화면을 열 수 없어요` 안내 + `[🗺️ 2D 미니맵으로 바로 운전]` · `[다시 시도]` |
| 2D 버튼 클릭 | `#/play?mode=2d` 로 이동 · 차·명령 실행 정상 · 콘솔 오류 0(WebGL 차단 메시지 제외) |

## 5) 📖 운전 표현 도감 (`#/book`) · ⚙️ 관리자 (`#/admin`) · 엑셀

- 도감: 표현 카드 **11장** · 한/영 🔊 버튼 각 **11개** · 스탬프 3칸(획득 표시)
- 카드 🔊 한국어: `우회전. 앞에서 우회전하세요.` → `ko-KR-SunHiNeural`, 200, 26,064 B
- 카드 🔊 English: `Turn right. Turn right ahead.` → `en-US-JennyNeural`, 200, 21,888 B
- 관리자: 샘플 데이터(🧪 가상 학생 4명) 기본 표시 → **실제 기록만** 전환 시 샘플 행 0 · 이 기기 기록에 미션/명령/자유 길찾기 반영
- 엑셀 `.xlsx` 다운로드: `AI드라이브3D_학습기록_YYYYMMDD_HHMM.xlsx` (**52,078 B**)
  - zip 무결성 OK · 시트 **정확히 6개**: `요약 · 학습자별 · 미션별 · 명령별 · 운전기록 · 날짜별`
  - 시트 XML에 `AI 드라이브` · `동네 초보/글로벌 드라이버` · `우회전` · `직진` · `자유 길찾기` 문자열 포함 확인

## 6) 성우 음성 서버 (`younggo-voice-api.vercel.app/api/tts`) 실측

| 호출 | text | voice | rate | 결과 |
|---|---|---|---|---|
| 내비(한국어, 느리게) | 직진하세요! | `ko-KR-SunHiNeural` | `-25%` | **200** · `audio/mpeg` · 15,408 B |
| 내비(English, 느리게) | Go straight! | `en-US-JennyNeural` | `-25%` | **200** · `audio/mpeg` · 14,112 B |
| 직접 확인 | 앞에서 우회전하세요! | `ko-KR-SunHiNeural` | `+0%` | **200** · `audio/mpeg` · 14,832 B |
| 직접 확인 | Turn right ahead! | `en-US-JennyNeural` | `+0%` | **200** · `audio/mpeg` · 11,232 B |
| 직접 확인(0.75배속) | 앞에서 우회전하세요! | `ko-KR-SunHiNeural` | `-25%` | **200** · `audio/mpeg` · 19,728 B |
| 직접 확인(0.75배속) | Turn right ahead! | `en-US-JennyNeural` | `-25%` | **200** · `audio/mpeg` · 14,832 B |

- 파라미터 규칙 준수: `voice` = `^[a-zA-Z]{2,3}-[A-Za-z]{2,4}-[A-Za-z0-9]+Neural$` · `rate` = `^[+-]\d{1,3}%$` (`+` → `%2B` 인코딩) · text ≤ 500자
- **2.5초 타임아웃** · 메모리 Map 캐시(최대 60개, blob URL) — 같은 문장은 즉시 재생(QA에서 `cached:true` 확인)
- **실패/오프라인 자동 폴백 실측**: fetch를 거절시켰을 때 `apiOk:false`, `fallbackFrom:'voice-api'`, `fallbackTried:true` → `speechSynthesis` 호출 시도 확인 (헤드리스에는 음성 엔진이 없어 `source:'none'` — 실제 브라우저·폰에서는 내장 음성으로 낭독)

## 7) 모바일 390 × 844 실측 (3D 오픈 80%+)

| 항목 | 실측 |
|---|---|
| **3D 스테이지 오픈 비율** | **753px / 844px = 89.2%** ✅ (자유 길찾기에서도 89.2%) |
| 상단바 | **47px** (≤52) · `🏠` · `🎯 n/8`(숨김) · `🪪` · `🔊` · `📲` · 🌐 7개국어 드롭다운(86px) |
| 하단 슬림바 | **44px** (≤48) · 모드 탭 2개 + 미션 정보 토글 |
| 겹침 | 내비 배지(끝 93) < HUD(97~133) < 미션 카드(139~220) < 도크(673~794) — **겹침 0px** |
| 카운트다운 | 미션 카드 **오른쪽** (60×63px · y 139) — HUD·카드 겹침 0 |
| 미션 정보 패널 | 기본 접힘 (탭하면 시트 열림) |
| 도크 | 듣기/마이크 버튼 높이 ≥ 44px · 화면 안 |
| 그림 명령 칩 탭 | ‘직진’ → 실행 → 다음 단계 |
| 구제 칩 | 3개 **111×79px** (≥70) · 화면 안 · 가로 넘침 0 |
| 완료 카드 | 366px 폭 (390 화면 안) · 주 버튼 화면 안 |
| 2D 미니맵 | 지도 390×390 · 목적지 5곳 · 차 마커 · 가로 넘침 0 |
| 가로 넘침 | 홈 · 플레이 · 자유 · 2D 모두 **0px** |

## 8) 7개국어 (ko · en · ja · zh · vi · id · es)

- 사전 **281키 × 7언어** 빈칸 0 · 6개 외국어에 **한글 0건** (P0에서 `play.heard`·`play.micNotAllowed`·`play.micNoSpeech`·`play.micBlocked` 4키 추가)
- 실제 화면 감사: 학습 언어 English로 두고 UI 6개 외국어 × (`#/` 홈 · `#/book` 도감 · `#/admin` 관리자 · `#/play?mode=2d` 2D 플레이) → **잔존 한글 0건**
- 日本語 전환 즉시 번역 확인 (`ナビが話したら声で運転！3Dの街の道で8つのミッションをクリアしよう！`)
- 한국어 UI 정상 · `localStorage` 에 언어 저장

## 9) PWA · 인프라

- `manifest.webmanifest` 연결 · `sw.js` 등록됨(active) · `theme-color #16a566` · `sw.js` **network-first**
- 로컬 번들: `three.module.min.js` (r160, 670,681 B) · `xlsx.full.min.js` (881,727 B) — **외부 CDN 0**
- 외부 요청은 무료 성우 음성 서버 1곳뿐 · 로그인 없음 · 서버 0 · **추가 비용 0원**
- `error-reporter.js` `data-bmn-site="aidrive3d"` 로드 확인

## 10) P0 실전 검증 — 마이크·카운트다운·STT (2026-12-20 ad2, 로컬·라이브 26/26 PASS)

가짜 `SpeechRecognition` 을 페이지 로드 전 주입해 **실제 이벤트 흐름(interim/final/error/start)** 을 그대로 재현하고, 성우 음성은 실제 `younggo-voice-api` 로 재생해 검증했습니다.

| # | 검증 | 실측 결과 |
|---|---|---|
| ① | 진입 직후 내비 안내(`announce`) 재생 중 | `paused=true`, `reasons=['speech']`, 남은 시간 8.00초 유지 |
| ① | 내비 음성 재생 중 카운트다운 미감소 | 1.1초 경과 후에도 `remain 8.00 → 8.00` (감소 0.00초) · 음성 `source=voice-api`, HTTP 200 |
| ① | 음성 종료 후 재개 | `paused=false` · 남은 시간 7.96초(보존) → 0.65초 뒤 7.30초(감소 시작) |
| ① | **5초 안전 타임아웃** | 4.6초까지 `speech` 정지 유지 → 5.0초에 자동 재개(`remain` 감소) |
| ② | **마이크 듣는 중 3초 대기** | `listening=true` · `reasons=['listen']` · `remain 7.99` 정지 · **`빵빵! 쿵!` 0회 · 하트 3 · failsStep 0** |
| ② | 마이크 끄고 0.3초 유예 | 120ms 시점 정지 유지 → 0.42초 뒤 재개 → 남은 시간 감소 |
| ③ | `recog.interimResults` | `true` · `start()` 호출 확인 |
| ③ | 잘못된 중간 인식(정답 직진, 인식 ‘우회전’) | 말풍선 **`🎤 듣는 중: "우회전"`** 표시만 · 실행 0 · 감점 0 · 하트 3 |
| ③ | 정답 중간 인식 ‘직진’ | **즉시 `phase=moving` · `recog.stop()`** · 최종 결과 없이 직진 완료 → 다음 단계 ‘우회전’ |
| ③ | 우회전 단계 중간 인식 ‘우회전’ | 즉시 차 회전 시작 · 뒤늦게 온 `isFinal` 결과 **무시** · 차 위치 `[1,0]`, 방향 `E` → 주차 단계 (하트 3) |
| ③ | 최종(`isFinal`) 결과 ‘주차해’ | 주차 실행 → 미션 완료 카드 (`doneCount=1`) |
| ④ | `not-allowed` | *“마이크 권한이 꺼져 있어요 — 주소창 🔒에서 허용하거나, 아래 버튼/자판으로 운전해 주세요!”* + 빠른 버튼 줄·자판 줄 `pulse-hint` 강조 |
| ④ | `no-speech` | *“소리가 안 들렸어요! 한 번 더 누르거나 아래 버튼을 눌러 주세요!”* · 하트 3 |
| ④ | `network` | *“지금 브라우저에서 음성 인식이 막혀 있어요. 아래 버튼/자판으로 똑같이 운전할 수 있어요!”* + 버튼 줄 강조(1.0초까지 유지 → 1.5초에 해제) |
| ④ | 오류 뒤 상태 | 하트 그대로 · 마이크 꺼짐 · 0.3초 유예 뒤 카운트다운 재개 |
| ④ | `recog.start()` 예외 | 기존 인식기 `abort()` 후 새 인식기로 재시도 → 듣기 성공 · 한 번 더 누르면 중지 |
| ⑤ | 파서 확장 전수 | 기존 125 + STT 오인식 42 = **167문장 `ok=167/167`, `bad=[]`** |
| ⑥ | 7개국어 | **281키 × 7언어** 빈칸 0 · 외국어 6개에 한글 0 |
| ⑥ | 가로 넘침 · 콘솔 | 플레이 1280 화면 넘침 **0px** · 콘솔 오류 **0** · 404 **0** · pageerror **0** |

- 라이브 스크린샷: `/workspace/downloads/qa-ai-drive-3d/live-p0_01_interim_bubble.png` (듣는 중 말풍선·카운트다운 8 정지), `live-p0_02_error_not_allowed.png`, `live-p0_03_error_network.png` (안내 말풍선·버튼 줄 강조) · 로컬 `p0_04_final_complete.png`
- 구현 요약: `js/screens/play.js` — 카운트다운 **이유별 일시정지**(`speech`·`listen`, 재개 시 `deadline += 멈춘 시간`, `speech`는 5초 상한) · `setListening()` 0.3초 유예 재개 · `onVoiceInterim()` 실시간 말풍선+정답 즉시 실행(1글자 exact `가`·`서`·`고`는 최종 결과에서) · `handleVoiceError()` 원인별 안내 · `flashQuickButtons()` 1.5초 강조 / `js/core/voice.js` — `interimResults=true`, `onInterim` 분리 / `js/data/commands.js` — STT 오인식 키워드 보강 / `css/style.css` — `.pulse-hint` 애니메이션

## 11) 참고 (헤드리스 환경 한계)

- 헤드리스 Chromium에서 오디오 장치가 없을 때 `AudioContext encountered an error…` / `Error creating WebGL context` 같은 **브라우저 내부 메시지**가 드물게/필연적으로 콘솔에 찍힙니다. 전자는 QA 실행 인자(`--disable-features=AudioServiceOutOfProcess`)로 제거되어 **실측 0건**, 후자는 WebGL 차단 시나리오에서만 예상대로 나타나 해당 검증에서만 분리 집계했습니다.
- 헤드리스에는 TTS 음성 엔진이 없어 `speechSynthesis` 폴백은 “호출 시도(`fallbackTried`)까지”만 확인됩니다. 실제 폰·PC 브라우저에서는 내장 음성으로 읽어 줍니다.
- 마이크 음성 인식(Web Speech API)은 헤드리스에서 실제 마이크를 쓸 수 없어, **파서 167문장 감사 + 가짜 `SpeechRecognition` 주입으로 interim/final/error/start 이벤트를 그대로 재현해 검증**했습니다(위 10번). 실기기에서도 🎤 버튼으로 한 번 확인해 주세요.
- SwiftShader 소프트웨어 렌더링은 첫 프레임 셰이더 준비에 몇 초 걸리며, 3D FPS가 낮으면 자동으로 가벼운 품질(그림자 끄기·해상도 낮춤)로 전환합니다.

---

## 다시 돌려보기

```bash
cd /workspace/ai-drive-3d
python3 tests/qa_ai_drive_3d.py local          # 로컬 126/126
python3 tests/qa_ai_drive_3d.py live           # 라이브 126/126
python3 tests/qa_ai_drive_3d.py local desktop  # 특정 묶음만 (desktop|mobile|fallback|i18n|p0)
```
