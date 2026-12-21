#!/usr/bin/env python3
# 🚗 AI 드라이브 · 내비게이션 3D — 자동 QA (데스크톱 1280 · 모바일 390 · 2D 우회 · WebGL 차단 우회 · 7개국어 · 음성 서버 · 라이브)
# 사용: python3 tests/qa_ai_drive_3d.py [local|live] [only]
import os, sys, json, time, threading, functools, re, zipfile, io
os.environ["LD_LIBRARY_PATH"] = "/workspace/.cache/chromelibs/root/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/usr/lib/x86_64-linux-gnu"
from http.server import HTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

CHROME = "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
DIR = "/workspace/ai-drive-3d"
OUT = "/workspace/downloads/qa-ai-drive-3d"
os.makedirs(OUT, exist_ok=True)
MODE = sys.argv[1] if len(sys.argv) > 1 else "local"
ONLY = sys.argv[2] if len(sys.argv) > 2 else ""
LIVE = "https://henry88587113-tech.github.io/ai-drive-3d/"

if MODE == "live":
    BASE = LIVE
else:
    class Quiet(SimpleHTTPRequestHandler):
        protocol_version = "HTTP/1.0"
        def log_message(self, *a): pass
    class Srv(HTTPServer):
        allow_reuse_address = True
    srv = Srv(("127.0.0.1", 0), functools.partial(Quiet, directory=DIR))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{srv.server_address[1]}/"

RESULTS = []
def chk(tag, name, cond, detail=""):
    RESULTS.append({"tag": tag, "name": name, "ok": bool(cond), "detail": str(detail)[:700]})
    print(("PASS " if cond else "FAIL ") + f"[{tag}] {name}" + ((" | " + str(detail)[:280]) if detail != "" else ""), flush=True)

AUDIO_NOISE = re.compile(r"AudioContext encountered an error|WebAudio renderer", re.I)
def real_errors(logs):
    return {
        "console": [c for c in logs["console"] if not AUDIO_NOISE.search(c)],
        "pageerror": logs["pageerror"],
        "http": logs["http"],
    }

def launch(pw):
    last = None
    for k in range(6):
        try:
            return pw.chromium.launch(executable_path=CHROME, headless=True, args=[
                "--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
                "--disable-features=AudioServiceOutOfProcess"])
        except Exception as e:
            last = e; time.sleep(3)
    raise last

def newpage(b, **kw):
    ctx = b.new_context(**kw)
    pg = ctx.new_page()
    logs = {"console": [], "pageerror": [], "http": [], "tts": []}
    def on_console(m):
        if m.type == "error":
            logs["console"].append(m.text[:300])
    pg.on("console", on_console)
    pg.on("pageerror", lambda e: logs["pageerror"].append(str(e)[:300]))
    def on_resp(r):
        if r.status >= 400: logs["http"].append(f"{r.status} {r.url}")
        if "/api/tts" in r.url: logs["tts"].append({"status": r.status, "url": r.url[:220], "ct": (r.headers or {}).get("content-type", "")})
    pg.on("response", on_resp)
    return ctx, pg, logs

def shot(pg, name):
    try:
        pg.screenshot(path=os.path.join(OUT, name), timeout=20000)
    except Exception as e:
        print("shot fail", name, e)

def wait_for(pg, js, timeout=20000):
    t0 = time.time()
    while time.time() - t0 < timeout / 1000:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        pg.wait_for_timeout(120)
    return False

def st(pg): return pg.evaluate("window.__adPlay ? window.__adPlay.state() : null")
def finish(pg, wait=140):
    pg.evaluate("window.__adPlay && window.__adPlay.finishAnim()")
    pg.wait_for_timeout(wait)

def reset_cd(pg):
    try: pg.evaluate("window.__adPlay && window.__adPlay.resetCountdown && window.__adPlay.resetCountdown()")
    except Exception: pass

def ensure_answer(pg):
    """느린 헤드리스에서 스크린샷 중 카운트다운이 넘어간 경우, 같은 단계로 조용히 되돌립니다 (QA 준비용)."""
    for _ in range(6):
        s = pg.evaluate("window.__adPlay ? window.__adPlay.state() : null")
        if not s: return
        if s["phase"] == "answer":
            reset_cd(pg); return
        if s.get("retryOpen"): pg.evaluate("window.__adPlay.retryHere()")
        elif s.get("rescueOpen"): pg.evaluate("(c)=>window.__adPlay.pressRescue(c)", s.get("rescueExpected")); finish(pg, 200)
        pg.wait_for_timeout(350)
    reset_cd(pg)

def expire_and_wait(pg, hearts_before=None, timeout=5000):
    """카운트다운을 바로 만료시키고, 실제 tick 이 처리할 때까지(하트 감소/페이즈 변화) 기다립니다."""
    # 내비/실패 음성으로 잠시 멈춰 있으면(최대 5초) 풀린 뒤에 만료시켜요 (네트워크가 느린 환경에서도 결정적으로)
    wait_for(pg, "!window.__adPlay.countdownPause().paused", 6500)
    pg.evaluate("window.__adPlay.expireCountdown()")
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        pg.wait_for_timeout(120)
        s = pg.evaluate("window.__adPlay.state()")
        if hearts_before is not None and s["hearts"] < hearts_before: return s
        if s["phase"] in ("rescue", "retry") or s["rescueOpen"] or s["retryOpen"]: return s
    return pg.evaluate("window.__adPlay.state()")

def overflow(pg):
    return pg.evaluate("""() => {
      const de = document.documentElement;
      const bad = [];
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') return;
        if (r.right > window.innerWidth + 1.5 && el.offsetParent !== null) {
          if (cs.overflowX === 'auto' || el.closest('[style*="overflow"]') || el.closest('.vcmd-chips') || el.closest('.table-wrap') || el.closest('.topnav')) return;
          bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.right));
        }
      });
      return { docW: de.scrollWidth, innerW: window.innerWidth, bodyW: document.body.scrollWidth, bad: bad.slice(0, 8) };
    }""")

KO_CMD = {"straight": "직진", "left": "좌회전", "right": "우회전", "uturn": "유턴", "stop": "멈춰", "slow": "천천히", "go": "출발", "honk": "빵빵", "laneLeft": "왼쪽 차선", "laneRight": "오른쪽 차선", "park": "주차해"}
EN_CMD = {"straight": "go straight", "left": "turn left", "right": "turn right", "uturn": "make a u-turn", "stop": "stop", "slow": "slow down", "go": "go", "honk": "honk", "laneLeft": "change lane left", "laneRight": "change lane right", "park": "park"}

# =====================================================================
# 1) 명령 파서 전수 감사 (무공백 한·영 · 11종)
# =====================================================================
PARSER_CASES = [
  # 직진
  ("직진", "straight"), ("앞으로", "straight"), ("앞으로가", "straight"), ("앞으로가세요", "straight"), ("직진해", "straight"), ("곧장가", "straight"), ("똑바로", "straight"),
  ("go straight", "straight"), ("gostraight", "straight"), ("straight", "straight"), ("forward", "straight"), ("go forward", "straight"), ("go straight ahead", "straight"),
  # 좌회전
  ("좌회전", "left"), ("왼쪽", "left"), ("왼쪽으로", "left"), ("왼쪽으로가", "left"), ("좌회전해", "left"), ("왼편", "left"), ("좌측", "left"),
  ("turn left", "left"), ("turnleft", "left"), ("left", "left"), ("go left", "left"), ("goleft", "left"),
  # 우회전
  ("우회전", "right"), ("오른쪽", "right"), ("오른쪽으로", "right"), ("오른쪽으로가", "right"), ("우회전해", "right"), ("오른편", "right"), ("우측", "right"),
  ("turn right", "right"), ("turnright", "right"), ("right", "right"), ("go right", "right"), ("goright", "right"),
  # 유턴
  ("유턴", "uturn"), ("돌아", "uturn"), ("돌아가", "uturn"), ("유턴해", "uturn"), ("유턴해줘", "uturn"),
  ("u-turn", "uturn"), ("u turn", "uturn"), ("uturn", "uturn"), ("make a u-turn", "uturn"), ("makeauturn", "uturn"), ("turn around", "uturn"), ("turnaround", "uturn"),
  # 정지
  ("정지", "stop"), ("멈춰", "stop"), ("멈춰줘", "stop"), ("멈춰요", "stop"), ("서", "stop"), ("스톱", "stop"), ("정차", "stop"),
  ("stop", "stop"), ("halt", "stop"), ("freeze", "stop"), ("brake", "stop"),
  # 천천히
  ("천천히", "slow"), ("천천히가", "slow"), ("천천히가세요", "slow"), ("서행", "slow"), ("슬로우", "slow"),
  ("slow down", "slow"), ("slowdown", "slow"), ("slow", "slow"), ("slowly", "slow"),
  # 출발
  ("출발", "go"), ("출발해", "go"), ("가", "go"), ("가줘", "go"), ("가세요", "go"), ("가요", "go"), ("움직여", "go"),
  ("go", "go"), ("start", "go"), ("drive", "go"), ("letsgo", "go"), ("let's go", "go"),
  # 경적
  ("빵빵", "honk"), ("빵빵해", "honk"), ("경적", "honk"), ("경적울려", "honk"), ("빠앙", "honk"),
  ("honk", "honk"), ("beep", "honk"), ("horn", "honk"), ("toot", "honk"),
  # 차선 변경
  ("왼쪽 차선", "laneLeft"), ("왼쪽차선", "laneLeft"), ("왼쪽차선으로", "laneLeft"), ("왼쪽차선으로바꿔", "laneLeft"), ("왼차선", "laneLeft"), ("좌측차선", "laneLeft"), ("차선을왼쪽으로", "laneLeft"),
  ("change lane left", "laneLeft"), ("changelaneleft", "laneLeft"), ("left lane", "laneLeft"), ("move left lane", "laneLeft"),
  ("오른쪽 차선", "laneRight"), ("오른쪽차선", "laneRight"), ("오른쪽차선으로", "laneRight"), ("오른쪽차선으로바꿔", "laneRight"), ("오른차선", "laneRight"), ("우측차선", "laneRight"), ("차선을오른쪽으로", "laneRight"),
  ("change lane right", "laneRight"), ("changelaneright", "laneRight"), ("right lane", "laneRight"), ("move right lane", "laneRight"),
  # 주차
  ("주차해", "park"), ("주차", "park"), ("주차해줘", "park"), ("파킹", "park"), ("세워줘", "park"),
  ("park", "park"), ("parking", "park"), ("pull over", "park"),
  # 실패해야 하는 것들
  ("안녕하세요", None), ("편의점 가서 물 사", None), ("", None), ("12345", None), ("hello world", None),
]

# =====================================================================
# 1-b) STT 오인식 보강 문장 (한국어 발음·음성인식이 자주 틀리는 말)
# =====================================================================
STT_CASES = [
  # 좌회전
  ("자회전", "left"), ("좌해전", "left"), ("레프트", "left"), ("턴레프트", "left"),
  # 우회전
  ("우애전", "right"), ("우해전", "right"), ("오른", "right"), ("라이트", "right"), ("턴라이트", "right"),
  # 직진
  ("고스트레이트", "straight"), ("직진해", "straight"), ("직진요", "straight"), ("스트레이트", "straight"), ("쭉가", "straight"), ("쭈욱", "straight"),
  # 유턴
  ("유튼", "uturn"), ("유턴해", "uturn"), ("유턴요", "uturn"), ("돌아가", "uturn"), ("유턴하세요", "uturn"),
  # 정지
  ("멈추", "stop"), ("멈쳐", "stop"), ("스탑", "stop"), ("브레이크", "stop"), ("잠깐", "stop"), ("서", "stop"), ("서줘", "stop"),
  # 천천히
  ("느리게", "slow"), ("천천이", "slow"), ("조심", "slow"), ("조심히", "slow"),
  # 주차
  ("주차해", "park"), ("파크", "park"),
  # 출발 (단음절 '고'·'고고'는 exact 로만 매칭)
  ("출발해", "go"), ("고", "go"), ("고고", "go"),
  # 오인식 방지: exact 키워드('고'·'서'·'가')가 들어 있어도 다른 단어는 명령이 아님
  ("고속도로", None), ("그 고", None), ("가서", None), ("서울", None), ("이거", None), ("야호", None),
]

def audit_parser(pg, tag="parser"):
    cases = [{"text": t, "expect": e} for t, e in PARSER_CASES]
    res = pg.evaluate("""(cases) => cases.map(c => { const p = window.__ad.parseCommand(c.text); return { text: c.text, expect: c.expect, got: p.ok ? p.cmd : null, kw: p.keyword }; })""", cases)
    bad = [r for r in res if r["got"] != r["expect"]]
    cats = sorted(set(r["expect"] for r in res if r["expect"]))
    chk(tag, f"파서 전수 감사 {len(cases)}건 (한·영 무공백·11종) 0오류", len(bad) == 0, f"ok={len(res)-len(bad)}/{len(res)} cats={len(cats)} bad={bad[:4]}")
    # STT 오인식 보강 문장 감사
    stt = [{"text": t, "expect": e} for t, e in STT_CASES]
    sres = pg.evaluate("""(cases) => cases.map(c => { const p = window.__ad.parseCommand(c.text); return { text: c.text, expect: c.expect, got: p.ok ? p.cmd : null, kw: p.keyword }; })""", stt)
    sbad = [r for r in sres if r["got"] != r["expect"]]
    chk(tag, f"STT 오인식 보강 {len(stt)}문장 (발음 오인식·exact 방지) 0오류", len(sbad) == 0, f"ok={len(sres)-len(sbad)}/{len(sres)} bad={sbad[:4]}")
    # 11개 명령 id 모두 커버
    chk(tag, "파서가 11종 명령(차선 2키 포함 11개 id) 모두 인식", len(cats) == 11 and set(cats) == {"straight", "left", "right", "uturn", "stop", "slow", "go", "honk", "laneLeft", "laneRight", "park"}, cats)
    # 칩 보기 3개(정답 포함)
    rc = pg.evaluate("""() => { const out=[]; for (const c of window.__ad.CMD_IDS) { const ch = window.__ad.makeRescueChoices(c, ({straight:['left','right'],left:['straight','right'],right:['straight','left'],uturn:['left','right'],stop:['go','straight'],slow:['go','straight'],go:['stop','slow'],honk:['stop','go'],laneLeft:['laneRight','straight'],laneRight:['laneLeft','straight'],park:['straight','stop']})[c]); out.push({c, n: ch.length, has: ch.includes(c), uniq: new Set(ch).size}); } return out; }""")
    chk(tag, "구제 칩 보기: 명령마다 3개·정답 포함·중복 0", all(x["n"] == 3 and x["has"] and x["uniq"] == 3 for x in rc), rc[:3])

# =====================================================================
# 2) 8개 미션 경로 검증 (데이터 그대로 시뮬레이션)
# =====================================================================
def audit_routes(pg, tag="routes"):
    res = pg.evaluate("""() => {
      const g = window.__ad; const out = [];
      for (const m of g.MISSIONS) {
        let st = g.initDriveState(m.start); let ok = true; let why = '';
        for (let i = 0; i < m.steps.length; i++) {
          const cmd = m.steps[i].cmd;
          const mv = g.buildManeuver(st, cmd, { destId: m.dest });
          const ns = mv.endState;
          if (cmd === 'park') {
            const d = g.DESTS[m.dest];
            if (ns.at[0] !== d.approach.at[0] || ns.at[1] !== d.approach.at[1] || st.dir !== d.approach.dir) { ok = false; why = 'park-mismatch ' + JSON.stringify([st.at, st.dir, d.approach]); }
            if (i !== m.steps.length - 1) { ok = false; why = 'park-not-last'; }
          } else if (ns.edge) { ok = false; why = 'edge at step ' + i; }
          st = ns;
        }
        out.push({ id: m.id, dest: m.dest, steps: m.steps.map(s => s.cmd).join('>'), ok, why });
      }
      return out;
    }""")
    chk(tag, "8개 미션 경로 시뮬레이션: 모두 목적지 주차 상태로 종료 (도시 밖 0)", all(r["ok"] for r in res), res)
    cov = {}
    for r in res:
        for c in r["steps"].split(">"): cov[c] = cov.get(c, 0) + 1
    chk(tag, "8개 미션 합계 명령 11종 모두 등장", len(cov) == 11, cov)
    ids = [r["id"] for r in res]
    chk(tag, "미션 ID 중복 0 (m1~m8)", len(set(ids)) == 8 and len(ids) == 8, ids)

# =====================================================================
# 3) 데스크톱 (1280) — 홈 · 플레이 · 구제 · 스탬프 · 자유 · 도감 · 관리자 · PWA · 음성
# =====================================================================
def run_desktop(b, tag=None, live=False):
    tag = tag or ("live-desktop" if live else "desktop")
    ctx, pg, logs = newpage(b, viewport={"width": 1280, "height": 800}, locale="ko-KR", accept_downloads=True)
    pg.goto(BASE + "#/", wait_until="load"); pg.wait_for_timeout(900)
    shot(pg, f"{tag}_01_home.png")
    home = pg.evaluate("""() => ({ h1: (document.querySelector('.hero h1')||{}).textContent || '', cta: !!document.querySelector('#cta-play'), hub: (document.querySelector('#hub-home-link')||{}).href || '', langs: Array.from(document.querySelectorAll('#lang-select option')).map(o => o.value), heroImg: !!document.querySelector('.hero-img') })""")
    chk(tag, "홈: 제목/CTA 존재", len(home["h1"]) > 5 and home["cta"], home["h1"][:60])
    chk(tag, "홈: 🏠 홈 → playon-3d/#/ 링크", home["hub"] == "https://henry88587113-tech.github.io/playon-3d/#/", home["hub"])
    chk(tag, "UI 7개국어 드롭다운", home["langs"] == ["ko", "en", "ja", "zh", "vi", "id", "es"], home["langs"])
    ov = overflow(pg)
    chk(tag, "홈: 가로 넘침 0px", ov["docW"] <= ov["innerW"] + 0.5 and len(ov["bad"]) == 0, ov)

    audit_parser(pg, tag)
    audit_routes(pg, tag)

    # ---- 플레이 진입 ----
    pg.click("#cta-play")
    ok = wait_for(pg, "!!window.__adPlay && window.__adPlay.state().phase === 'answer'", 20000)
    pg.wait_for_timeout(1500)
    reset_cd(pg)
    shot(pg, f"{tag}_02_play_start.png")
    ensure_answer(pg)
    s = st(pg)
    chk(tag, "플레이: 3D 진입 & 첫 미션 배정 (m1 · 내비 따라 · 🐢 느리게 기본)", ok and s and s["missionId"] == "m1" and s["playMode"] == "listen" and s["slow"] is True and s["stepCmd"] == "straight", {k: s[k] for k in ("missionId", "playMode", "slow", "stepCmd", "countdown")} if s else None)
    chk(tag, "캔버스 렌더 크기 (3D)", pg.evaluate("(() => { const c = document.querySelector('#city-canvas'); const r = c.getBoundingClientRect(); return r.width > 600 && r.height > 400; })()"))
    nav = pg.evaluate("(() => { const e = document.querySelector('#pg-nav-text'); const r = e.getBoundingClientRect(); return { text: e.textContent, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight||'18')) }; })()")
    chk(tag, "상단 1줄 📍 내비 배지 문구 (한국어 학습)", nav["text"] == "직진하세요!", nav)
    chk(tag, "데스크톱: 왼쪽 미션 패널 표시 & 미션 카드 숨김", pg.evaluate("(() => { const p = document.querySelector('#pg-panel'); const c = document.querySelector('#pg-missioncard'); return !p.classList.contains('m-collapsed') && p.classList.contains('desktop') && c.classList.contains('desk-hidden'); })()"))
    chk(tag, "🐢 느리게 ON → 시간 제한 없음 (타이머 숨김·미감소)", s["slow"] is True and s["countdown"]["running"] is False and (not s["countdownVisible"]), s["countdown"])
    # 느리게 ON 에서는 타이머가 줄지 않고 시간 초과로 하트가 줄지 않는지 확인
    pg.wait_for_timeout(1200)
    s_later = st(pg)
    chk(tag, "느리게 ON 1.2초 대기 → 하트 3 유지 · 실수 0", s_later["hearts"] == 3 and s_later["failsStep"] == 0 and (not s_later["countdownVisible"]), {"hearts": s_later["hearts"], "fails": s_later["failsStep"]})

    # ---- 🔊 듣기: 성우 음성 서버(younggo-voice-api) 1순위 ----
    reset_cd(pg)
    pg.evaluate("window.__adTtsLog && (window.__adTtsLog.length = 0)")
    pg.click("#pg-listen"); pg.wait_for_timeout(1400)
    tt = pg.evaluate("window.__adLastTts")
    chk(tag, "🔊 AI 0.75배속 내비 듣기 → 성우 서버(ko-KR-SunHiNeural · rate=-25%) 200", tt and tt.get("apiOk") and tt.get("source") == "voice-api" and tt.get("voice") == "ko-KR-SunHiNeural" and tt.get("ratePct") == "-25%" and tt.get("status") == 200 and tt.get("bytes", 0) > 1000, {k: tt.get(k) for k in ("text", "voice", "ratePct", "status", "bytes", "source", "apiMs", "cached")} if tt else None)
    chk(tag, "성우 음성 실제 응답 200 audio/mpeg (네트워크)", any(x["status"] == 200 and "audio" in (x["ct"] or "") and "ko-KR-SunHiNeural" in x["url"] for x in logs["tts"]), logs["tts"][:2])

    # ---- 1단계: 직진 (정답) ----
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('직진')"); pg.wait_for_timeout(120); finish(pg, 220)
    s = st(pg)
    chk(tag, "정답 '직진' → 부드럽게 실행 → 다음 단계(우회전) 안내", s["stepIndex"] == 1 and s["stepCmd"] == "right" and s["navText"] == "앞에서 우회전하세요!" and s["car"]["at"] == [0, 0] and abs(s["car"]["z"] + 17.5) < 0.6, {"step": s["stepIndex"], "cmd": s["stepCmd"], "nav": s["navText"], "car": s["car"]})
    shot(pg, f"{tag}_03_step2_right.png")
    reset_cd(pg)

    # ---- 실수 1: 틀린 명령 → 빵빵! 쿵! 하트 감소 ----
    pg.evaluate("window.__adPlay.send('좌회전')"); pg.wait_for_timeout(250)
    s = st(pg)
    chk(tag, "틀린 명령('좌회전') → 빵빵! 쿵! + 하트 3→2 + 같은 단계 유지", s["hearts"] == 2 and s["failsStep"] == 1 and s["stepIndex"] == 1 and "빵빵! 쿵!" in s["bubble"] and s["rescueOpen"] is False, {"hearts": s["hearts"], "failsStep": s["failsStep"], "bubble": s["bubble"]})
    chk(tag, "하트 UI ❤️2개 표시", pg.inner_text("#pg-hearts") == "❤️❤️🤍", pg.inner_text("#pg-hearts"))
    shot(pg, f"{tag}_04_bump_fail.png")

    # ---- 실수 2(미응답): 타임아웃 → 구제 칩 3개 ----
    # 느리게 ON 은 시간 제한이 없으므로, 타임아웃 경로는 🐢를 잠시 꺼서(보통 모드 = 30초) 검증
    pg.click("#pg-slow"); pg.wait_for_timeout(250)
    s_off = st(pg)
    chk(tag, "🐢 느리게 OFF → 보통 모드 30초 카운트다운 시작", s_off["slow"] is False and s_off["countdown"]["total"] == 30 and s_off["countdown"]["running"] and s_off["countdownVisible"], s_off["countdown"])
    reset_cd(pg)
    before = st(pg)
    s = expire_and_wait(pg, hearts_before=before["hearts"])
    chk(tag, "미응답(시간 초과) → 빵빵! 쿵! + 하트 2→1 + 2번 실수 → 큰 그림 칩 3개 구제", s["hearts"] == 1 and s["failsStep"] == 2 and s["rescueOpen"] is True and len(s["rescueChoices"]) == 3 and s["rescueExpected"] == "right" and "right" in s["rescueChoices"] and s["countdown"]["running"] is False, {"hearts": s["hearts"], "rescueOpen": s["rescueOpen"], "choices": s["rescueChoices"]})
    # 구제 뒤에는 다시 🐢 느리게 ON (시간 제한 없음)으로 돌려 놓는다
    pg.click("#pg-slow"); pg.wait_for_timeout(200)
    chip = pg.evaluate("(() => { const g = document.querySelector('#pg-rescue-chips'); const r = g.getBoundingClientRect(); return { n: g.querySelectorAll('.chip').length, h: Math.round(r.height), vis: !document.querySelector('#pg-rescue').classList.contains('hidden') }; })()")
    chk(tag, "구제 칩: 큰 그림 버튼 3개 표시", chip["n"] == 3 and chip["vis"], chip)
    shot(pg, f"{tag}_05_rescue_chips.png")

    # 틀린 칩 → 혼냄 없이 다시 고르기 / 정답 칩 → 실행
    wrong = [c for c in s["rescueChoices"] if c != "right"][0]
    pg.evaluate("(c) => window.__adPlay.pressRescue(c)", wrong); pg.wait_for_timeout(200)
    s2 = st(pg)
    chk(tag, "구제 칩 오답 → 감점 없이 그대로 (rescueOpen 유지·하트 1)", s2["rescueOpen"] is True and s2["hearts"] == 1 and s2["stepIndex"] == 1, {"hearts": s2["hearts"], "open": s2["rescueOpen"]})
    pg.evaluate("window.__adPlay.pressRescue('right')"); pg.wait_for_timeout(120); finish(pg, 220)
    s = st(pg)
    chk(tag, "구제 칩 정답 → 우회전 실행 → 주차 단계 안내", s["stepIndex"] == 2 and s["stepCmd"] == "park" and s["navText"] == "목적지예요! 주차하세요!" and s["car"]["at"] == [1, 0] and s["car"]["dir"] == "E", {"step": s["stepIndex"], "cmd": s["stepCmd"], "nav": s["navText"], "car": s["car"]})
    # 목적지 앞 주차 베이 확인(경로 시뮬레이션상 마지막 상태)
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('주차해')"); pg.wait_for_timeout(120); finish(pg, 260)
    s = st(pg)
    chk(tag, "목적지 도착 '주차해' → 미션 완료 카드 + 면허증 스탬프(동네 초보)", s["completeOpen"] is True and s["doneCount"] == 1 and s["phase"] == "done", {"completeOpen": s["completeOpen"], "doneCount": s["doneCount"]})
    card = pg.evaluate("(() => ({ text: document.querySelector('#pg-completecard').innerText, stamp: !!document.querySelector('#pg-completecard .mc-stamp-badge') }))()")
    chk(tag, "완료 카드: 🪪 면허증 스탬프 '동네 초보' 표시", card["stamp"] and "동네 초보" in card["text"] and "면허증 스탬프" in card["text"], card["text"][:160])
    shot(pg, f"{tag}_06_mission_complete.png")
    stt = pg.evaluate("window.__ad.store.loadState().stamps")
    chk(tag, "스탬프 저장: rookie 획득", bool(stt.get("rookie")) and not stt.get("veteran"), stt)

    # ---- 다음 미션 → 하트 0 재도전 팝업 ----
    pg.click("#pg-next-mission"); pg.wait_for_timeout(500)
    reset_cd(pg)
    s = st(pg)
    chk(tag, "▶ 다음 미션 → m2 시작 (하트 3 회복)", s["missionId"] == "m2" and s["hearts"] == 3 and s["stepIndex"] == 0 and s["completeOpen"] is False, {"mission": s["missionId"], "hearts": s["hearts"]})
    # 느리게 끄기 → 30초 카운트다운
    pg.click("#pg-slow"); pg.wait_for_timeout(200)
    s = st(pg)
    chk(tag, "🐢 느리게 OFF → 카운트다운 30초로 변경", s["slow"] is False and s["countdown"]["total"] == 30, {"slow": s["slow"], "cd": s["countdown"]})
    # 하트 0까지 실패 (3번: 실패1 → 카운트다운 재시작, 실패2 → 구제, 실패3 → 하트0 → 재도전 팝업)
    reset_cd(pg)
    s = expire_and_wait(pg, hearts_before=3)
    chk(tag, "실제 타이머 만료 경로: 미응답 → 하트 -1", s["hearts"] == 2 and s["failsStep"] == 1, {"hearts": s["hearts"], "fails": s["failsStep"]})
    reset_cd(pg)
    s = expire_and_wait(pg, hearts_before=2)
    chk(tag, "두 번째 실수 → 구제 칩 표시", s["rescueOpen"] is True and s["hearts"] == 1, {"open": s["rescueOpen"], "hearts": s["hearts"]})
    pg.evaluate("window.__adPlay.pressRescue('straight')"); pg.wait_for_timeout(150); finish(pg, 200)
    s = st(pg)
    chk(tag, "구제로 1단계 통과 → 2단계(직진)로", s["stepIndex"] == 1 and s["stepCmd"] == "straight", {"step": s["stepIndex"], "cmd": s["stepCmd"]})
    # 이제 하트 1 → 한 번 더 실패해서 0 만들기
    reset_cd(pg)
    s = expire_and_wait(pg, hearts_before=1)   # hearts 0 → retry card
    chk(tag, "하트 0 → 재도전 팝업 (이 구간부터 다시)", s["retryOpen"] is True and s["phase"] == "retry" and s["hearts"] == 0, {"retryOpen": s["retryOpen"], "hearts": s["hearts"]})
    retry_html = pg.inner_text("#pg-retrycard")
    chk(tag, "실패 팝업 제목: '다시 도전해 봐요!' (면허증 스탬프 오재사용 제거)", ("다시 도전해 봐요" in retry_html) and ("면허증 스탬프" not in retry_html) and ("License stamp" not in retry_html), retry_html.replace("\n", " | ")[:160])
    shot(pg, f"{tag}_07_retry_popup.png")
    pg.click("#pg-retry-here"); pg.wait_for_timeout(450)
    s = st(pg)
    chk(tag, "재도전 → 하트 3 회복·같은 단계부터 다시", s["retryOpen"] is False and s["hearts"] == 3 and s["stepIndex"] == 1 and s["phase"] == "answer", {"hearts": s["hearts"], "step": s["stepIndex"], "phase": s["phase"]})
    chk(tag, "재도전 상태 정리: 실수 0 · 카운트다운 꺼짐(느리게 ON 이면 무제한) · 완료/구제 팝업 없음", s["failsStep"] == 0 and (not s["rescueOpen"]) and (not s["completeOpen"]) and (not s["animating"]) and ((s["slow"] and not s["countdown"]["running"]) or ((not s["slow"]) and s["countdown"]["running"] and s["countdown"]["total"] == 30)), {"fails": s["failsStep"], "cd": s["countdown"], "slow": s["slow"]})
    # 느리게 다시 켜기
    pg.click("#pg-slow"); pg.wait_for_timeout(150)

    # ---- 나머지 미션 완주 (m2 ~ m8) : 모든 명령 유형 실제 실행 ----
    rounds = []
    guard = 0
    reset_cd(pg)
    while guard < 160:
        guard += 1
        s = st(pg)
        if s["completeOpen"]:
            text = pg.evaluate("document.querySelector('#pg-completecard').innerText")
            if "모두 완주" in text or "All 8" in text:
                rounds.append((s["missionId"], s["doneCount"]))
                break
            # mission complete card → next
            rounds.append((s["missionId"], s["doneCount"]))
            pg.click("#pg-next-mission"); pg.wait_for_timeout(420)
            continue
        if s["phase"] == "answer":
            cmd = s["stepCmd"]
            # 주차 직전 좌표 확인
            if cmd == "park":
                chk_m = pg.evaluate("(d) => { const s = window.__adPlay.state(); const dd = window.__ad.DESTS[d]; return s.car.at[0] === dd.approach.at[0] && s.car.at[1] === dd.approach.at[1] && s.car.dir === dd.approach.dir; }", s["dest"])
                if not chk_m: chk(tag, "주차 전 목적지 접근 상태 일치", False, s)
            pg.evaluate("(t) => window.__adPlay.send(t)", KO_CMD[cmd]); pg.wait_for_timeout(100); finish(pg, 160)
        elif s["rescueOpen"]:
            pg.evaluate("(c) => window.__adPlay.pressRescue(c)", s["rescueExpected"]); pg.wait_for_timeout(100); finish(pg, 160)
        elif s["retryOpen"]:
            pg.click("#pg-retry-here"); pg.wait_for_timeout(300)
        else:
            pg.wait_for_timeout(200)
    s = st(pg)
    all_text = pg.evaluate("document.querySelector('#pg-completecard').innerText")
    seen = ["m1"] + [r[0] for r in rounds]
    chk(tag, "m1~m8 8개 미션 순환 완주 (중복 0)", len(seen) == 8 and len(set(seen)) == 8 and s["doneCount"] == 8, {"rounds": rounds, "done": s["doneCount"]})
    chk(tag, "모두 완주 카드: 글로벌 드라이버 + 3개 스탬프", "글로벌 드라이버" in all_text and "동네 초보" in all_text and "도심 베테랑" in all_text and s["completeOpen"], all_text[:160])
    stamp_names = pg.evaluate("Object.keys(window.__ad.store.loadState().stamps).filter(k => window.__ad.store.loadState().stamps[k])")
    chk(tag, "면허증 스탬프 3등급 모두 저장 (rookie·veteran·global)", set(stamp_names) == {"rookie", "veteran", "global"}, stamp_names)
    shot(pg, f"{tag}_08_all_done.png")

    # ---- 다시 도전 (도감·스탬프 보존) ----
    pg.click("#pg-replay"); pg.wait_for_timeout(500)
    s = st(pg)
    chk(tag, "🔄 다시 도전하기 → 미션 초기화 + 스탬프 보존", s["doneCount"] == 0 and s["missionId"] == "m1" and s["hearts"] == 3 and pg.evaluate("!!window.__ad.store.loadState().stamps.global"), {"done": s["doneCount"], "mission": s["missionId"]})

    # ---- English(영고) 학습 모드 ----
    reset_cd(pg)
    pg.click("#pg-learn-en"); pg.wait_for_timeout(350)
    reset_cd(pg)
    s = st(pg)
    nav_en = s["navText"]
    chips_en = pg.evaluate("Array.from(document.querySelectorAll('#pg-chips .vcmd-chip')).slice(0,3).map(b => b.textContent.trim())")
    chk(tag, "🇺🇸 English(영고) 전환 → 내비·명령 칩 영어", s["lang"] == "en" and re.match(r"^[A-Za-z0-9 ,'.!\-]+$", nav_en or "") and any("Go straight" in c for c in chips_en), {"nav": nav_en, "chips": chips_en})
    pg.evaluate("window.__adTtsLog && (window.__adTtsLog.length = 0)")
    reset_cd(pg)
    pg.click("#pg-listen"); pg.wait_for_timeout(1400)
    tt = pg.evaluate("window.__adLastTts")
    chk(tag, "English 듣기 → 성우 서버(en-US-JennyNeural · rate=-25%) 200", tt and tt.get("apiOk") and tt.get("source") == "voice-api" and tt.get("voice") == "en-US-JennyNeural" and tt.get("lang") == "en-US" and tt.get("status") == 200, {k: tt.get(k) for k in ("text", "voice", "ratePct", "status", "bytes", "source")} if tt else None)
    # 영어 명령 (무공백)
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('gostraight')"); pg.wait_for_timeout(120); finish(pg, 200)
    s = st(pg)
    chk(tag, "영어 무공백 명령 'gostraight' 실행 → 'Turn right ahead!'", s["stepIndex"] == 1 and s["navText"] == "Turn right ahead!", s["navText"])
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('turnright')"); pg.wait_for_timeout(120); finish(pg, 200)
    s = st(pg)
    chk(tag, "영어 명령 'turnright' → 주차 안내", s["stepIndex"] == 2 and s["stepCmd"] == "park" and "Park" in s["navText"], s["navText"])
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('park please')"); pg.wait_for_timeout(120); finish(pg, 220)
    s = st(pg)
    chk(tag, "영어 명령 'park please' → 완주 (English 완료 카드)", s["completeOpen"] and s["doneCount"] == 1, {"open": s["completeOpen"], "done": s["doneCount"]})
    shot(pg, f"{tag}_09_english_complete.png")
    pg.click("#pg-next-mission"); pg.wait_for_timeout(400)
    pg.click("#pg-learn-ko"); pg.wait_for_timeout(300)

    # ---- ② 자유 길찾기 ----
    pg.click("#pg-pm-free"); pg.wait_for_timeout(500)
    s = st(pg)
    chk(tag, "② 자유 길찾기 전환 → 목적지 배정·카운트다운 없음", s["playMode"] == "free" and s["freeDest"] in ("hospital", "cafe", "store", "airport") and s["countdownVisible"] is False and s["phase"] == "free", {"dest": s["freeDest"], "nav": s["navText"]})
    shot(pg, f"{tag}_10_free_mode.png")
    # 목적지 아닌 곳에서 주차 → 부드러운 안내 (완료 아님)
    pg.evaluate("window.__adPlay.send('주차해')"); pg.wait_for_timeout(250)
    s = st(pg)
    chk(tag, "자유 길찾기: 목적지 아닌 곳 '주차해' → 부드러운 안내 (완료 0)", s["completeOpen"] is False and "주차할 곳이 없어요" in s["bubble"], s["bubble"][:60])
    # 힌트 경로를 따라 운전
    dest = st(pg)["freeDest"]
    hints = pg.evaluate("(d) => window.__ad.FREE_HINTS[d]", dest)
    arrived = False
    for i, c in enumerate(hints):
        if c == "park":
            pg.evaluate("window.__adPlay.send('주차해')"); pg.wait_for_timeout(120); finish(pg, 220)
        else:
            pg.evaluate("(t) => window.__adPlay.send(t)", KO_CMD[c]); pg.wait_for_timeout(110); finish(pg, 160)
        s = st(pg)
        if c != "park" and s["freeAtDest"]: arrived = True
    s = st(pg)
    chk(tag, "자유 길찾기: 스스로 말로 운전해 도착 → '거의 다 왔어요! 주차하세요!' 안내", arrived or s["completeOpen"], {"dest": dest, "hints": hints, "nav": s["navText"]})
    chk(tag, "자유 길찾기: '주차해' → 성공 카드 + 자유 길찾기 성공 1회", s["completeOpen"] is True and s["freeCount"] == 1, {"open": s["completeOpen"], "freeCount": s["freeCount"]})
    ftxt = pg.evaluate("document.querySelector('#pg-completecard').innerText")
    chk(tag, "자유 길찾기 성공 카드 문구", "자유 길찾기 성공" in ftxt, ftxt[:120])
    shot(pg, f"{tag}_11_free_success.png")
    pg.evaluate("document.querySelector('#pg-fc-x') && document.querySelector('#pg-fc-x').click()"); pg.wait_for_timeout(200)

    # ---- 2D 미니맵 운전 (#/play?mode=2d) ----
    pg.goto(BASE + "#/play?mode=2d", wait_until="load"); pg.wait_for_timeout(1300)
    shot(pg, f"{tag}_12_2d_desktop.png")
    s = st(pg)
    b2 = pg.evaluate("""() => ({ board: !document.querySelector('#board2d').classList.contains('hidden'), map: !!document.querySelector('#b2d-map'), dests: document.querySelectorAll('.b2d-dest').length, bays: document.querySelectorAll('.b2d-bay').length, car: !!document.querySelector('#b2d-car'), arrow: !document.querySelector('#b2d-arrow').classList.contains('hidden') })""")
    chk(tag, "2D 미니맵 운전 진입 (WebGL 없이 우회) · 목적지 5곳·주차 베이 5곳", s["use2d"] and b2["board"] and b2["map"] and b2["dests"] == 5 and b2["bays"] == 5 and b2["car"] and b2["arrow"], b2)
    pg.evaluate("window.__adPlay.send('직진')"); pg.wait_for_timeout(150); finish(pg, 220)
    s = st(pg)
    chk(tag, "2D: 명령 실행 → 차 위치 이동 · 다음 단계", s["stepIndex"] == 1 and s["car"]["at"] == [1, 1] and s["car"]["dir"] == "E", {"step": s["stepIndex"], "car": s["car"]})
    car2d = pg.evaluate("(() => { const c = document.querySelector('#b2d-car'); const r = c.getBoundingClientRect(); const m = document.querySelector('#b2d-map').getBoundingClientRect(); return { inside: r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom, x: Math.round(r.x), y: Math.round(r.y) }; })()")
    chk(tag, "2D: 차 마커가 지도 안에 표시", car2d["inside"], car2d)
    # 남은 단계를 2D에서도 그대로 실행해 완주
    g2 = 0
    while g2 < 12:
        g2 += 1
        s = st(pg)
        if s["completeOpen"]: break
        if s["phase"] == "answer":
            reset_cd(pg)
            pg.evaluate("(t) => window.__adPlay.send(t)", KO_CMD[s["stepCmd"]]); pg.wait_for_timeout(120); finish(pg, 200)
        else: pg.wait_for_timeout(200)
    s = st(pg)
    chk(tag, "2D: 미션 완주까지 그대로 동작", s["completeOpen"] and s["doneCount"] == 2, {"open": s["completeOpen"], "done": s["doneCount"]})

    # ---- 📖 도감 (#/book) ----
    pg.goto(BASE + "#/book", wait_until="load"); pg.wait_for_timeout(900)
    shot(pg, f"{tag}_13_book.png")
    bk = pg.evaluate("""() => ({ cards: document.querySelectorAll('.phrase-card').length, stamps: document.querySelectorAll('.stamp-card').length, got: document.querySelectorAll('.stamp-card.got').length, koBtns: document.querySelectorAll('.pc-say[data-say="ko"]').length, enBtns: document.querySelectorAll('.pc-say[data-say="en"]').length })""")
    chk(tag, "📖 운전 표현 도감: 카드 11장(한/영 🔊 버튼 각 11) · 스탬프 3칸", bk["cards"] == 11 and bk["koBtns"] == 11 and bk["enBtns"] == 11 and bk["stamps"] == 3 and bk["got"] >= 1, bk)
    pg.evaluate("window.__adTtsLog && (window.__adTtsLog.length = 0)")
    pg.click('.phrase-card[data-card="right"] .pc-say[data-say="ko"]'); pg.wait_for_timeout(1300)
    t1 = pg.evaluate("window.__adLastTts")
    chk(tag, "도감 카드 🔊 한국어 (성우 서버 · 우회전)", t1 and t1.get("apiOk") and t1.get("voice") == "ko-KR-SunHiNeural" and t1.get("source") == "voice-api" and "우회전" in t1.get("text", ""), {k: t1.get(k) for k in ("text", "voice", "ratePct", "status", "bytes", "source")} if t1 else None)
    pg.click('.phrase-card[data-card="right"] .pc-say[data-say="en"]'); pg.wait_for_timeout(1300)
    t2 = pg.evaluate("window.__adLastTts")
    chk(tag, "도감 카드 🔊 English (en-US-JennyNeural)", t2 and t2.get("apiOk") and t2.get("voice") == "en-US-JennyNeural" and t2.get("lang") == "en-US" and t2.get("source") == "voice-api" and "Turn right" in t2.get("text", ""), {k: t2.get(k) for k in ("text", "voice", "status", "bytes", "source")} if t2 else None)
    ovb = overflow(pg)
    chk(tag, "도감: 가로 넘침 0px", ovb["docW"] <= ovb["innerW"] + 0.5, ovb)

    # ---- ⚙️ 관리자 (#/admin) + 엑셀 .xlsx 6시트 ----
    pg.goto(BASE + "#/admin", wait_until="load"); pg.wait_for_timeout(900)
    shot(pg, f"{tag}_14_admin.png")
    badge = pg.inner_text("#adm-badge")
    demo_rows = pg.locator(".adm-table tr.is-demo").count()
    chk(tag, "관리자: 샘플 데이터(🧪) 기본 표시", "샘플" in badge and demo_rows > 0, f"{badge} demoRows={demo_rows}")
    pg.click("#adm-real"); pg.wait_for_timeout(350)
    badge2 = pg.inner_text("#adm-badge")
    demo2 = pg.locator(".adm-table tr.is-demo").count()
    chk(tag, "관리자: 실제 기록만 보기 전환", "샘플" not in badge2 and demo2 == 0, f"{badge2} demoRows={demo2}")
    shot(pg, f"{tag}_15_admin_real.png")
    # 실제 기록 확인 (미션 1개 완료·명령 등)
    real_txt = pg.inner_text("#admin-main")
    chk(tag, "관리자: 실제 기록에 이 기기 미션/명령/자유 길찾기 반영", "이 기기 (실제 기록)" in real_txt and "자유 길찾기" in real_txt, "")
    pg.click("#adm-sample"); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=20000) as dl:
        pg.click("#adm-export")
    d = dl.value
    xlsx_path = os.path.join(OUT, f"{tag}_" + d.suggested_filename)
    d.save_as(xlsx_path)
    exp = pg.evaluate("window.__adLastExport")
    size = os.path.getsize(xlsx_path) if os.path.exists(xlsx_path) else 0
    chk(tag, "관리자: 엑셀 .xlsx 다운로드", exp and exp.get("ok") and d.suggested_filename.endswith(".xlsx") and size > 6000, f"{d.suggested_filename} {size}B sheets={exp.get('sheets') if exp else None}")
    try:
        z = zipfile.ZipFile(xlsx_path)
        names = z.namelist()
        wbxml = z.read("xl/workbook.xml").decode("utf-8", "ignore")
        sheet_names = re.findall(r'<sheet [^>]*name="([^"]+)"', wbxml)
        sheets_ok = len(sheet_names) == 6 and all(f"xl/worksheets/sheet{i}.xml" in names for i in range(1, 7))
        want = ["요약", "학습자별", "미션별", "명령별", "운전기록", "날짜별"]
        chk(tag, "엑셀 .xlsx 무결성: 정확히 6시트 (요약·학습자별·미션별·명령별·운전기록·날짜별)", sheets_ok and sheet_names == want, {"sheets": sheet_names, "files": len(names)})
        # 내용 검증: 시트 XML(inline string)에 핵심 데이터 존재
        allxml = "".join(z.read(n).decode("utf-8", "ignore") for n in names if n.startswith("xl/worksheets/sheet"))
        content_ok = ("AI 드라이브" in allxml) and ("동네 초보" in allxml or "글로벌 드라이버" in allxml) and ("우회전" in allxml) and ("직진" in allxml) and ("자유 길찾기" in allxml)
        chk(tag, "엑셀 내용: 요약·명령별·미션·스탬프·자유길찾기 문자열 포함", content_ok, f"sheetXml={len(allxml)} chars")
    except Exception as e:
        chk(tag, "엑셀 파일 무결성", False, str(e))

    # ---- PWA · SW ----
    pwa = pg.evaluate("""async () => {
      const m = document.querySelector('link[rel=manifest]'); const sw = 'serviceWorker' in navigator;
      let reg = null; try { const r = await navigator.serviceWorker.getRegistration(); reg = !!(r && (r.active || r.installing || r.waiting)); } catch(e) {}
      return { manifest: !!m && m.href.includes('manifest.webmanifest'), sw, reg, theme: document.querySelector('meta[name=theme-color]')?.content };
    }""")
    chk(tag, "PWA manifest · 서비스 워커 등록 · 테마색", pwa["manifest"] and pwa["sw"] and pwa["reg"] and pwa["theme"] == "#16a566", pwa)
    sw_txt = pg.evaluate("fetch('./sw.js').then(r => r.text()).then(t => ({ net: t.includes('network-first'), v: t.includes('ad3d') }))")
    chk(tag, "sw.js network-first 방식", sw_txt["net"] and sw_txt["v"], sw_txt)

    # ---- 음성 서버 파라미터 직접 확인 (ko/en · +0% / -25%) ----
    direct = pg.evaluate("""async () => {
      const out = {};
      for (const [k, voice, rate] of [['ko0','ko-KR-SunHiNeural','+0%'], ['en0','en-US-JennyNeural','+0%'], ['koslow','ko-KR-SunHiNeural','-25%'], ['enslow','en-US-JennyNeural','-25%']]) {
        try {
          const txt = k.startsWith('ko') ? '앞에서 우회전하세요!' : 'Turn right ahead!';
          const u = `${window.__ad.tts.VOICE_API_BASE}?text=${encodeURIComponent(txt)}&voice=${voice}&rate=${encodeURIComponent(rate)}`;
          const r = await fetch(u); const b = await r.blob();
          out[k] = { status: r.status, ct: r.headers.get('content-type'), bytes: b.size };
        } catch (e) { out[k] = { err: String(e) }; }
      }
      return out;
    }""")
    chk(tag, "성우 음성 서버 직접 확인: ko/en × (+0%/-25%) 모두 200 audio/mpeg", all(v.get("status") == 200 and "audio" in (v.get("ct") or "") and v.get("bytes", 0) > 2000 for v in direct.values()), direct)

    reall = real_errors(logs)
    chk(tag, "콘솔 오류 0 · 404 0 · pageerror 0", len(reall["console"]) == 0 and len(reall["http"]) == 0 and len(reall["pageerror"]) == 0, {"console": reall["console"][:3], "http": reall["http"][:3], "pageerror": reall["pageerror"][:2], "audioNoiseFiltered": len([c for c in logs["console"] if AUDIO_NOISE.search(c)])})
    ctx.close()

# =====================================================================
# 4) 모바일 (390×844)
# =====================================================================
def run_mobile(b, tag=None, live=False):
    tag = tag or ("live-mobile" if live else "mobile")
    ctx, pg, logs = newpage(b, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2, locale="ko-KR")
    pg.goto(BASE + "#/", wait_until="load"); pg.wait_for_timeout(1000)
    shot(pg, f"{tag}_01_home.png")
    ov = overflow(pg)
    chk(tag, "홈(390): 가로 넘침 0px", ov["docW"] <= ov["innerW"] + 0.5 and len(ov["bad"]) == 0, ov)
    pg.click("#cta-play")
    ok = wait_for(pg, "!!window.__adPlay && window.__adPlay.state().phase === 'answer'", 20000)
    pg.wait_for_timeout(2600)
    reset_cd(pg)
    shot(pg, f"{tag}_02_play.png")
    ensure_answer(pg)
    # 🐢 느리게 ON 은 시간 제한 없음 → 카운트다운 배치·타임아웃 경로는 보통 모드(30초)로 전환해 검증
    pg.evaluate("document.querySelector('#pg-slow').click()"); pg.wait_for_timeout(300)
    m = pg.evaluate("""() => {
      const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right), disp: cs.display, vis: cs.visibility }; };
      const vh = window.innerHeight, vw = window.innerWidth;
      return { vw, vh, top: q('.play-top'), stage: q('#pg-stage'), slim: q('#pg-panelslim'), nav: q('#pg-nav'), hud: q('#pg-hudrow'), card: q('#pg-missioncard'), cd: q('#pg-countdown'), dock: q('#pg-dockarea'), dockInner: q('#pg-dock'), panel: q('#pg-panel'), skinstall: q('#pg-install'), langsel: q('#lang-select'),
        docW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth,
        panelCollapsed: document.querySelector('#pg-panel').classList.contains('m-collapsed'), panelOpen: document.querySelector('#pg-panel').classList.contains('open'),
        cardText: document.querySelector('#pg-mc-phrase')?.textContent || '', navText: document.querySelector('#pg-nav-text')?.textContent || '' };
    }""")
    ratio = m["stage"]["h"] / m["vh"]
    chk(tag, "모바일 3D 오픈 비율 80%+", ratio >= 0.80, f"stage={m['stage']['h']}px / vh={m['vh']}px = {ratio*100:.1f}%")
    chk(tag, "모바일 상단바 슬림(≤52px)", m["top"]["h"] <= 52, m["top"])
    chk(tag, "모바일 하단 슬림바 1줄(≤48px)", m["slim"]["h"] <= 48 and m["slim"]["b"] <= m["vh"] + 0.5, m["slim"])
    chk(tag, "모바일 7개국어 드롭다운 접근", m["langsel"] and m["langsel"]["w"] >= 60 and m["langsel"]["r"] <= m["vw"], m["langsel"])
    chk(tag, "모바일 미션 정보 패널 기본 접힘", m["panelCollapsed"] and not m["panelOpen"], {"collapsed": m["panelCollapsed"], "open": m["panelOpen"]})
    chk(tag, "모바일 상단 1줄 내비 배지 (겹침 없음)", m["nav"]["b"] <= m["hud"]["y"] + 1 and m["hud"]["b"] <= m["card"]["y"] + 1 and m["card"]["b"] < m["dock"]["y"], f"nav.b={m['nav']['b']} hud.y={m['hud']['y']} hud.b={m['hud']['b']} card.y={m['card']['y']} card.b={m['card']['b']} dock.y={m['dock']['y']}")
    chk(tag, "모바일 카운트다운: 미션 카드 오른쪽 (HUD·카드와 겹침 0)", m["cd"]["x"] >= m["card"]["r"] - 1 and m["cd"]["r"] <= m["vw"] + 0.5 and m["cd"]["y"] >= m["hud"]["b"] - 2 and m["cd"]["w"] <= 90, m["cd"])
    chk(tag, "모바일 가로 넘침 0px", m["docW"] <= m["vw"] + 0.5 and m["bodyW"] <= m["vw"] + 0.5, f"docW={m['docW']} bodyW={m['bodyW']} vw={m['vw']}")
    chk(tag, "모바일 미션 카드 문구 표시", len(m["cardText"]) > 3 and len(m["navText"]) > 3, m["cardText"])
    dock = m["dockInner"]
    chk(tag, "모바일 도크: 화면 안 · 누르기 좋은 크기 (듣기/마이크 ≥ 44px)", dock["b"] <= m["vh"] + 0.5 and dock["x"] >= 0 and dock["r"] <= m["vw"] + 0.5 and pg.evaluate("document.querySelector('#pg-mic').getBoundingClientRect().height >= 44 && document.querySelector('#pg-listen').getBoundingClientRect().height >= 44"), dock)
    chips_ok = pg.evaluate("""() => { const c = document.querySelector('#pg-chips'); const r = c.getBoundingClientRect(); const ch = [...c.querySelectorAll('.vcmd-chip')].map(x => x.getBoundingClientRect()); return { n: ch.length, allIn: ch.every(b => b.left >= r.left - 1 && b.right <= r.right + 1 && b.bottom <= r.bottom + 1 && b.top >= r.top - 1), sh: c.scrollHeight, ch: c.clientHeight, sw: c.scrollWidth, cw: c.clientWidth }; }""")
    chk(tag, "모바일 명령 칩 11개: 줄바꿈으로 전부 보임(가로·세로 잘림 0)", chips_ok["n"] == 11 and chips_ok["allIn"] and chips_ok["sw"] <= chips_ok["cw"] + 1 and chips_ok["sh"] <= chips_ok["ch"] + 1, chips_ok)

    # 모바일 칩 탭 → 실행
    reset_cd(pg)
    pg.tap('#pg-chips .vcmd-chip[data-cmd="straight"]'); pg.wait_for_timeout(200); finish(pg, 240)
    s = st(pg)
    chk(tag, "모바일: 그림 명령 칩 탭 → 실행 → 다음 단계", s["stepIndex"] == 1 and s["stepCmd"] == "right", {"step": s["stepIndex"], "cmd": s["stepCmd"]})
    # 모바일 구제 칩까지: 틀린 명령 → 타임아웃 → 구제
    reset_cd(pg)
    pg.evaluate("window.__adPlay.send('유턴')"); pg.wait_for_timeout(200)
    s = st(pg)
    chk(tag, "모바일: 틀린 명령 → 빵빵! 쿵! 하트 2", s["hearts"] == 2 and s["failsStep"] == 1 and "빵빵! 쿵!" in s["bubble"], {"hearts": s["hearts"], "bubble": s["bubble"]})
    reset_cd(pg)
    s = expire_and_wait(pg, hearts_before=2)
    s = st(pg)
    chk(tag, "모바일: 미응답 → 구제 칩 3개 표시", s["rescueOpen"] is True and len(s["rescueChoices"]) == 3 and s["hearts"] == 1, s["rescueChoices"])
    shot(pg, f"{tag}_03_rescue.png")
    rc = pg.evaluate("""() => { const box = document.querySelector('#pg-rescue').getBoundingClientRect(); const chips = Array.from(document.querySelectorAll('#pg-rescue-chips .chip')).map(c => { const r = c.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; }); return { box: { x: Math.round(box.x), r: Math.round(box.right), b: Math.round(box.bottom), y: Math.round(box.y) }, chips, vw: innerWidth, vh: innerHeight }; }""")
    chk(tag, "모바일 구제 칩: 크게(≥70px)·화면 안·가로 넘침 0", all(c["w"] >= 70 and c["h"] >= 70 and c["r"] <= rc["vw"] and c["b"] <= rc["vh"] for c in rc["chips"]) and rc["box"]["r"] <= rc["vw"], rc)
    pg.tap('#pg-rescue-chips .chip[data-chip-cmd="right"]'); pg.wait_for_timeout(200); finish(pg, 240)
    s = st(pg)
    chk(tag, "모바일: 구제 칩 탭 → 우회전 실행 → 주차 단계", s["stepIndex"] == 2 and s["stepCmd"] == "park", {"step": s["stepIndex"], "cmd": s["stepCmd"]})
    reset_cd(pg)
    pg.tap('#pg-chips .vcmd-chip[data-cmd="park"]'); pg.wait_for_timeout(200); finish(pg, 260)
    s = st(pg)
    chk(tag, "모바일: '주차' 칩 → 미션 완료 카드", s["completeOpen"] and s["doneCount"] == 1, {"open": s["completeOpen"], "done": s["doneCount"]})
    shot(pg, f"{tag}_04_complete.png")
    cc = pg.evaluate("""() => { const c = document.querySelector('#pg-completecard .fc-inner'); if (!c) return null; const r = c.getBoundingClientRect(); const b = document.querySelector('#pg-next-mission').getBoundingClientRect(); return { w: Math.round(r.width), x: Math.round(r.x), b: Math.round(r.bottom), btnB: Math.round(b.bottom), vw: innerWidth, vh: innerHeight }; }""")
    chk(tag, "모바일 완료 카드: 화면 안에 쏙 (가로 넘침 0·주 버튼 접근)", cc and cc["x"] >= 0 and cc["w"] <= cc["vw"] and cc["btnB"] <= cc["vh"], cc)
    pg.tap("#pg-next-mission"); pg.wait_for_timeout(500)
    # 3D 비율 (다음 미션·자유 모드)
    pg.tap("#pg-pm-free"); pg.wait_for_timeout(500)
    s = st(pg)
    m3 = pg.evaluate("(() => { const s = document.querySelector('#pg-stage').getBoundingClientRect(); return { ratio: s.height / window.innerHeight, docW: document.documentElement.scrollWidth, vw: window.innerWidth }; })()")
    chk(tag, "모바일(자유 길찾기) 3D 비율 80%+ · 가로 넘침 0", s["playMode"] == "free" and m3["ratio"] >= 0.80 and m3["docW"] <= m3["vw"] + 0.5, {"ratio": round(m3["ratio"] * 100, 1), "docW": m3["docW"]})
    shot(pg, f"{tag}_05_free_mobile.png")
    # 모바일 2D
    pg.goto(BASE + "#/play?mode=2d", wait_until="load"); pg.wait_for_timeout(1300)
    shot(pg, f"{tag}_06_2d_mobile.png")
    m2 = pg.evaluate("""() => ({ docW: document.documentElement.scrollWidth, vw: window.innerWidth, map: (()=>{ const r = document.querySelector('#b2d-map').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })(), dests: document.querySelectorAll('.b2d-dest').length, car: !!document.querySelector('#b2d-car'), use2d: window.__adPlay.state().use2d })""")
    chk(tag, "모바일 2D 미니맵: 가로 넘침 0 · 목적지 5곳 · 차 표시", m2["use2d"] and m2["docW"] <= m2["vw"] + 0.5 and m2["dests"] == 5 and m2["car"] and m2["map"]["w"] >= 300, m2)
    pg.evaluate("window.__adPlay.send('직진')"); pg.wait_for_timeout(150); finish(pg, 220)
    chk(tag, "모바일 2D: 명령 실행 → 다음 단계", st(pg)["stepIndex"] == 1, st(pg)["stepCmd"])
    reall = real_errors(logs)
    chk(tag, "모바일 콘솔 오류 0 · 404 0 · pageerror 0", len(reall["console"]) == 0 and len(reall["http"]) == 0 and len(reall["pageerror"]) == 0, {"console": reall["console"][:3], "http": reall["http"][:3], "pageerror": reall["pageerror"][:2]})
    ctx.close()

# =====================================================================
# 5) WebGL 차단 우회 + 오프라인 TTS 폴백
# =====================================================================
def run_fallback(b, tag=None, live=False):
    tag = tag or ("live-fallback" if live else "fallback")
    ctx, pg, logs = newpage(b, viewport={"width": 1280, "height": 800}, locale="ko-KR")
    pg.add_init_script("""
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...a) {
        if (String(type).includes('webgl')) return null;
        return orig.call(this, type, ...a);
      };
    """)
    pg.goto(BASE + "#/play", wait_until="load"); pg.wait_for_timeout(1600)
    shot(pg, f"{tag}_01_webgl_blocked.png")
    fb = pg.evaluate("""() => ({ shown: !!document.querySelector('[data-webgl-fallback]'), title: (document.querySelector('.webgl-fallback-card h2')||{}).textContent || '', btn2d: !!document.querySelector('#webgl-2d-btn'), btnRetry: !!document.querySelector('#webgl-retry-btn'), errReported: Array.isArray(window.__bmn3dErrLog) ? window.__bmn3dErrLog.length : null })""")
    chk(tag, "WebGL 차단 시: 친절한 안내 화면 + [2D 미니맵으로 바로 운전] 버튼", fb["shown"] and fb["btn2d"] and fb["btnRetry"] and len(fb["title"]) > 3, fb)
    pg.click("#webgl-2d-btn"); pg.wait_for_timeout(1200)
    s = st(pg)
    chk(tag, "WebGL 차단 → [2D 미니맵으로 바로 운전] 클릭 → #/play?mode=2d 동작", ("mode=2d" in pg.url) and s and s["use2d"] and pg.evaluate("!!document.querySelector('#b2d-car')"), {"url": pg.url[-30:], "use2d": s["use2d"] if s else None})
    shot(pg, f"{tag}_02_2d_after_block.png")
    pg.evaluate("window.__adPlay.send('직진')"); pg.wait_for_timeout(150); finish(pg, 220)
    chk(tag, "WebGL 없이 2D에서 첫 명령 실행", st(pg)["stepIndex"] == 1, st(pg)["stepCmd"])
    # 오프라인/실패 시 speechSynthesis 자동 폴백 (아직 캐시에 없는 새 문장으로)
    pg.evaluate("""() => { const of = window.fetch; window.fetch = (u, o) => String(u).includes('/api/tts') ? Promise.reject(new Error('offline_test')) : of(u, o); }""")
    pg.evaluate("window.__adTtsLog && (window.__adTtsLog.length = 0)")
    pg.evaluate("window.__ad.tts.speak('오프라인 자동 폴백 확인 문장입니다', 'ko', { rate: 0.75, tag: 'fallback-test' })")
    pg.wait_for_timeout(900)
    lt = pg.evaluate("window.__adLastTts")
    chk(tag, "성우 서버 실패/오프라인 → speechSynthesis 자동 폴백", lt and lt.get("apiOk") is False and lt.get("source") in ("speechSynthesis", "none") and lt.get("fallbackFrom") == "voice-api" and lt.get("fallbackTried") is True, {k: lt.get(k) for k in ("text", "apiOk", "apiError", "source", "fallbackFrom", "fallbackTried", "fallbackError")} if lt else None)
    reall = real_errors(logs)
    webgl_noise = re.compile(r"Error creating WebGL context|WebGLRenderer", re.I)
    cons = [c for c in reall["console"] if not webgl_noise.search(c)]
    chk(tag, "우회 콘솔 오류 0(WebGL 차단 메시지 제외) · 404 0 · pageerror 0", len(cons) == 0 and len(reall["http"]) == 0 and len(reall["pageerror"]) == 0, {"console": cons[:3], "http": reall["http"][:3], "pageerror": reall["pageerror"][:2]})
    ctx.close()

# =====================================================================
# 6) 7개국어 사전 · 잔존 한글 0건 감사
# =====================================================================
def run_lang(b, tag=None, live=False):
    tag = tag or ("live-i18n" if live else "i18n")
    ctx, pg, logs = newpage(b, viewport={"width": 1280, "height": 800}, locale="ko-KR")
    pg.goto(BASE + "#/", wait_until="load"); pg.wait_for_timeout(700)
    audit = pg.evaluate("""async () => {
      const mod = await import('./js/data/i18n-dict.js?v=20261221-muse1');
      const D = mod.DICT; const langs = mod.LANGS.map(l => l.code);
      const hangul = /[\\uAC00-\\uD7A3\\u3130-\\u318F]/;
      const missing = []; const hangulLeak = []; const empty = [];
      for (const k of Object.keys(D)) {
        const row = D[k];
        if (!Array.isArray(row) || row.length !== 7) { missing.push(k + ' len=' + (row && row.length)); continue; }
        row.forEach((s, i) => { if (!s || !String(s).trim()) empty.push(k + '[' + i + ']'); });
        for (let i = 1; i < 7; i++) if (hangul.test(row[i])) hangulLeak.push(k + '[' + langs[i] + ']=' + row[i].slice(0, 30));
      }
      return { keys: Object.keys(D).length, langs, missing, hangulLeak, empty };
    }""")
    chk(tag, f"7개국어 사전 {audit['keys']}키 × 7언어 모두 채워짐 (빈칸 0)", len(audit["missing"]) == 0 and len(audit["empty"]) == 0, {"missing": audit["missing"][:5], "empty": audit["empty"][:5]})
    chk(tag, "사전 6개 외국어(EN·JA·ZH·VI·ID·ES)에 한글 잔존 0건", len(audit["hangulLeak"]) == 0, audit["hangulLeak"][:6])

    # 실제 화면: 학습 언어 English 로 두고 UI 언어 6개 외국어에서 한글 0건 확인 (홈·도감·관리자·2D 플레이)
    pg.evaluate("localStorage.setItem('ad3d_learning_lang_v1', 'en')")
    leaks = []
    for code in ["en", "ja", "zh", "vi", "id", "es"]:
        for route in ["#/", "#/book", "#/admin", "#/play?mode=2d"]:
            pg.goto(BASE + route, wait_until="load"); pg.wait_for_timeout(550)
            pg.evaluate("(c) => { const s = document.querySelector('#lang-select'); if (s) { s.value = c; s.dispatchEvent(new Event('change', { bubbles: true })); } }", code)
            pg.wait_for_timeout(450)
            txt = pg.evaluate("""() => { const clone = document.body.cloneNode(true); clone.querySelectorAll('.learn-ko, script, style, option').forEach(e => e.remove()); return clone.innerText || clone.textContent || ''; }""")
            found = re.findall(r"[\uAC00-\uD7A3]{1,}", txt or "")
            if found: leaks.append((code, route, list(dict.fromkeys(found))[:6]))
    chk(tag, "실제 화면 7개국어(EN·JA·ZH·VI·ID·ES × 홈·도감·관리자·2D플레이): 잔존 한글 0건", len(leaks) == 0, leaks[:5])
    # 한국어 UI 에서는 한국어 표시 확인
    pg.goto(BASE + "#/", wait_until="load"); pg.wait_for_timeout(500)
    pg.evaluate("() => { const s = document.querySelector('#lang-select'); s.value = 'ko'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(400)
    kotext = pg.evaluate("document.body.innerText.slice(0, 400)")
    chk(tag, "한국어 UI 정상 표시", "AI 드라이브" in kotext and "운전 시작" in kotext, kotext[:80])
    # 7개국어 드롭다운으로 일본어 전환 동작
    pg.evaluate("() => { const s = document.querySelector('#lang-select'); s.value = 'ja'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(450)
    ja = pg.evaluate("({ h1: document.querySelector('.hero h1')?.textContent || '', stored: localStorage.getItem('ad3d_ui_lang_v1') })")
    chk(tag, "드롭다운으로 日本語 전환 → 화면 즉시 번역", "3D" in ja["h1"] and re.search(r"[\u3040-\u30ff]", ja["h1"]) is not None and ja["stored"] == "ja", ja["h1"][:50])
    reall = real_errors(logs)
    chk(tag, "다국어 감사 콘솔 오류 0 · 404 0", len(reall["console"]) == 0 and len(reall["http"]) == 0 and len(reall["pageerror"]) == 0, {"console": reall["console"][:3], "http": reall["http"][:3]})
    ctx.close()

# =====================================================================
# 7) P0 실전 검증 — 내비 음성·마이크 듣기 카운트다운 정지 · STT interim 즉시 실행 · 오류 안내
#    (헤드리스에 마이크가 없으니 SpeechRecognition 을 가짜로 주입해 실제 이벤트 흐름을 그대로 재현)
# =====================================================================
FAKE_SR_JS = r"""
  window.__fakeSRList = [];
  window.__fakeSR = null;
  class FakeSR {
    constructor() {
      this.lang = ''; this.interimResults = false; this.maxAlternatives = 1; this.continuous = false;
      this.started = false; this.stopped = false; this.aborted = false;
      this.onstart = null; this.onresult = null; this.onerror = null; this.onend = null;
      window.__fakeSRList.push(this); window.__fakeSR = this;
    }
    start() {
      if (window.__fakeSRThrowNext) { window.__fakeSRThrowNext = false; const e = new Error('already started'); e.name = 'InvalidStateError'; throw e; }
      this.started = true; this.stopped = false; this.aborted = false;
      if (this.onstart) this.onstart();
    }
    stop() { this.stopped = true; }
    abort() { this.aborted = true; this.started = false; }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__fakeEmit = (transcript, isFinal) => {
    const r = [{ transcript: transcript, confidence: 0.92 }];
    r.isFinal = !!isFinal;
    window.__fakeSR.onresult({ resultIndex: 0, results: [r] });
  };
  window.__fakeError = (code) => {
    window.__fakeSR.onerror({ error: code });
    if (window.__fakeSR.onend) window.__fakeSR.onend();
  };
"""

def run_p0(b, tag=None, live=False):
    tag = tag or ("live-p0" if live else "p0")
    ctx, pg, logs = newpage(b, viewport={"width": 1280, "height": 800}, locale="ko-KR")
    pg.add_init_script(FAKE_SR_JS)
    pg.goto(BASE + "#/play", wait_until="load")
    ok = wait_for(pg, "!!window.__adPlay && window.__adPlay.state().phase === 'answer'", 20000)
    ann = pg.evaluate("window.__adPlay && window.__adPlay.countdownPause ? window.__adPlay.countdownPause() : null")
    chk(tag, "① 진입 직후: 내비 안내(announce) 재생 중 카운트다운 일시정지('speech')", ok and ann and ann["paused"] and "speech" in ann["reasons"], ann)
    wait_for(pg, "!window.__adPlay.countdownPause().paused", 9000)
    # 🐢 느리게 ON 은 시간 제한 없음(무제한)이므로, 카운트다운 일시정지 검증은 보통 모드(30초)로 전환해 확인
    pg.evaluate("window.__adPlay.setSlowMode(false)"); pg.wait_for_timeout(180)
    reset_cd(pg)
    pc = pg.evaluate("window.__adPlay.state()")
    chk(tag, "보통 모드 전환 → 30초 카운트다운 시작", pc["slow"] is False and pc["countdown"]["total"] == 30 and pc["countdown"]["running"] and pc["countdownVisible"], pc["countdown"])
    pg.evaluate("(t) => window.__adPlay.speakTest(t)", "앞으로 직진하세요! 천천히 안전하게 운전하세요!")
    pg.wait_for_timeout(160)
    c1 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(1100)
    c2 = pg.evaluate("window.__adPlay.countdownPause()")
    wait_for(pg, "!!(window.__adLastTts && window.__adLastTts.apiOk)", 2500)
    tt = pg.evaluate("window.__adLastTts")
    chk(tag, "① 내비 음성 재생 중 카운트다운 미감소 (1.1초 경과 · 남은 시간 그대로)", c1["paused"] and "speech" in c1["reasons"] and c2["paused"] and abs(c2["remain"] - c1["remain"]) <= 0.08 and c1["remain"] >= 7.5, {"c1": c1, "c2": c2})
    chk(tag, "① 재생된 음성은 성우 서버(younggo-voice-api) 실제 응답", bool(tt and tt.get("apiOk") and tt.get("source") == "voice-api" and tt.get("status") == 200), {k: tt.get(k) for k in ("text", "source", "apiOk", "status", "voice")} if tt else None)
    ended = wait_for(pg, "!window.__adPlay.countdownPause().paused", 7000)
    c3 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(650)
    c4 = pg.evaluate("window.__adPlay.countdownPause()")
    chk(tag, "① 성우 음성이 끝난 직후부터 카운트다운 재개 (남은 시간 보존 후 감소)", ended and (not c3["paused"]) and abs(c3["remain"] - c1["remain"]) <= 0.3 and (c3["remain"] - c4["remain"]) >= 0.35, {"ended": ended, "c3": c3, "c4": c4})

    # ---- ①-b 최대 5초 안전 타임아웃 (음성이 아무리 길어도 5초 뒤 자동 재개 · 결정적 검증) ----
    wait_for(pg, "!window.__adPlay.countdownPause().paused", 6000)
    reset_cd(pg)
    pg.evaluate("window.__adPlay.speechPauseTest()")
    pg.wait_for_timeout(200)
    k1 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(4400)
    k2 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(900)
    k3 = pg.evaluate("window.__adPlay.countdownPause()")
    chk(tag, "① 내비 음성 5초 안전 타임아웃: 4.6초까지 정지 유지 → 5초 뒤 자동 재개", k1["paused"] and "speech" in k1["reasons"] and k2["paused"] and "speech" in k2["reasons"] and (not k3["paused"]) and ("speech" not in k3["reasons"]) and k3["remain"] < k1["remain"] - 0.1, {"k1": k1, "k2": k2, "k3": k3})
    try: pg.evaluate("window.__ad.tts.stopSpeak()")
    except Exception: pass
    pg.wait_for_timeout(250)
    wait_for(pg, "!window.__adPlay.countdownPause().paused", 2000)
    reset_cd(pg)

    # ---- ② 마이크 듣는 중 카운트다운 완전 정지 (3초 대기해도 빵빵! 쿵! 0회) ----
    s0 = st(pg)
    pg.evaluate("window.__adPlay.simListening(true)")
    pg.wait_for_timeout(3000)
    l1 = st(pg)
    cp = pg.evaluate("window.__adPlay.countdownPause()")
    chk(tag, "② 마이크 듣는 중 3초 대기 → 빵빵! 쿵! 0회 · 하트 3 유지 · 카운트다운 완전 정지", l1["listening"] and "listen" in cp["reasons"] and l1["hearts"] == 3 and l1["failsStep"] == 0 and l1["phase"] == "answer" and "빵빵" not in (l1.get("bubble") or "") and l1["countdown"]["running"] and abs(cp["remain"] - s0["countdown"]["remain"]) <= 0.2, {"s0": s0["countdown"], "l1": {"hearts": l1["hearts"], "failsStep": l1["failsStep"], "bubble": l1["bubble"], "cd": l1["countdown"]}, "cp": cp})
    pg.evaluate("window.__adPlay.simListening(false)")
    pg.wait_for_timeout(120)
    g1 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(420)
    g2 = pg.evaluate("window.__adPlay.countdownPause()")
    pg.wait_for_timeout(700)
    g3 = pg.evaluate("window.__adPlay.countdownPause()")
    chk(tag, "② 마이크 끄고 0.3초 유예 뒤 카운트다운 재개", g1["paused"] and (not g2["paused"]) and (g2["remain"] - g3["remain"]) >= 0.3, {"g1": g1, "g2": g2, "g3": g3})

    # ---- ④ SpeechRecognition 오류별 친절 안내 + 버튼 줄 반짝 강조 ----
    reset_cd(pg)
    pg.click("#pg-mic"); pg.wait_for_timeout(150)
    s = st(pg)
    sr_info = pg.evaluate("({has: !!window.__fakeSR, interim: !!(window.__fakeSR && window.__fakeSR.interimResults), started: !!(window.__fakeSR && window.__fakeSR.started)})")
    chk(tag, "🎤 마이크 시작 → listening=true · recog.interimResults=true · start() 호출", s["listening"] and sr_info["has"] and sr_info["interim"] and sr_info["started"], {"listening": s["listening"], "sr": sr_info})
    pg.evaluate("window.__fakeError('not-allowed')")
    pg.wait_for_timeout(120)
    s = st(pg)
    cls = pg.evaluate("({chips: document.querySelector('#pg-chips').classList.contains('pulse-hint'), row: document.querySelector('#pg-dock .vcmd-row').classList.contains('pulse-hint')})")
    chk(tag, "④ not-allowed → 마이크 권한 안내(🔒·버튼/자판) + 빠른 버튼 줄 반짝 강조", ("마이크 권한이 꺼져 있어요" in s["bubble"] and "🔒" in s["bubble"] and "버튼/자판" in s["bubble"] and cls["chips"] and cls["row"] and s["listening"] is False), {"bubble": s["bubble"], "cls": cls})
    pg.wait_for_timeout(450)
    s = st(pg); cp = pg.evaluate("window.__adPlay.countdownPause()")
    chk(tag, "④ 오류 뒤에도 하트 그대로 · 마이크 꺼짐 · 카운트다운 재개", s["hearts"] == 3 and s["phase"] == "answer" and ("listen" not in cp["reasons"]) and (not s["listening"]), {"hearts": s["hearts"], "cp": cp, "listening": s["listening"]})
    reset_cd(pg)
    shot(pg, f"{tag}_02_error_not_allowed.png")
    reset_cd(pg)

    pg.wait_for_timeout(700)
    pg.click("#pg-mic"); pg.wait_for_timeout(120)
    pg.evaluate("window.__fakeError('no-speech')")
    pg.wait_for_timeout(120)
    s = st(pg)
    chk(tag, "④ no-speech → '소리가 안 들렸어요! 한 번 더…' 안내", ("소리가 안 들렸어요" in s["bubble"] and "한 번 더" in s["bubble"] and s["hearts"] == 3), s["bubble"])

    reset_cd(pg)
    pg.wait_for_timeout(700)
    pg.click("#pg-mic"); pg.wait_for_timeout(120)
    pg.evaluate("window.__fakeError('network')")
    pg.wait_for_timeout(120)
    s = st(pg)
    cls = pg.evaluate("document.querySelector('#pg-chips').classList.contains('pulse-hint')")
    chk(tag, "④ network → '음성 인식이 막혀 있어요… 버튼/자판으로 똑같이' 안내 + 버튼 줄 반짝 강조", ("지금 브라우저에서 음성 인식이 막혀 있어요" in s["bubble"] and "버튼/자판" in s["bubble"] and cls), {"bubble": s["bubble"], "flash": cls})
    pg.wait_for_timeout(1000)
    cls_mid = pg.evaluate("document.querySelector('#pg-chips').classList.contains('pulse-hint')")
    cleared = wait_for(pg, "!document.querySelector('#pg-chips').classList.contains('pulse-hint')", 1500)
    chk(tag, "④ 버튼 줄 반짝 강조: 1초 넘게 유지 → 1.5초 뒤 해제", cls and cls_mid and cleared, {"cls": cls, "mid": cls_mid, "cleared": cleared})
    reset_cd(pg)
    shot(pg, f"{tag}_03_error_network.png")
    reset_cd(pg)

    # ---- ④-b recog.start() 예외 → 기존 인식기 abort 후 새로 시작 ----
    reset_cd(pg)
    before_n = pg.evaluate("window.__fakeSRList.length")
    pg.evaluate("window.__fakeSRThrowNext = true")
    pg.click("#pg-mic"); pg.wait_for_timeout(220)
    s = st(pg)
    info = pg.evaluate("({n: window.__fakeSRList.length, started: !!window.__fakeSR.started, prevAborted: !!(window.__fakeSRList[window.__fakeSRList.length - 2] && window.__fakeSRList[window.__fakeSRList.length - 2].aborted)})")
    chk(tag, "④ recog.start() 예외 → abort 후 새 인식기로 다시 시작해 듣기 성공", s["listening"] and info["n"] == before_n + 2 and info["started"] and info["prevAborted"], {"listening": s["listening"], "info": info})
    pg.click("#pg-mic"); pg.wait_for_timeout(450)
    s = st(pg)
    chk(tag, "🎤 듣는 중 한 번 더 누르면 중지 (listening=false)", s["listening"] is False, s["listening"])
    wait_for(pg, "!window.__adPlay.countdownPause().paused", 2000)
    reset_cd(pg)

    # ---- ③ 중간 인식(interim) 실시간 말풍선 + 정답 즉시 실행 ----
    pg.click("#pg-mic"); pg.wait_for_timeout(150)
    pg.evaluate("(t) => window.__fakeEmit(t, false)", "우회전")
    pg.wait_for_timeout(120)
    s = st(pg)
    chk(tag, "③ 잘못된 중간 인식(정답 직진 · 인식 '우회전') → 말풍선 '🎤 듣는 중: \"우회전\"'만 표시 · 실행/감점 0", ('🎤 듣는 중: "우회전"' in (s["bubble"] or "")) and s["phase"] == "answer" and s["stepCmd"] == "straight" and s["hearts"] == 3, {"bubble": s["bubble"], "phase": s["phase"], "hearts": s["hearts"]})
    shot(pg, f"{tag}_01_interim_bubble.png")
    pg.evaluate("(t) => window.__fakeEmit(t, false)", "직진")
    pg.wait_for_timeout(60)
    s = st(pg); last = pg.evaluate("window.__adLastInterim"); fs = pg.evaluate("({stopped: !!window.__fakeSR.stopped})")
    chk(tag, "③ 중간 인식 '직진'(정답) → 최종(isFinal) 기다리지 않고 즉시 실행 + recog.stop()", s["phase"] == "moving" and fs["stopped"] and last and last.get("text") == "직진" and last.get("cmd") == "straight", {"phase": s["phase"], "stopped": fs["stopped"], "last": last})
    finish(pg, 220)
    s = st(pg)
    chk(tag, "③ 즉시 실행 결과: 직진 완료 → 다음 단계 '우회전'", s["stepIndex"] == 1 and s["stepCmd"] == "right" and s["phase"] == "answer", {"step": s["stepIndex"], "cmd": s["stepCmd"]})

    # 우회전 단계에서 중간 인식 '우회전' → 차 즉시 회전 · 뒤늦은 최종 결과 무시
    pg.click("#pg-mic"); pg.wait_for_timeout(150)
    pg.evaluate("(t) => window.__fakeEmit(t, false)", "좌회전")
    pg.wait_for_timeout(100)
    s = st(pg)
    chk(tag, "③ 우회전 단계: 중간 인식 '좌회전' → 말풍선만 · 단계 유지", ('🎤 듣는 중: "좌회전"' in (s["bubble"] or "")) and s["stepCmd"] == "right" and s["hearts"] == 3, {"bubble": s["bubble"], "step": s["stepCmd"]})
    pg.evaluate("(t) => window.__fakeEmit(t, false)", "우회전")
    pg.wait_for_timeout(60)
    s = st(pg); fs = pg.evaluate("({stopped: !!window.__fakeSR.stopped})")
    chk(tag, "③ 중간 인식 '우회전' → 즉시 차 회전 시작(phase=moving) + recog.stop()", s["phase"] == "moving" and fs["stopped"] and s["stepCmd"] == "right", {"phase": s["phase"], "stopped": fs["stopped"]})
    # 뒤늦게 도착한 최종 결과는 무시되어야 함
    pg.evaluate("() => { const r = [{ transcript: '우회전' }]; r.isFinal = true; window.__fakeSR.onresult({ resultIndex: 0, results: [r] }); }")
    pg.wait_for_timeout(80)
    finish(pg, 220)
    s = st(pg)
    chk(tag, "③ 중간 인식 즉시 실행 후 뒤늦은 최종 결과 무시 · 우회전 완료(차 E · [1,0]) → 주차 단계", s["stepIndex"] == 2 and s["stepCmd"] == "park" and s["car"]["at"] == [1, 0] and s["car"]["dir"] == "E" and s["hearts"] == 3, {"step": s["stepIndex"], "cmd": s["stepCmd"], "car": s["car"], "hearts": s["hearts"]})

    # 최종(isFinal) 결과 경로: '주차해' → 미션 완료
    pg.click("#pg-mic"); pg.wait_for_timeout(150)
    pg.evaluate("(t) => window.__fakeEmit(t, true)", "주차해")
    pg.wait_for_timeout(120); finish(pg, 260)
    s = st(pg)
    chk(tag, "③ 최종(isFinal) 결과 '주차해' → 주차 실행 → 미션 완료 카드", s["completeOpen"] and s["doneCount"] == 1 and s["phase"] == "done", {"completeOpen": s["completeOpen"], "doneCount": s["doneCount"]})
    shot(pg, f"{tag}_04_final_complete.png")

    # ---- ⑤ 파서 확장: 기존 125 + STT 오인식 신규 = 전부 0오류 ----
    all_cases = [{"text": t, "expect": e} for t, e in PARSER_CASES + STT_CASES]
    pres = pg.evaluate("(cases) => cases.map(c => { const p = window.__ad.parseCommand(c.text); return { text: c.text, expect: c.expect, got: p.ok ? p.cmd : null }; })", all_cases)
    pbad = [r for r in pres if r["got"] != r["expect"]]
    chk(tag, f"⑤ 파서 확장: 기존 {len(PARSER_CASES)} + STT 오인식 {len(STT_CASES)} = {len(all_cases)}문장 0오류", len(pbad) == 0, f"ok={len(pres)-len(pbad)}/{len(pres)} bad={pbad[:4]}")

    # ---- ⑥ 7개국어 잔존 한글 0 · 가로 넘침 0 · 콘솔/404 0 ----
    ov = overflow(pg)
    chk(tag, "⑥ 플레이 화면 가로 넘침 0px (데스크톱 1280)", ov["docW"] <= ov["innerW"] + 0.5 and len(ov["bad"]) == 0, ov)
    i18 = pg.evaluate("""async () => {
      const mod = await import('./js/data/i18n-dict.js?v=20261221-muse1');
      const D = mod.DICT; const hangul = /[\\uAC00-\\uD7A3\\u3130-\\u318F]/;
      let keys = 0; const bad = [];
      for (const k of Object.keys(D)) {
        keys++; const row = D[k];
        if (!Array.isArray(row) || row.length !== 7) { bad.push(k + ' len'); continue; }
        for (let i = 0; i < 7; i++) if (!row[i] || !String(row[i]).trim()) bad.push(k + '[' + i + '] empty');
        for (let i = 1; i < 7; i++) if (hangul.test(row[i])) bad.push(k + '[' + i + '] hangul');
      }
      return { keys, bad: bad.slice(0, 8) };
    }""")
    chk(tag, f"⑥ 7개국어 사전 {i18['keys']}키 × 7언어: 잔존 한글 0 · 빈칸 0", len(i18["bad"]) == 0, i18)
    reall = real_errors(logs)
    chk(tag, "⑥ P0 콘솔 오류 0 · 404 0 · pageerror 0", len(reall["console"]) == 0 and len(reall["http"]) == 0 and len(reall["pageerror"]) == 0, {"console": reall["console"][:3], "http": reall["http"][:3], "pageerror": reall["pageerror"][:2]})
    ctx.close()

# =====================================================================
def main():
    print(f"=== AI 드라이브 3D QA [{MODE}] BASE={BASE}", flush=True)
    with sync_playwright() as pw:
        b = launch(pw)
        runs = [("desktop", run_desktop), ("mobile", run_mobile), ("fallback", run_fallback), ("i18n", run_lang), ("p0", run_p0)]
        for name, fn in runs:
            if ONLY and ONLY != name: continue
            t0 = time.time()
            try:
                fn(b, live=(MODE == "live"))
            except Exception as e:
                import traceback; traceback.print_exc()
                chk(name, f"{name} 실행 예외", False, str(e)[:300])
            print(f"--- {name} done in {time.time()-t0:.0f}s", flush=True)
        b.close()
    total = len(RESULTS); passed = sum(1 for r in RESULTS if r["ok"])
    print(f"\n=== RESULT [{MODE}]: {passed}/{total} PASS", flush=True)
    if MODE == "live" or True:
        fails = [r for r in RESULTS if not r["ok"]]
        if fails:
            print("FAILED:")
            for r in fails: print(" -", r["tag"], r["name"], "|", r["detail"][:300])
    # 결과 저장
    with open(os.path.join(OUT, f"qa_results_{MODE}.json"), "w") as f:
        json.dump({"mode": MODE, "base": BASE, "passed": passed, "total": total, "results": RESULTS, "ts": time.strftime("%Y-%m-%d %H:%M:%S")}, f, ensure_ascii=False, indent=1)
    sys.exit(0 if passed == total else 1)

if __name__ == "__main__":
    main()
