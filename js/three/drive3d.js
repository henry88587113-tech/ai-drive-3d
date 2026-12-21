// 🚗 AI 드라이브 · 내비게이션 3D — 살아 숨 쉬는 밝은 3D 도심 도로 (사거리·횡단보도·신호등·유턴·공사장·버스·목적지 5곳)
// · 모든 것이 코드로 만든 절차적 3D (외부 모델·이미지 파일 0개 → 0원 · 빠른 로딩)
// · 3x3 사거리 격자(24 간격) + 외곽 도로. 오른쪽 통행 2차선.
import { THREE, canvasTex, std, makeLabelSprite } from './engine.js?v=20261221-muse1';
import { DIRV, centerOf, stopLine, bayPoint, DESTS, DEST_IDS, WORLD_HALF, rightVec } from '../data/game.js?v=20261221-muse1';

const ROADS = [-24, 0, 24];      // 사거리 x·z 좌표
const ROAD_HALF = 4;             // 아스팔트 반폭 (2차선)
const SIDEWALK_HALF = 6;         // 인도 포함 반폭
const TEX = 1536;
const WORLD = WORLD_HALF * 2;

function makeRng(seed = 20261220) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createCity(stage) {
  const { scene, camera } = stage;
  const rng = makeRng(20261220);
  const updaters = [];

  // ================= 하늘 · 해 · 구름 · 먼 언덕 =================
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#4a9be8') }, mid: { value: new THREE.Color('#aee0ff') }, bot: { value: new THREE.Color('#fff6e6') } },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vPos; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vPos).y;
        vec3 c = h > 0.2 ? mix(mid, top, clamp((h - 0.2) / 0.6, 0.0, 1.0)) : mix(bot, mid, clamp((h + 0.08) / 0.28, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), skyMat));

  const sunTex = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.18, 'rgba(255,246,190,0.95)');
    g.addColorStop(0.45, 'rgba(255,230,150,0.35)'); g.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sunSprite.position.set(-70, 85, -120); sunSprite.scale.set(80, 80, 1); scene.add(sunSprite);

  const cloudTex = canvasTex(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    [[150, 150, 74], [230, 120, 86], [320, 135, 78], [390, 160, 62], [255, 170, 92], [190, 175, 64]].forEach(([x, y, r]) => {
      const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(0.6, 'rgba(255,255,255,0.82)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
  });
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    const ang = (i / 9) * Math.PI * 2 + rng() * 0.5; const rad = 100 + rng() * 60;
    sp.position.set(Math.cos(ang) * rad, 42 + rng() * 20, Math.sin(ang) * rad);
    const sc = 26 + rng() * 20; sp.scale.set(sc, sc * 0.5, 1);
    scene.add(sp); clouds.push({ sp, speed: 0.35 + rng() * 0.4 });
  }
  const hillGeo = new THREE.IcosahedronGeometry(1, 1);
  const hillMat1 = std('#9fce9b', { rough: 1, flat: true }); const hillMat2 = std('#8cc28d', { rough: 1, flat: true });
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + rng() * 0.3; const rad = 92 + rng() * 22;
    const m = new THREE.Mesh(hillGeo, i % 2 ? hillMat1 : hillMat2);
    const r = 16 + rng() * 14; m.scale.set(r * 1.5, r * 0.5, r * 1.2);
    m.position.set(Math.cos(ang) * rad, -1.5, Math.sin(ang) * rad); scene.add(m);
  }

  // ================= 조명 =================
  scene.add(new THREE.HemisphereLight('#eaf6ff', '#9bcb7c', 1.2));
  scene.add(new THREE.AmbientLight('#ffffff', 0.36));
  const sun = new THREE.DirectionalLight('#fff1d0', 2.0);
  sun.position.set(-40, 60, 34); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -46; sun.shadow.camera.right = 46; sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 190; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);
  scene.fog = new THREE.Fog('#d9f1ff', 70, 175);

  // ================= 땅 (잔디 + 도로 + 인도 + 횡단보도 + 주차 베이 + 공원 연못) =================
  const k = TEX / WORLD;
  const X = (x) => (x + WORLD_HALF) * k;
  const Y = (z) => (z + WORLD_HALF) * k;
  const S = (u) => u * k;

  const groundTex = canvasTex(TEX, TEX, (ctx, w, h) => {
    // 잔디 기본
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#8ed16b'); g.addColorStop(0.5, '#97d874'); g.addColorStop(1, '#84c962');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1000; i++) {
      const x = rng() * w; const y = rng() * h; const r = 8 + rng() * 32;
      ctx.fillStyle = ['rgba(120,196,86,0.30)', 'rgba(160,224,122,0.28)', 'rgba(106,180,76,0.24)', 'rgba(178,232,140,0.2)'][i % 4];
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, rng() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    // 꽃 점들
    for (let i = 0; i < 500; i++) {
      const x = rng() * w; const y = rng() * h;
      const wx = x / k - WORLD_HALF, wz = y / k - WORLD_HALF;
      const nearRoad = ROADS.some((r) => Math.abs(wx - r) < 6.6) || ROADS.some((r) => Math.abs(wz - r) < 6.6);
      if (nearRoad) continue;
      ctx.fillStyle = ['rgba(255,255,255,0.8)', 'rgba(255,224,102,0.85)', 'rgba(255,150,190,0.8)', 'rgba(190,160,255,0.75)'][i % 4];
      ctx.beginPath(); ctx.arc(x, y, 1.4 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
    }

    // 인도(밝은 콘크리트) 띠 — 도로 양옆 2m
    ctx.fillStyle = '#ece4d3';
    ROADS.forEach((r) => {
      ctx.fillRect(X(r - SIDEWALK_HALF), 0, S(SIDEWALK_HALF * 2), h);
      ctx.fillRect(0, Y(r - SIDEWALK_HALF), w, S(SIDEWALK_HALF * 2));
    });
    // 인도 경계선
    ctx.strokeStyle = 'rgba(196,180,150,0.55)'; ctx.lineWidth = 1.5;
    ROADS.forEach((r) => {
      [-SIDEWALK_HALF, SIDEWALK_HALF].forEach((o) => {
        ctx.beginPath(); ctx.moveTo(X(r + o), 0); ctx.lineTo(X(r + o), h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, Y(r + o)); ctx.lineTo(w, Y(r + o)); ctx.stroke();
      });
    });
    // 아스팔트 도로
    ctx.fillStyle = '#77828f';
    ROADS.forEach((r) => {
      ctx.fillRect(X(r - ROAD_HALF), 0, S(ROAD_HALF * 2), h);
      ctx.fillRect(0, Y(r - ROAD_HALF), w, S(ROAD_HALF * 2));
    });
    // 아스팔트 미세 결
    for (let i = 0; i < 260; i++) {
      const wx = rng() * WORLD - WORLD_HALF; const wz = rng() * WORLD - WORLD_HALF;
      const onV = ROADS.some((r) => Math.abs(wx - r) < ROAD_HALF); const onH = ROADS.some((r) => Math.abs(wz - r) < ROAD_HALF);
      if (!onV && !onH) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(X(wx), Y(wz), 3 + rng() * 10, 2 + rng() * 2);
    }

    // 중앙선(노란 점선)·가장자리 흰선 — 사거리 주변은 비웁니다
    const nearInter = (v) => ROADS.some((r) => Math.abs(v - r) < 8.6);
    // 노란 중앙 점선
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = S(0.16); ctx.setLineDash([S(1.3), S(1.1)]);
    ROADS.forEach((r) => {
      // 세로 도로
      for (let z0 = -WORLD_HALF; z0 < WORLD_HALF; z0 += 4.2) {
        const seg = [z0, Math.min(WORLD_HALF, z0 + 2.8)];
        if (nearInter(seg[0]) || nearInter(seg[1]) || nearInter((seg[0] + seg[1]) / 2)) continue;
        ctx.beginPath(); ctx.moveTo(X(r), Y(seg[0])); ctx.lineTo(X(r), Y(seg[1])); ctx.stroke();
      }
      for (let x0 = -WORLD_HALF; x0 < WORLD_HALF; x0 += 4.2) {
        const seg = [x0, Math.min(WORLD_HALF, x0 + 2.8)];
        if (nearInter(seg[0]) || nearInter(seg[1]) || nearInter((seg[0] + seg[1]) / 2)) continue;
        ctx.beginPath(); ctx.moveTo(X(seg[0]), Y(r)); ctx.lineTo(X(seg[1]), Y(r)); ctx.stroke();
      }
    });
    ctx.setLineDash([]);
    // 흰 가장자리선
    ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = S(0.13);
    ROADS.forEach((r) => {
      [-3.65, 3.65].forEach((o) => {
        for (let z0 = -WORLD_HALF; z0 < WORLD_HALF; z0 += 1) {
          if (nearInter(z0 + 0.5)) continue;
          ctx.beginPath(); ctx.moveTo(X(r + o), Y(z0)); ctx.lineTo(X(r + o), Y(z0 + 1)); ctx.stroke();
        }
        for (let x0 = -WORLD_HALF; x0 < WORLD_HALF; x0 += 1) {
          if (nearInter(x0 + 0.5)) continue;
          ctx.beginPath(); ctx.moveTo(X(x0), Y(r + o)); ctx.lineTo(X(x0 + 1), Y(r + o)); ctx.stroke();
        }
      });
    });

    // 사거리 4방향 횡단보도 + 정지선
    const DIRS = ['N', 'E', 'S', 'W'];
    ROADS.forEach((cx) => ROADS.forEach((cz) => {
      DIRS.forEach((d) => {
        const v = DIRV[d]; const r = rightVec(d);
        const bandC = { x: cx - v[0] * 4.9, z: cz - v[1] * 4.9 };
        // 횡단보도 줄무늬 (진행방향과 나란히)
        for (let s = -3.3; s <= 3.31; s += 0.92) {
          const px = bandC.x + r[0] * s; const pz = bandC.z + r[1] * s;
          const rw = Math.abs(r[0]) * 0.46 + Math.abs(v[0]) * 1.7;
          const rh = Math.abs(r[1]) * 0.46 + Math.abs(v[1]) * 1.7;
          ctx.fillStyle = 'rgba(255,255,255,0.93)';
          ctx.fillRect(X(px - rw / 2), Y(pz - rh / 2), S(rw), S(rh));
        }
        // 정지선 (사거리 중심에서 6.45m)
        const sx = cx - v[0] * 6.45; const sz = cz - v[1] * 6.45;
        const sw = Math.abs(r[0]) * 7.2 + Math.abs(v[0]) * 0.36;
        const sh = Math.abs(r[1]) * 7.2 + Math.abs(v[1]) * 0.36;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(X(sx - sw / 2), Y(sz - sh / 2), S(sw), S(sh));
      });
      // 사거리 중앙 노란 격자 점 4개(유턴 안내 느낌)
      ctx.fillStyle = 'rgba(255,226,122,0.38)';
      for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
        ctx.beginPath(); ctx.arc(X(cx + i * 1.4), Y(cz + j * 1.4), S(0.16), 0, Math.PI * 2); ctx.fill();
      }
    }));

    // 주차 베이 5곳: 회색 패드 + 흰 테두리 + 파란 P
    DEST_IDS.forEach((id) => {
      const d = DESTS[id]; const b = d.bay;
      const pad = 5.2;
      roundRect(ctx, X(b.x - pad / 2), Y(b.z - pad / 2), S(pad), S(pad), S(0.6));
      ctx.fillStyle = '#c9d1da'; ctx.fill();
      ctx.lineWidth = S(0.22); ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      // 주차선
      ctx.fillRect(X(b.x - 1.7), Y(b.z - 1.0), S(0.16), S(2.0));
      ctx.fillRect(X(b.x + 1.7), Y(b.z - 1.0), S(0.16), S(2.0));
      // P 표지
      ctx.fillStyle = '#2563eb'; roundRect(ctx, X(b.x - 0.9), Y(b.z - 2.3), S(1.8), S(1.8), S(0.36)); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(S(1.25))}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('P', X(b.x), Y(b.z - 1.38));
    });

    // 목적지 건물 앞 콘크리트 마당
    DEST_IDS.forEach((id) => {
      const d = DESTS[id]; const c = d.coord;
      if (id === 'park') return;
      ctx.fillStyle = '#e6dfd0';
      const padW = id === 'airport' ? 15 : 13; const padD = id === 'airport' ? 12 : 12;
      roundRect(ctx, X(c.x - padW / 2), Y(c.z - padD / 2), S(padW), S(padD), S(1.2)); ctx.fill();
    });

    // 공원: 잔디 밝은 영역 + 연못 + 산책로
    ctx.fillStyle = '#a6de84';
    roundRect(ctx, X(-46), Y(9), S(15), S(33), S(3)); ctx.fill();
    ctx.strokeStyle = '#f0e6cf'; ctx.lineWidth = S(1.6); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(-31.5), Y(18)); ctx.quadraticCurveTo(X(-35), Y(20), X(-37), Y(24)); ctx.lineTo(X(-38.5), Y(28.5)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(-36), Y(23)); ctx.quadraticCurveTo(X(-40), Y(15), X(-40.5), Y(12.5)); ctx.stroke();
    ctx.fillStyle = '#63c7f2'; ctx.beginPath(); ctx.ellipse(X(-38.5), Y(30.5), S(4.4), S(3.2), 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8c9a4'; ctx.lineWidth = S(0.45); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(X(-39.6), Y(29.6), S(1.4), S(0.6), -0.3, 0, Math.PI * 2); ctx.fill();

    // 사거리 모서리 맨홀 느낌 점
    ROADS.forEach((cx) => ROADS.forEach((cz) => {
      ctx.strokeStyle = 'rgba(255,226,122,0.45)'; ctx.lineWidth = S(0.14);
      ctx.beginPath(); ctx.arc(X(cx), Y(cz), S(2.5), 0, Math.PI * 2); ctx.stroke();
    }));
  });
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, WORLD, 1, 1), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  function roundRect(ctx, x, y, w2, h2, r) {
    const rr = Math.min(r, w2 / 2, h2 / 2);
    ctx.beginPath(); ctx.moveTo(x + rr, y); ctx.arcTo(x + w2, y, x + w2, y + h2, rr); ctx.arcTo(x + w2, y + h2, x, y + h2, rr);
    ctx.arcTo(x, y + h2, x, y, rr); ctx.arcTo(x, y, x + w2, y, rr); ctx.closePath();
  }

  // ================= 건물 만들기 도우미 =================
  const winTexCache = new Map();
  function windowTex(base, glass, lit) {
    const key = `${base}|${glass}|${lit}`;
    if (winTexCache.has(key)) return winTexCache.get(key);
    const tex = canvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(0, h - 22, w, 22);
      const cols = 4; const rows = 3;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const wx = 22 + c * 56; const wy = 22 + r * 74;
        ctx.fillStyle = (r * cols + c) % 5 === 1 && lit ? '#ffe9a8' : glass;
        roundRect(ctx, wx, wy, 40, 50, 8); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(wx + 5, wy + 5, 10, 16);
      }
    });
    winTexCache.set(key, tex);
    return tex;
  }
  const roofMatGray = std('#cfd6de', { rough: 0.9 });
  // 간판(목적지 이름)은 화면 언어에 맞춰 다시 그립니다 — 영문 화면에 한글 간판이 남지 않도록.
  const signSlots = {};
  const SIGN_EMOJI = { cafe: '☕', hospital: '🏥', store: '🏪', airport: '✈️', park: '🌳' };
  const SIGN_DEFAULT = { cafe: 'Cafe', hospital: 'Hospital', store: 'Store', airport: 'Airport', park: 'Park' };
  const signSprites = {};
  function refreshSigns(names = {}) {
    Object.keys(signSlots).forEach((key) => {
      const slot = signSlots[key];
      const old = signSprites[key];
      if (old) { scene.remove(old); try { old.material.map?.dispose?.(); old.material.dispose?.(); } catch (_) {} }
      const label = `${SIGN_EMOJI[key] || ''} ${names[key] || SIGN_DEFAULT[key]}`.trim();
      const sp = makeLabelSprite(label, { bg: 'rgba(255,255,255,0.96)', color: '#1f3b2a', border: slot.accent, fontSize: 56, h: slot.h, scale: 1 });
      sp.position.set(slot.x, slot.y, slot.z); scene.add(sp); signSprites[key] = sp;
    });
  }
  function makeBuilding({ x, z, w, d, h, color, glass = '#bfe9ff', roof = '#c7ced7', lit = true, front = 'S', sign = '', signKey = null, accent = '#ffcf5a', signH = 0.62 }) {
    const grp = new THREE.Group(); grp.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: windowTex(color, glass, lit), roughness: 0.85, metalness: 0.02 }));
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; grp.add(body);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.42, d + 0.5), std(roof, { rough: 0.9 }));
    top.position.y = h + 0.21; top.castShadow = true; grp.add(top);
    // 앞면 방향 (S=+z, N=-z, E=+x, W=-x)
    const frontAng = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 }[front] || 0;
    // 문
    const dirV = { S: [0, 1], E: [1, 0], N: [0, -1], W: [-1, 0] }[front] || [0, 1];
    const halfDepth = (front === 'S' || front === 'N') ? d / 2 : w / 2;
    const doorOff = halfDepth + 0.08;
    const door = new THREE.Mesh(new THREE.BoxGeometry((front === 'S' || front === 'N') ? 1.7 : 0.14, 2.3, (front === 'S' || front === 'N') ? 0.14 : 1.7), std('#5b3a1e', { rough: 0.7 }));
    door.position.set(dirV[0] * doorOff, 1.15, dirV[1] * doorOff);
    grp.add(door);
    // 차양(awning)
    const aw = new THREE.Mesh(new THREE.BoxGeometry((front === 'S' || front === 'N') ? w * 0.82 : 1.5, 0.22, (front === 'S' || front === 'N') ? 1.5 : d * 0.82), std(accent, { rough: 0.8 }));
    aw.position.set(dirV[0] * (halfDepth + 0.75), 3.05, dirV[1] * (halfDepth + 0.75));
    aw.castShadow = true; grp.add(aw);
    scene.add(grp);
    let sp = null;
    if (signKey) {
      signSlots[signKey] = { x: x + dirV[0] * (halfDepth + 0.6), y: h + 1.55, z: z + dirV[1] * (halfDepth + 0.6), accent, h: signH };
    } else if (sign) {
      sp = makeLabelSprite(sign, { bg: 'rgba(255,255,255,0.96)', color: '#1f3b2a', border: accent, fontSize: 56, h: signH, scale: 1 });
      sp.position.set(x + dirV[0] * (halfDepth + 0.6), h + 1.55, z + dirV[1] * (halfDepth + 0.6));
      scene.add(sp);
    }
    return { grp, body, sp };
  }

  // ---------- 5개 목적지 랜드마크 ----------
  // ☕ 카페 (B00 · 중심 -12,-11.5 / 앞면 북쪽 → 주차 베이)
  makeBuilding({ x: -12, z: -11.5, w: 9, d: 8, h: 4.4, color: '#f3e3c8', glass: '#cdefff', roof: '#8b5a2b', front: 'N', signKey: 'cafe', accent: '#b07a3f' });
  {
    // 커피잔 장식
    const cup = new THREE.Group(); cup.position.set(-8.2, 0, -16.9);
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.9, 18), std('#ffffff', { rough: 0.4 })); c1.position.y = 0.45; c1.castShadow = true; cup.add(c1);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 18), std('#7b4a21', { rough: 0.5 })); c2.position.y = 0.88; cup.add(c2);
    const c3 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.08, 8, 16), std('#ffffff', { rough: 0.4 })); c3.position.set(0.6, 0.48, 0); c3.rotation.y = Math.PI / 2; cup.add(c3);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 20), std('#ffffff', { rough: 0.4 })); saucer.position.y = 0.04; cup.add(saucer);
    scene.add(cup);
  }
  // 🏥 병원 (B11 · 중심 12,11.5 / 앞면 북쪽)
  makeBuilding({ x: 12, z: 11.5, w: 12, d: 10, h: 7, color: '#f7f9fb', glass: '#bfe9ff', roof: '#d7dde4', front: 'N', signKey: 'hospital', accent: '#e2564a', signH: 0.66 });
  {
    const crossMat = new THREE.MeshStandardMaterial({ color: '#e2564a', emissive: '#e2564a', emissiveIntensity: 0.35, roughness: 0.5 });
    const ch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.22), crossMat); ch.position.set(12, 5.4, 6.38); scene.add(ch);
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.4, 0.22), crossMat); cv.position.set(12, 5.4, 6.38); scene.add(cv);
  }
  // 🏪 편의점 (동쪽 외곽 · 36,8 / 앞면 서쪽 → 주차 베이 29.6,6)
  makeBuilding({ x: 36, z: 8, w: 9, d: 10, h: 4.6, color: '#2fbf8f', glass: '#d9f7ff', roof: '#1d8f69', front: 'W', signKey: 'store', accent: '#ffffff' });
  {
    const s24 = makeLabelSprite('24', { bg: '#ffcf5a', color: '#5a3b00', border: '#ffffff', fontSize: 72, h: 0.9, scale: 1 });
    s24.position.set(32.6, 6.1, 5.2); scene.add(s24);
  }
  // ✈️ 공항 (북쪽 외곽 · 13,-38 / 앞면 남쪽)
  makeBuilding({ x: 13, z: -38, w: 12, d: 8, h: 6.2, color: '#dfeefa', glass: '#a9dcff', roof: '#3f7fc4', front: 'S', signKey: 'airport', accent: '#2f8fe0', signH: 0.7 });
  {
    // 관제탑
    const tower = new THREE.Group(); tower.position.set(5.2, 0, -37);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 8.4, 16), std('#f1f5f9', { rough: 0.8 })); t1.position.y = 4.2; t1.castShadow = true; tower.add(t1);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.15, 1.5, 18), new THREE.MeshStandardMaterial({ color: '#8ed3ff', emissive: '#2f8fe0', emissiveIntensity: 0.35, roughness: 0.2 })); t2.position.y = 9.1; t2.castShadow = true; tower.add(t2);
    const t3 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.0, 18), std('#3f7fc4', { rough: 0.7 })); t3.position.y = 10.35; tower.add(t3);
    const t4 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), std('#e2564a')); t4.position.y = 11.7; tower.add(t4);
    const t5 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff5252', emissive: '#ff5252', emissiveIntensity: 1.6 })); t5.position.y = 12.7; tower.add(t5);
    scene.add(tower);
    // 귀여운 비행기
    const plane = new THREE.Group(); plane.position.set(18.5, 0.4, -31.4); plane.rotation.y = -0.5;
    const white = std('#ffffff', { rough: 0.5 }); const blue = std('#2f8fe0', { rough: 0.5 });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 4.4, 12), white); fus.rotation.x = Math.PI / 2; fus.position.y = 1.4; fus.castShadow = true; plane.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), white); nose.position.set(0, 1.4, 2.2); plane.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 1.0), blue); wing.position.set(0, 1.3, 0.1); wing.castShadow = true; plane.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.6), blue); tail.position.set(0, 1.5, -1.9); plane.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.7), blue); fin.position.set(0, 1.95, -1.95); plane.add(fin);
    scene.add(plane);
  }
  // 🌳 공원 (남서쪽 외곽)
  {
    const pk = new THREE.Group();
    const archMat = std('#16a566', { rough: 0.6 });
    [-1.9, 1.9].forEach((dz) => { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.3, 10), archMat); post.position.set(-31.2, 1.65, 18 + dz); post.castShadow = true; pk.add(post); });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.2, 8, 20, Math.PI), archMat); arc.position.set(-31.2, 3.3, 18); arc.rotation.y = Math.PI / 2; pk.add(arc);
    signSlots.park = { x: -31.2, y: 5.4, z: 18, accent: '#2e9e5b', h: 0.6 };
    // 연못 분수
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 16), std('#e8dfcd', { rough: 0.9 })); f1.position.set(-38.5, 0.35, 30.5); pk.add(f1);
    const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.3, 10), new THREE.MeshStandardMaterial({ color: '#bfeaff', transparent: true, opacity: 0.8, roughness: 0.1 })); f2.position.set(-38.5, 1.2, 30.5); pk.add(f2);
    const f3 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), std('#ffd23f', { rough: 0.4, emissive: '#b8860b', ei: 0.3 })); f3.position.set(-38.5, 2.05, 30.5); pk.add(f3);
    // 벤치
    [[-34.5, 25.5, 1.1], [-42.2, 21, -0.6], [-33.5, 14.5, 2.2]].forEach(([bx, bz, ry]) => {
      const b = new THREE.Group(); b.position.set(bx, 0, bz); b.rotation.y = ry;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), std('#b07a3f', { rough: 0.88 })); seat.position.y = 0.46; seat.castShadow = true; b.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.1), std('#96652f', { rough: 0.9 })); back.position.set(0, 0.82, -0.26); back.rotation.x = -0.14; b.add(back);
      [-0.74, 0.74].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.5), std('#4b5563', { rough: 0.6, metal: 0.4 })); leg.position.set(lx, 0.23, 0); b.add(leg); });
      pk.add(b);
    });
    scene.add(pk);
  }

  // ---------- 그 외 동네 건물 (분위기) ----------
  makeBuilding({ x: 12, z: -12, w: 10, d: 10, h: 9.5, color: '#9fc6e8', glass: '#e8f7ff', roof: '#5b86b0', front: 'S', sign: '🏢 Office', accent: '#4aa3ff' });
  makeBuilding({ x: -12, z: 12, w: 11, d: 9, h: 5.2, color: '#ffe6a3', glass: '#d4f1ff', roof: '#c58a3a', front: 'S', sign: '🏫 School', accent: '#f59e0b' });
  makeBuilding({ x: -37, z: -37, w: 9, d: 8, h: 4.6, color: '#ffd7b5', roof: '#c2593f', front: 'S', sign: '', accent: '#f97316' });
  makeBuilding({ x: 37, z: -37, w: 9, d: 8, h: 5.6, color: '#d7c9ff', roof: '#6d5bbf', front: 'W', sign: '', accent: '#7c3aed' });
  makeBuilding({ x: 37, z: 37, w: 9, d: 9, h: 6.8, color: '#bfe8d2', roof: '#3f8f6b', front: 'W', sign: '', accent: '#16a566' });
  makeBuilding({ x: -12, z: 37, w: 9, d: 7, h: 4.4, color: '#ffe0e6', roof: '#c0566b', front: 'N', sign: '', accent: '#f0562e' });
  makeBuilding({ x: 12, z: 37, w: 9, d: 7, h: 5.0, color: '#cfe9ff', roof: '#4a86c2', front: 'N', sign: '', accent: '#2f8fe0' });

  // ================= 나무 · 가로등 =================
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.3, 8);
  const leafGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkMat = std('#8a5a33', { rough: 0.9 });
  const leafMats = [std('#4fb865', { rough: 0.95, flat: true }), std('#6bcf7c', { rough: 0.95, flat: true }), std('#3da55a', { rough: 0.95, flat: true })];
  function addTree(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rng() * 6.28;
    const t = new THREE.Mesh(trunkGeo, trunkMat); t.position.y = 0.65; g.add(t);
    const l1 = new THREE.Mesh(leafGeo, leafMats[Math.floor(rng() * 3)]); l1.position.y = 1.9; l1.scale.set(1.05 * s, 1.15 * s, 1.05 * s); l1.castShadow = true; g.add(l1);
    const l2 = new THREE.Mesh(leafGeo, leafMats[Math.floor(rng() * 3)]); l2.position.set(0.45 * s, 2.5 * s, 0.2 * s); l2.scale.set(0.7 * s, 0.72 * s, 0.7 * s); g.add(l2);
    scene.add(g);
  }
  const TREE_POS = [
    // 공원
    [-34, 13, 1.1], [-43, 15, 1.2], [-43.5, 23, 1.0], [-34, 32, 1.15], [-43, 34, 1.1], [-36, 37.5, 0.95], [-42.5, 27.5, 0.9], [-35.5, 28.5, 1.0],
    // 블록 가장자리
    [-18.5, -8, 0.9], [-18.5, -16, 0.95], [-7, -8.2, 0.85], [7.5, -17, 0.9], [17.5, -6.5, 0.85], [7.2, -6.2, 0.8], [17.2, -17, 0.9],
    [-18, 6.5, 0.9], [-6.5, 17.5, 0.85], [-17.5, 17, 0.85], [6.8, 18, 0.9], [18, 17.6, 0.85], [17.8, 6.2, 0.85],
    // 외곽
    [-35, -31, 0.9], [-30, -43, 1.0], [31, -31, 0.95], [31.5, 30, 1.0], [-30.5, 42, 0.95], [31, 42, 1.0], [-43, 44, 1.0], [44, 30, 0.95],
  ];
  TREE_POS.forEach(([x, z, s]) => addTree(x, z, s));

  const lampMat = std('#3f4b5a', { rough: 0.6, metal: 0.3 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd766', emissiveIntensity: 0.8, roughness: 0.4 });
  function addLamp(x, z, rot = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8), lampMat); pole.position.y = 2.2; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.2), lampMat); arm.position.set(0, 4.35, 0.55); g.add(arm);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lampGlowMat); bulb.position.set(0, 4.22, 1.1); g.add(bulb);
    scene.add(g);
  }
  ROADS.forEach((cx) => ROADS.forEach((cz) => {
    addLamp(cx + 5.4, cz + 5.4, Math.PI * 0.75);
    addLamp(cx - 5.4, cz - 5.4, -Math.PI * 0.25);
  }));

  // ================= 신호등 (9개 사거리 · 남북/동서 교대) =================
  const signalHeads = [];
  const lampGeo = new THREE.SphereGeometry(0.17, 12, 10);
  const sigPoleMat = std('#39424d', { rough: 0.6, metal: 0.4 });
  const sigBoxMat = std('#20262d', { rough: 0.7 });
  const LAMP_OFF = new THREE.Color('#2a2f35');
  function makeSignalPost(x, z, axis) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.6, 8), sigPoleMat); pole.position.y = 1.8; g.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.42, 0.42), sigBoxMat); head.position.y = 3.6; g.add(head);
    const lamps = {};
    [['red', 4.02, '#ff3b30'], ['yellow', 3.6, '#ffcc00'], ['green', 3.18, '#2ed573']].forEach(([name, y, hex]) => {
      const mat = new THREE.MeshStandardMaterial({ color: LAMP_OFF.clone(), emissive: new THREE.Color(hex), emissiveIntensity: 0.05, roughness: 0.4 });
      const m = new THREE.Mesh(lampGeo, mat); m.position.set(0, y, axis === 'ns' ? 0.24 : 0.24); g.add(m);
      lamps[name] = mat;
    });
    scene.add(g);
    signalHeads.push({ at: [x, z], axis, lamps, g });
    return { g, lamps };
  }
  const signalMap = new Map(); // "i,j" → { ns:{lamps}, ew:{lamps}, force:null }
  ROADS.forEach((cx) => ROADS.forEach((cz) => {
    const key = `${cx},${cz}`;
    const ns = makeSignalPost(cx + 5.1, cz + 5.1, 'ns'); // 남북 도로
    const ew = makeSignalPost(cx - 5.1, cz - 5.1, 'ew'); // 동서 도로
    signalMap.set(key, { ns: ns.lamps, ew: ew.lamps, force: null, cx, cz });
  }));
  const SIG_COLORS = { red: '#ff3b30', yellow: '#ffcc00', green: '#2ed573' };
  // 항상 딱 한 색만 켜지게: 꺼진 등은 색·발광 모두 0으로 만들어 빨강·초록이 동시에 보이지 않습니다.
  function applySignalLamps(lamps, state) {
    ['red', 'yellow', 'green'].forEach((name) => {
      const m = lamps[name]; const on = state === name;
      m.emissiveIntensity = on ? 2.6 : 0;
      m.emissive.set(on ? SIG_COLORS[name] : '#000000');
      m.color.set(on ? SIG_COLORS[name] : '#20242a');
      m.needsUpdate = true;
    });
  }
  let sigAcc = 0;
  updaters.push((dt, t) => {
    sigAcc += dt;
    const cyc = t % 16;
    let ns = 'green', ew = 'red';
    if (cyc >= 7 && cyc < 8.5) { ns = 'yellow'; ew = 'red'; }
    else if (cyc >= 8.5 && cyc < 14.5) { ns = 'red'; ew = 'green'; }
    else if (cyc >= 14.5) { ns = 'red'; ew = 'yellow'; }
    signalMap.forEach((s) => {
      const f = s.force;
      applySignalLamps(s.ns, f && f.ns ? f.ns : ns);
      applySignalLamps(s.ew, f && f.ew ? f.ew : ew);
    });
  });

  // ================= 내 차 (귀여운 3D 자동차) =================
  const car = new THREE.Group();
  const carBodyColor = '#ffc93c';
  const bodyMat = new THREE.MeshStandardMaterial({ color: carBodyColor, roughness: 0.42, metalness: 0.15 });
  const darkMat = std('#2b3440', { rough: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#9adcff', roughness: 0.15, metalness: 0.25, emissive: '#2a6d95', emissiveIntensity: 0.15 });
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.86, 4.0), bodyMat); body.position.y = 0.82; body.castShadow = true; body.receiveShadow = true; car.add(body);
    // 앞 범퍼·뒤 범퍼
    const bumpF = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.3), std('#f1f5f9', { rough: 0.5 })); bumpF.position.set(0, 0.52, 2.02); car.add(bumpF);
    const bumpB = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.3), std('#f1f5f9', { rough: 0.5 })); bumpB.position.set(0, 0.52, -2.02); car.add(bumpB);
    // 캐빈(지붕)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.78, 2.05), bodyMat); cabin.position.set(0, 1.6, -0.22); cabin.castShadow = true; car.add(cabin);
    const roofTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 2.15), std('#ffffff', { rough: 0.5 })); roofTop.position.set(0, 2.02, -0.22); car.add(roofTop);
    // 앞 유리 + 귀여운 눈 (캔버스 텍스처)
    const faceTex = canvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfe9ff'); g.addColorStop(1, '#7cc6ef');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 눈 두 개
      [[84, 112], [172, 112]].forEach(([ex, ey]) => {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, 24, 30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.ellipse(ex + 4, ey + 4, 11, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - 1, ey - 3, 4, 0, Math.PI * 2); ctx.fill();
      });
      // 웃는 입
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(128, 168, 26, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    });
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.25, metalness: 0.05, emissive: '#1d4d6b', emissiveIntensity: 0.12 });
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.7), faceMat);
    windshield.position.set(0, 1.62, 0.83); windshield.rotation.x = -0.16; car.add(windshield);
    // 뒷유리
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.62), glassMat); rear.position.set(0, 1.62, -1.27); rear.rotation.y = Math.PI; rear.rotation.x = 0.16; car.add(rear);
    // 옆 유리
    [-0.92, 0.92].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.55), glassMat); side.position.set(sx, 1.62, -0.22); side.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; car.add(side);
    });
    // 헤드라이트
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#fff1a8', emissiveIntensity: 1.3, roughness: 0.3 }));
      hl.position.set(hx, 0.9, 2.0); car.add(hl);
    });
    // 위쪽 회전등(택시등 같은 귀여운 표시등)
    const topLamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.34), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffd766', emissiveIntensity: 0.9, roughness: 0.4 }));
    topLamp.position.set(0, 2.18, -0.22); car.add(topLamp);
  }
  // 브레이크등
  const brakeMats = [];
  [-0.66, 0.66].forEach((hx) => {
    const m = new THREE.MeshStandardMaterial({ color: '#ff5a4e', emissive: '#ff2d1f', emissiveIntensity: 0.5, roughness: 0.4 });
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.1), m); tl.position.set(hx, 0.95, -2.03); car.add(tl); brakeMats.push(m);
  });
  // 방향지시등 (앞뒤 좌우)
  const signalMats = { left: [], right: [] };
  [[-0.86, 1.98, 'left'], [0.86, 1.98, 'right'], [-0.86, -1.98, 'left'], [0.86, -1.98, 'right']].forEach(([sx, sz, side]) => {
    const m = new THREE.MeshStandardMaterial({ color: '#ffb020', emissive: '#ff9d00', emissiveIntensity: 0.25, roughness: 0.4 });
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), m); s.position.set(sx, 1.0, sz); car.add(s); signalMats[side].push(m);
  });
  // 바퀴
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16);
  const wheelMat = std('#20262d', { rough: 0.8 });
  const hubMat = std('#e2e8f0', { rough: 0.4, metal: 0.3 });
  [[-0.98, 1.25], [0.98, 1.25], [-0.98, -1.25], [0.98, -1.25]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.42, wz); w.castShadow = true; car.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 10), hubMat); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); car.add(hub);
    wheels.push(w, hub);
  });
  scene.add(car);

  // 경적 파동 + "빵빵!" 라벨
  const hornGroup = new THREE.Group(); scene.add(hornGroup);
  const hornRings = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.12, 36), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; hornGroup.add(m); hornRings.push(m);
  }
  const honkLabel = makeLabelSprite('빵빵!', { bg: '#fff3c4', color: '#5a3b00', border: '#f59e0b', fontSize: 64, h: 0.85, scale: 1 });
  honkLabel.visible = false; scene.add(honkLabel);

  // ================= 횡단보도 보행자 (등장!) =================
  const ped = new THREE.Group(); ped.visible = false; scene.add(ped);
  const pedParts = {};
  {
    const skin = std('#f6c99a', { rough: 0.8 }); const shirt = std('#ff7a59', { rough: 0.75 }); const pants = std('#2b5ea8', { rough: 0.8 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.7, 0.26), pants); legL.position.set(-0.18, 0.36, 0); ped.add(legL);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.7, 0.28), pants); legR.position.set(0.18, 0.36, 0); ped.add(legR);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.78, 12), shirt); body.position.y = 1.08; body.castShadow = true; ped.add(body);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.2), shirt); armL.position.set(-0.46, 1.08, 0); ped.add(armL);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.2), shirt); armR.position.set(0.46, 1.08, 0); armR.rotation.z = 0.4; ped.add(armR); // 손 흔드는 팔
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), skin); head.position.y = 1.78; head.castShadow = true; ped.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), std('#3b2a20', { rough: 0.9 })); hair.position.y = 1.84; ped.add(hair);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.1, 16), std('#ffcf5a')); cap.position.y = 2.06; ped.add(cap);
    pedParts.legL = legL; pedParts.legR = legR; pedParts.armL = armL; pedParts.armR = armR;
  }
  const pedAnim = { active: false, cx: 0, cz: 0, ax: 1, az: 0, phase: 0 };

  // ================= 공사장 (공사중 · 우회) =================
  const constr = new THREE.Group(); constr.visible = false; scene.add(constr);
  {
    const orange = std('#ff7a1a', { rough: 0.7 }); const white = std('#ffffff', { rough: 0.7 });
    const coneGeo = new THREE.ConeGeometry(0.34, 0.86, 12);
    const stripeGeo = new THREE.CylinderGeometry(0.2, 0.27, 0.18, 12);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group(); c.position.set(-2.6 + i * 1.05, 0, (i % 2 ? 0.5 : -0.4));
      const body = new THREE.Mesh(coneGeo, orange); body.position.y = 0.43; body.castShadow = true; c.add(body);
      const stripe = new THREE.Mesh(stripeGeo, white); stripe.position.y = 0.42; c.add(stripe);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), std('#2b3440')); base.position.y = 0.04; c.add(base);
      constr.add(c);
    }
    // 차단 바리케이드 2개
    [-1.7, 1.7].forEach((bx) => {
      const b = new THREE.Group(); b.position.set(bx, 0, 1.1);
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.12), orange); board.position.y = 0.78; board.castShadow = true; b.add(board);
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.43, 0.13), white); s1.position.set(-0.6, 0.78, 0); b.add(s1);
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.43, 0.13), white); s2.position.set(0.5, 0.78, 0); b.add(s2);
      [-0.85, 0.85].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.5), std('#4b5563')); leg.position.set(lx, 0.4, 0); b.add(leg); });
      constr.add(b);
    });
    const cs = makeLabelSprite('🚧 공사중 · Detour', { bg: '#fff3c4', color: '#7a3b00', border: '#f59e0b', fontSize: 56, h: 0.7, scale: 1 });
    cs.position.set(0, 2.5, 0.6); constr.add(cs);
  }

  // ================= 앞차 버스 =================
  const bus = new THREE.Group(); bus.visible = false; scene.add(bus);
  {
    const busMat = std('#ffb703', { rough: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 6.6), busMat); body.position.y = 1.65; body.castShadow = true; bus.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.34, 6.64), std('#16a566')); stripe.position.y = 1.1; bus.add(stripe);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.8, 5.2), std('#bfe9ff', { rough: 0.2, metal: 0.2 })); winBand.position.y = 2.2; bus.add(winBand);
    const front = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.1), std('#bfe9ff', { rough: 0.2, metal: 0.2 })); front.position.set(0, 2.2, 3.32); bus.add(front);
    [-0.95, 0.95].forEach((hx) => { const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#fff1a8', emissiveIntensity: 1.2 })); hl.position.set(hx, 1.0, 3.34); bus.add(hl); });
    [[-1.15, 2.1], [1.15, 2.1], [-1.15, -2.1], [1.15, -2.1]].forEach(([wx, wz]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 14), std('#20262d')); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.5, wz); bus.add(w); });
    const bs = makeLabelSprite('🚌 Bus', { bg: '#fff7d6', color: '#5a3b00', border: '#ffb703', fontSize: 56, h: 0.62, scale: 1 }); bs.position.set(0, 4.0, 0); bus.add(bs);
  }

  // ================= 내비 힌트 (바닥에 뜨는 큰 그림 표지) =================
  function arrowTex(kind) {
    return canvasTex(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      if (kind === 'arrow') {
        ctx.fillStyle = 'rgba(34,211,238,0.95)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(cx, 26); ctx.lineTo(210, 132); ctx.lineTo(162, 132); ctx.lineTo(162, 220); ctx.lineTo(94, 220); ctx.lineTo(94, 132); ctx.lineTo(46, 132); ctx.closePath();
        ctx.fill(); ctx.stroke();
      } else if (kind === 'uturn') {
        ctx.strokeStyle = 'rgba(251,146,60,0.98)'; ctx.lineWidth = 34; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(88, 222); ctx.lineTo(88, 118); ctx.arc(128, 118, 40, Math.PI, 0, false); ctx.lineTo(168, 168); ctx.stroke();
        ctx.fillStyle = 'rgba(251,146,60,0.98)';
        ctx.beginPath(); ctx.moveTo(168, 222); ctx.lineTo(128, 168); ctx.lineTo(208, 168); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.stroke();
      } else if (kind === 'stop') {
        ctx.fillStyle = '#e2564a'; ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; const px = cx + Math.cos(a) * 108; const py = cy + Math.sin(a) * 108; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.closePath(); ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; roundRect(ctx, 62, 110, 132, 36, 14); ctx.fill();
      } else if (kind === 'go') {
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(cx, cy, 104, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(100, 76); ctx.lineTo(186, 128); ctx.lineTo(100, 180); ctx.closePath(); ctx.fill();
      } else if (kind === 'slow') {
        ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.moveTo(cx, 28); ctx.lineTo(228, 212); ctx.lineTo(28, 212); ctx.closePath(); ctx.fill();
        ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '900 120px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', cx, 152);
      } else if (kind === 'honk') {
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(cx, cy, 104, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.fillStyle = '#5a3b00'; ctx.beginPath(); ctx.moveTo(64, 108); ctx.lineTo(118, 108); ctx.lineTo(176, 70); ctx.lineTo(176, 186); ctx.lineTo(118, 148); ctx.lineTo(64, 148); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#5a3b00'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(184, 128, 40, -0.7, 0.7); ctx.stroke();
      } else if (kind === 'park') {
        ctx.fillStyle = '#2563eb'; roundRect(ctx, 26, 26, 204, 204, 40); ctx.fill();
        ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '900 150px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', cx, cy + 8);
      } else if (kind === 'lane') {
        ctx.fillStyle = 'rgba(34,211,238,0.95)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(cx, 26); ctx.lineTo(210, 132); ctx.lineTo(162, 132); ctx.lineTo(162, 220); ctx.lineTo(94, 220); ctx.lineTo(94, 132); ctx.lineTo(46, 132); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    });
  }
  const hintTexCache = {};
  const hintMat = new THREE.MeshBasicMaterial({ map: arrowTex('arrow'), transparent: true, depthWrite: false, opacity: 0.96 });
  const hintMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), hintMat);
  hintMesh.rotation.x = -Math.PI / 2; hintMesh.position.y = 0.06; hintMesh.visible = false; scene.add(hintMesh);
  const hint = { visible: false, pulse: 0 };

  // 목적지 표시 (건물 위 둥둥 + 주차 베이 위 핀)
  const destMarker = new THREE.Group(); destMarker.visible = false; scene.add(destMarker);
  const destPinMat = new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const destRing = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.15, 40), destPinMat); destRing.rotation.x = -Math.PI / 2; destRing.position.y = 0.08; destMarker.add(destRing);
  const destInner = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: '#2563eb', transparent: true, opacity: 0.9, depthWrite: false })); destInner.rotation.x = -Math.PI / 2; destInner.position.y = 0.09; destMarker.add(destInner);
  let destLabel = null;

  // ================= 상태 =================
  const pose = { x: 0, z: 0, yaw: Math.PI, brake: false, signalL: false, signalR: false, spin: 0 };
  let bounceT = 0;          // 쿵 튕김 남은 시간
  let hornT = 0;            // 경적 파동 남은 시간
  let busT = 0;             // 버스 출발 애니메이션
  let camInit = false;
  const lookTarget = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();
  let shake = 0;

  updaters.push((dt, t, realDt) => {
    const rdt = Math.max(dt, Math.min(0.6, realDt || dt));
    // 구름 천천히
    clouds.forEach((c) => { c.sp.position.x += c.speed * dt; if (c.sp.position.x > 130) c.sp.position.x = -130; });

    // 자동차 표시
    bounceT = Math.max(0, bounceT - dt);
    const hop = bounceT > 0 ? Math.abs(Math.sin(bounceT * 16)) * 0.55 * Math.min(1, bounceT * 3) : 0;
    car.position.set(pose.x, hop, pose.z);
    car.rotation.y = pose.yaw;
    car.rotation.z = bounceT > 0 ? Math.sin(bounceT * 22) * 0.07 * Math.min(1, bounceT * 3) : 0;
    // 바퀴 회전
    wheels.forEach((w2) => { w2.rotation.x += pose.spin * dt * 14; });
    // 브레이크등
    brakeMats.forEach((m) => { m.emissiveIntensity = pose.brake ? 2.6 : 0.5; });
    // 방향지시등 깜빡임
    const blinkOn = (t * 2.6) % 1 < 0.5;
    signalMats.left.forEach((m) => { m.emissiveIntensity = pose.signalL ? (blinkOn ? 2.6 : 0.1) : 0.2; });
    signalMats.right.forEach((m) => { m.emissiveIntensity = pose.signalR ? (blinkOn ? 2.6 : 0.1) : 0.2; });

    // 경적 파동
    if (hornT > 0) {
      hornT = Math.max(0, hornT - dt);
      const prog = 1 - hornT / 0.95;
      const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
      hornRings.forEach((m, i) => {
        const p = Math.max(0, Math.min(1, prog * 1.5 - i * 0.18));
        if (p <= 0 || p >= 1) { m.visible = false; return; }
        m.visible = true;
        m.position.set(pose.x + fx * (2.4 + p * 2.4), 0.75, pose.z + fz * (2.4 + p * 2.4));
        const sc = 0.35 + p * 1.7; m.scale.set(sc, sc, sc);
        m.material.opacity = (1 - p) * 0.85;
      });
      honkLabel.visible = true;
      honkLabel.position.set(pose.x + fx * 1.4, 3.3 + prog * 0.9, pose.z + fz * 1.4);
      const ls = 1 + Math.sin(Math.min(1, prog * 2) * Math.PI) * 0.35; honkLabel.scale.set(2.6 * ls, 0.85 * ls, 1);
      if (hornT <= 0) { hornRings.forEach((m) => { m.visible = false; }); honkLabel.visible = false; }
    } else { honkLabel.visible = false; }

    // 버스 반응 (빵빵 → 깡충 뛰고 앞으로 출발)
    if (busT > 0) {
      busT = Math.max(0, busT - dt);
      const p = 1 - busT / 1.0;
      bus.position.y = Math.abs(Math.sin(Math.min(1, p * 3) * Math.PI)) * 0.35;
      const fx = Math.sin(bus.userData.yaw || 0), fz = Math.cos(bus.userData.yaw || 0);
      bus.position.x = bus.userData.x0 + fx * p * 16; bus.position.z = bus.userData.z0 + fz * p * 16;
      if (busT <= 0) bus.visible = false;
    }

    // 보행자 걷기
    if (pedAnim.active) {
      pedAnim.phase += dt;
      const cyc = (pedAnim.phase % 3.4) / 3.4; // 0→1 왕복
      const tri = cyc < 0.5 ? cyc * 2 : 2 - cyc * 2;
      const off = -4.4 + tri * 8.8;
      ped.position.set(pedAnim.cx + pedAnim.ax * off, 0, pedAnim.cz + pedAnim.az * off);
      const dirSign = cyc < 0.5 ? 1 : -1;
      // 걷는 방향 보기
      ped.rotation.y = Math.atan2(pedAnim.ax * dirSign, pedAnim.az * dirSign);
      const sw = Math.sin(pedAnim.phase * 9) * 0.5;
      pedParts.legL.rotation.x = sw; pedParts.legR.rotation.x = -sw;
      pedParts.armL.rotation.x = -sw * 0.8;
      ped.position.y = Math.abs(Math.sin(pedAnim.phase * 9)) * 0.07;
    }

    // 힌트 표지 맥박
    if (hint.visible) {
      hint.pulse += dt;
      const sc = 1 + Math.sin(hint.pulse * 5) * 0.08;
      hintMesh.scale.set(sc, sc, 1);
      hintMat.opacity = 0.8 + Math.sin(hint.pulse * 5) * 0.16;
    }
    // 목적지 링 맥박
    if (destMarker.visible) {
      const sc2 = 1 + Math.sin(t * 4) * 0.09; destRing.scale.set(sc2, sc2, 1);
      if (destLabel) { destLabel.position.y = 7.2 + Math.sin(t * 1.8) * 0.25; }
    }

    // 추적 카메라
    const fx = Math.sin(pose.yaw), fz = Math.cos(pose.yaw);
    const wide = (camera.aspect || 1) < 0.85;
    const dist = wide ? 11.6 : 12.8; const height = wide ? 12.8 : 11.2;
    const tx = pose.x - fx * dist, tz = pose.z - fz * dist, ty = height;
    if (!camInit) { camera.position.set(tx, ty, tz); lookTarget.set(pose.x + fx * 5.2, 1.2, pose.z + fz * 5.2); camInit = true; }
    else {
      const a = 1 - Math.exp(-rdt * 5.5);
      camera.position.lerp(tmpV.set(tx, ty, tz), a);
      lookTarget.lerp(tmpV.set(pose.x + fx * 5.2, 1.2, pose.z + fz * 5.2), 1 - Math.exp(-rdt * 6.5));
    }
    shake = Math.max(0, shake - dt * 3.2);
    camera.lookAt(lookTarget.x + (shake > 0 ? Math.sin(t * 60) * 0.16 * shake : 0), lookTarget.y + (shake > 0 ? Math.cos(t * 52) * 0.1 * shake : 0), lookTarget.z);
  });

  // ================= 공개 API =================
  // 씬 업데이터들을 스테이지 프레임 루프에 연결 (신호등·자동차·보행자·카메라 등)
  stage.addUpdate((dt, t, realDt) => {
    updaters.forEach((fn) => { try { fn(dt, t, realDt); } catch (e) { console.warn('[city updater]', e); } });
  });

  refreshSigns();

  const api = {
    setCarPose(x, z, yaw, opts = {}) {
      pose.x = x; pose.z = z; pose.yaw = yaw;
      pose.brake = !!opts.brake; pose.signalL = !!opts.signalL; pose.signalR = !!opts.signalR;
      if (opts.spin != null) pose.spin = opts.spin;
    },
    carPose() { return { ...pose }; },
    resetCamera() { camInit = false; },
    bounce() { bounceT = 0.7; shake = 0.9; },
    honkWaves() { hornT = 0.95; },
    // 신호등 강제: at=[i,j], axis 'ns'|'ew', state 'red'|'yellow'|'green'|null
    setSignal(at, axisState) {
      const key = `${centerOf(at).x},${centerOf(at).z}`;
      const s = signalMap.get(key); if (!s) return;
      s.force = axisState ? { ...axisState } : null;
    },
    clearAllSignals() { signalMap.forEach((s) => { s.force = null; }); },
    setHint(kind, x, z, yaw) {
      if (!kind) { hintMesh.visible = false; hint.visible = false; return; }
      const texKey = kind === 'left' || kind === 'right' ? 'arrow' : kind;
      if (!hintTexCache[texKey]) hintTexCache[texKey] = arrowTex(texKey);
      hintMat.map = hintTexCache[texKey]; hintMat.needsUpdate = true;
      hintMesh.position.set(x, 0.07, z);
      // 평면 위 화살표를 진행방향(yaw)으로 회전: arrowTex 는 위쪽(-z)이 정면
      const rotZ = yaw + Math.PI; // yaw(atan2(dx,dz)) → 로컬 +y(위)가 (dx,dz) 향하도록
      hintMesh.rotation.set(-Math.PI / 2, 0, rotZ);
      hintMesh.visible = true; hint.visible = true; hint.pulse = 0;
    },
    hideHint() { hintMesh.visible = false; hint.visible = false; },
    setDestNames(names) { try { refreshSigns(names || {}); } catch (_) {} },
    setDestination(destId, labelText) {
      if (!destId || !DESTS[destId]) { destMarker.visible = false; if (destLabel) destLabel.visible = false; return; }
      const d = DESTS[destId];
      destMarker.visible = true;
      destMarker.position.set(d.bay.x, 0, d.bay.z);
      if (destLabel) { scene.remove(destLabel); destLabel.material.map?.dispose?.(); destLabel.material.dispose?.(); destLabel = null; }
      const label = makeLabelSprite(labelText || d.parkName.en, { bg: 'rgba(255,255,255,0.96)', color: '#1f3b2a', border: d.accent, fontSize: 54, h: 0.62, scale: 1 });
      label.position.set(d.coord.x, 7.2, d.coord.z);
      scene.add(label); destLabel = label;
    },
    showPedestrian(at, dir) {
      const c = centerOf(at); const v = DIRV[dir]; const r = rightVec(dir);
      pedAnim.cx = c.x - v[0] * 4.9; pedAnim.cz = c.z - v[1] * 4.9;
      pedAnim.ax = r[0]; pedAnim.az = r[1];
      pedAnim.phase = 0; pedAnim.active = true; ped.visible = true;
      // 처음엔 오른쪽 끝(도로 건너편)에서
      ped.position.set(pedAnim.cx - r[0] * 4.4, 0, pedAnim.cz - r[1] * 4.4);
      ped.rotation.y = Math.atan2(r[0], r[1]);
    },
    hidePedestrian() { pedAnim.active = false; ped.visible = false; },
    pedestrianActive() { return pedAnim.active; },
    setConstruction(x, z, yaw) {
      constr.position.set(x, 0, z); constr.rotation.y = yaw || 0; constr.visible = true; constr.userData.on = true;
    },
    clearConstruction() { constr.visible = false; constr.userData.on = false; },
    showBusAhead(x, z, yaw) {
      bus.visible = true; bus.position.set(x, 0, z); bus.rotation.y = yaw; bus.userData = { x0: x, z0: z, yaw };
      bus.userData.yaw = yaw; busT = 0;
    },
    busHonk() { const b = bus; b.userData.x0 = b.position.x; b.userData.z0 = b.position.z; busT = 1.0; },
    hideBus() { bus.visible = false; busT = 0; },
    busVisible() { return bus.visible; },
    constructionVisible() { return constr.visible; },
    pose,
    carGroup: car,
  };
  return api;
}
