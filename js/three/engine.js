// 🚗 AI 드라이브 · 내비게이션 3D — Three.js r160 렌더링 엔진 (로컬 번들 · 외부 CDN 없음)
// · 밝은 마을 주광 · 부드러운 그림자 · 하늘 그라데이션 · 안개 · 캔버스 텍스처 유틸
// · WebGL 화면 만들기: 안티앨리어싱·고성능 옵션이 막힌 기기·브라우저는 antialias:false 로 딱 1번만 다시 시도
import * as THREE from '../vendor/three.module.min.js?v=20261221-muse1';
export { THREE };

export function createStage(canvas, { shadowSize = 1536, pixelRatioCap = 1.5 } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (firstErr) {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
      console.warn('[webgl] antialias:false 재시도로 3D 마을을 열었어요', firstErr && firstErr.message);
    } catch (secondErr) {
      const webglErr = new Error((secondErr && secondErr.message) || (firstErr && firstErr.message) || 'Error creating WebGL context.');
      webglErr.isWebGLError = true;
      webglErr.cause = secondErr || firstErr;
      throw webglErr;
    }
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfe6ff');
  scene.fog = new THREE.Fog('#d9f1ff', 42, 108);

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 320);

  const clock = new THREE.Clock();
  const updaters = new Set();
  let running = false;
  let elapsed = 0;
  let raf = 0;
  let disposed = false;
  let frames = 0; let fpsAcc = 0; let fps = 60;
  let lowQuality = false;

  function resize() {
    const parent = canvas.parentElement || canvas;
    const w = Math.max(1, parent.clientWidth || window.innerWidth);
    const h = Math.max(1, parent.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 64 : 50;
    camera.updateProjectionMatrix();
  }

  function frame() {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const rawAll = clock.getDelta();
    const raw = Math.min(rawAll, 0.05);          // 애니메이션용 (느린 기기에서도 튀지 않게)
    const realDt = Math.min(rawAll, 0.6);        // 실제 시간용 (느린 기기에서도 걷기 속도가 실제 시간에 맞도록)
    if (running) {
      elapsed += raw;
      frames += 1; fpsAcc += rawAll;
      if (fpsAcc >= 1) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
      updaters.forEach((fn) => { try { fn(raw, elapsed, realDt); } catch (e) { console.warn('[updater]', e); } });
    }
    renderer.render(scene, camera);
  }

  function start() {
    if (running || disposed) return;
    running = true;
    clock.getDelta();
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function dispose() {
    disposed = true; stop();
    updaters.clear();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose?.();
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x) => { x.map?.dispose?.(); x.dispose?.(); });
      else if (m) { m.map?.dispose?.(); m.dispose?.(); }
    });
    try { renderer.dispose(); } catch (_) {}
    try { renderer.forceContextLoss?.(); } catch (_) {}
  }

  function setLowQuality(on = true) {
    if (lowQuality === on) return;
    lowQuality = on;
    if (on) {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
      renderer.shadowMap.enabled = true;
    }
    resize();
  }

  return {
    THREE, renderer, scene, camera, canvas,
    addUpdate(fn) { updaters.add(fn); return () => updaters.delete(fn); },
    resize, start, stop, dispose, setLowQuality,
    get elapsed() { return elapsed; },
    get fps() { return fps; },
    get lowQuality() { return lowQuality; },
  };
}

// ---------- 캔버스 텍스처 ----------
export function canvasTex(w, h, draw, { repeat = null, aniso = 4, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  if (repeat) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  return tex;
}

// ---------- 머티리얼 헬퍼 ----------
export function std(color, opts = {}) {
  const { rough, metal, flat, opacity, emissive, ei, double, depthWrite, map } = opts;
  return new THREE.MeshStandardMaterial({
    color, map: map || null,
    roughness: rough ?? 0.82, metalness: metal ?? 0.02,
    flatShading: !!flat,
    transparent: opacity != null && opacity < 1,
    opacity: opacity ?? 1,
    emissive: emissive ?? 0x000000, emissiveIntensity: ei ?? 1,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: depthWrite ?? true,
  });
}

// 둥근 글자 라벨 스프라이트 (가게 간판 · 이름표)
export function makeLabelSprite(text, { bg = 'rgba(255,255,255,0.95)', color = '#243b1f', border = '#ffcf5a', fontSize = 60, scale = 1, h = 0.42 } = {}) {
  const font = `900 ${fontSize}px "Pretendard","Noto Sans KR","Noto Color Emoji","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
  const mc = document.createElement('canvas').getContext('2d');
  mc.font = font;
  const tw = Math.ceil(mc.measureText(text).width);
  const pad = Math.round(fontSize * 0.55);
  const w = tw + pad * 2; const hh = fontSize + pad * 1.2;
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = hh * 2;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  const rr = hh / 2;
  ctx.beginPath();
  ctx.moveTo(rr, 0); ctx.arcTo(w, 0, w, hh, rr); ctx.arcTo(w, hh, 0, hh, rr); ctx.arcTo(0, hh, 0, 0, rr); ctx.arcTo(0, 0, w, 0, rr); ctx.closePath();
  ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = Math.max(3, fontSize * 0.09); ctx.strokeStyle = border; ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, hh / 2 + fontSize * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const aspect = w / hh;
  const sh = h * scale;
  sp.scale.set(sh * aspect, sh, 1);
  return sp;
}
