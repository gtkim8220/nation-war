// 나라 전쟁 - 실시간 3D 세계 지도 (+ 작은 지도)
// 땅 높이, 나라 색, 국경, 수도 성, 도시, 숲, 바다, 구름, 움직이는 군대와 전투, 내 전투기·군함·탱크가 보여요.
"use strict";
const WorldMap = (() => {
  const W = 960, H = 560;
  let R = null, scene, cam, sun, terrain, tGeo, colAttr, water, box, labelsEl, tipEl, miniCv, parts, fire;
  let visible = false, selected = -1, pickCb = null, lastT = 0, miniT = 0, hoverT = 0, ready = false;
  const view = { tx: 0, tz: 0, dist: 640, yaw: 0, pitch: 1.0, ttx: 0, ttz: 0, tdist: 640, tyaw: 0, tpitch: 1.0 };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), tv = new THREE.Vector3();
  const tokens = new Map(), battles = new Map(), floats = new Map();
  const castles = [], flyers = [], clouds = [];
  let natLabels = [], vCell, vRegs, vH, vNoise, forcesSig = "";
  const LIN = {};
  const linC = (hex) => LIN[hex] || (LIN[hex] = GFX.lin(hex));
  const colMat = {};
  const teamMat = (hex) => colMat[hex] || (colMat[hex] = new THREE.MeshLambertMaterial({ color: linC(hex) }));
  const L = (c) => new THREE.MeshLambertMaterial({ color: GFX.lin(c) });
  let M = null;

  // 땅 높이 (지도 픽셀 좌표)
  function hAt(px, py) {
    const f = MAP.field(px, py);
    if (f <= 0) return Math.max(-16, f * 45 - 1.2);
    const ridge = Math.abs(Math.sin(px * 0.035 + Math.cos(py * 0.02) * 2.2) * Math.cos(py * 0.041 - px * 0.012));
    return 1.4 + f * 12 + Math.pow(f, 1.4) * ridge * 36 + Math.sin(px * 0.21) * Math.cos(py * 0.17) * 0.8 * Math.min(1, f * 4);
  }
  const hW = (x, z) => hAt(x + W / 2, z + H / 2);
  const surf = (x, z) => Math.max(0, hW(x, z));
  const P = (px, py) => ({ x: px - W / 2, z: py - H / 2 });

  function init(el) {
    if (R) return;
    box = el;
    M = { wallC: L(0xeee4cf), roof: L(0xa4513e), roof2: L(0x4d6a8a), stone: L(0xb7b0a0), dark: L(0x2d3135), wood: L(0x6b4a2b), metal: L(0x5a6066), glass: L(0x9fc4dc), hull: L(0x7d848b) };
    R = new THREE.WebGLRenderer({ antialias: true });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputEncoding = THREE.sRGBEncoding;
    el.appendChild(R.domElement);
    labelsEl = document.createElement("div"); labelsEl.className = "wlabels"; el.appendChild(labelsEl);
    tipEl = document.createElement("div"); tipEl.className = "wtip"; el.appendChild(tipEl);
    miniCv = document.createElement("canvas"); miniCv.className = "wmini"; miniCv.width = 240; miniCv.height = 140; el.appendChild(miniCv);
    scene = new THREE.Scene();
    const horizon = STAGE_NO === 1 ? 0xa9cbe6 : LOOK.horizon;
    scene.fog = new THREE.Fog(linC(horizon), 900, 2600);
    scene.add(GFX.sky(3000, LOOK.sky, horizon, new THREE.Vector3(-0.5, 0.6, 0.3)));
    cam = new THREE.PerspectiveCamera(45, 1, 1, 6000);
    scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x4a5a3a, 0.75));
    sun = new THREE.DirectionalLight(0xfff2dd, 1.0); sun.position.set(-350, 600, 250);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 360, bottom: -360, near: 10, far: 1600 });
    sun.shadow.bias = -0.0008; scene.add(sun);
    buildTerrain(); buildWater(); buildDecor(); buildClouds();
    parts = new GFX.Particles(scene, 1500, false);
    fire = new GFX.Particles(scene, 1200, true);
    controls();
    new ResizeObserver(resize).observe(el); resize();
    ready = true;
    refresh();
  }
  function resize() {
    if (!R) return;
    const w = box.clientWidth || 800, h = box.clientHeight || 500;
    R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
  }

  // ── 땅
  function buildTerrain() {
    const { GW, GH, CS, cell } = MAP;
    tGeo = new THREE.PlaneGeometry(W, H, GW, GH); tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position, nv = pos.count;
    vCell = new Int16Array(nv); vRegs = new Int16Array(nv * 4).fill(-1); vH = new Float32Array(nv); vNoise = new Float32Array(nv);
    const at = (gx, gy) => (gx < 0 || gy < 0 || gx >= GW || gy >= GH ? -1 : cell[gy * GW + gx]);
    for (let iy = 0; iy <= GH; iy++) for (let ix = 0; ix <= GW; ix++) {
      const i = iy * (GW + 1) + ix, px = ix * CS, py = iy * CS;
      const h = hAt(px, py); vH[i] = h; pos.setY(i, h);
      const cs = [at(ix, iy), at(ix - 1, iy), at(ix, iy - 1), at(ix - 1, iy - 1)];
      for (let k = 0; k < 4; k++) vRegs[i * 4 + k] = cs[k];
      vCell[i] = cs.find((c) => c >= 0) ?? -1;
      vNoise[i] = 0.9 + Math.random() * 0.14;
    }
    tGeo.computeVertexNormals();
    colAttr = new THREE.BufferAttribute(new Float32Array(nv * 3), 3);
    tGeo.setAttribute("color", colAttr);
    terrain = new THREE.Mesh(tGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    terrain.receiveShadow = true; terrain.castShadow = true;
    scene.add(terrain);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), L(0x0d2f4d)); floor.rotation.x = -Math.PI / 2; floor.position.y = -16; scene.add(floor);
  }
  const C = new THREE.Color(), CW = new THREE.Color(1, 1, 1);
  const SAND = GFX.lin(0xd8c48a), ROCK = GFX.lin(0x8b8577), SNOW = GFX.lin(0xf4f7fb), DEEP = GFX.lin(0x0e3556), SHORE = GFX.lin(0x6fa7b8);
  function recolor() {
    const arr = colAttr.array;
    for (let i = 0; i < vCell.length; i++) {
      const c = vCell[i], h = vH[i];
      if (c < 0) { C.copy(SHORE).lerp(DEEP, Math.min(1, -h / 12)); }
      else {
        const o = S.owner[c];
        C.copy(linC(natColor(o)));
        C.lerp(SAND, h < 2.4 ? 0.35 : 0);
        const m = Math.min(1, Math.max(0, (h - 9) / 22)); C.lerp(ROCK, m * 0.55);
        if (h > 28) C.lerp(SNOW, Math.min(1, (h - 28) / 8));
        let nb = false, rb = false;
        for (let k = 0; k < 4; k++) { const r = vRegs[i * 4 + k]; if (r < 0 || r === c) continue; if (S.owner[r] !== o) nb = true; else rb = true; }
        if (nb) C.lerp(CW, 0.7); else if (rb) C.multiplyScalar(0.78);
        if (selected === o) C.lerp(CW, 0.16);
        C.multiplyScalar(vNoise[i]);
      }
      arr[i * 3] = C.r; arr[i * 3 + 1] = C.g; arr[i * 3 + 2] = C.b;
    }
    colAttr.needsUpdate = true;
  }
  function buildWater() {
    const n = GFX.waterNormal().clone(); n.needsUpdate = true; n.repeat.set(110, 110);
    water = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshPhongMaterial({ color: GFX.lin(0x1c6fb0), specular: 0x9fd0ff, shininess: 80, normalMap: n, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.86 }));
    water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
  }
  // ── 도시, 숲, 수도 성
  function buildDecor() {
    const rs = MAP.regions;
    const houseG = new THREE.BoxGeometry(1, 1, 1), roofG = new THREE.ConeGeometry(0.8, 0.7, 4); roofG.rotateY(Math.PI / 4);
    const N = rs.length * 5;
    const houses = new THREE.InstancedMesh(houseG, new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
    const roofs = new THREE.InstancedMesh(roofG, new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
    houses.castShadow = roofs.castShadow = true; houses.receiveShadow = true;
    const m = new THREE.Object3D(); let k = 0;
    const wc = [0xeee4cf, 0xf3efe6, 0xd9cdb5, 0xe8d9c0].map(GFX.lin), rc = [0xa4513e, 0x8a3f30, 0x4d6a8a, 0x6b5a4a].map(GFX.lin);
    rs.forEach((r) => {
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * 6.28, d = 3 + Math.random() * 9, px = r.cx + Math.cos(a) * d, py = r.cy + Math.sin(a) * d;
        if (MAP.field(px, py) <= 0.02) continue;
        const p = P(px, py), s = 2 + Math.random() * 1.6, y = hAt(px, py);
        m.position.set(p.x, y + s / 2, p.z); m.rotation.set(0, Math.random() * 3, 0); m.scale.set(s, s, s * 1.2); m.updateMatrix(); houses.setMatrixAt(k, m.matrix);
        m.position.y = y + s + 0.35 * s; m.scale.set(s * 0.95, s, s * 1.15); m.updateMatrix(); roofs.setMatrixAt(k, m.matrix);
        houses.setColorAt(k, wc[k % 4]); roofs.setColorAt(k, rc[(k * 7) % 4]); k++;
      }
    });
    houses.count = roofs.count = k; scene.add(houses, roofs);
    // 숲
    const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 1.6, 5), leafG = new THREE.ConeGeometry(1.4, 3.6, 7);
    const T = 2600, trunks = new THREE.InstancedMesh(trunkG, M.wood, T), leaves = new THREE.InstancedMesh(leafG, new THREE.MeshLambertMaterial({ color: 0xffffff }), T);
    leaves.castShadow = true; k = 0;
    const lc = LOOK.leaves.map((c) => GFX.lin(c));
    for (let t = 0; t < 20000 && k < T; t++) {
      const px = Math.random() * W, py = Math.random() * H, f = MAP.field(px, py);
      if (f < 0.06) continue;
      const h = hAt(px, py); if (h > 26 || h < 2.6) continue;
      if (rs.some((r) => (r.cx - px) ** 2 + (r.cy - py) ** 2 < 150)) continue;
      // 숲은 덩어리로
      if (Math.sin(px * 0.05) * Math.cos(py * 0.06) + Math.sin(px * 0.013 + py * 0.02) < 0.1) continue;
      const p = P(px, py), s = 0.6 + Math.random() * 0.7;
      m.position.set(p.x, h + 0.8 * s, p.z); m.rotation.set(0, 0, 0); m.scale.set(s, s, s); m.updateMatrix(); trunks.setMatrixAt(k, m.matrix);
      m.position.y = h + (1.6 + 1.8) * s; m.updateMatrix(); leaves.setMatrixAt(k, m.matrix); leaves.setColorAt(k, lc[k % 5]); k++;
    }
    trunks.count = leaves.count = k; scene.add(trunks, leaves);
    // 수도 성
    rs.forEach((r, i) => {
      if (!r.capital) return;
      const g = new THREE.Group(), p = P(r.x, r.y), y = hAt(r.x, r.y);
      g.position.set(p.x, y - 0.3, p.z);
      const add = (geo, mat, x, yy, z, sx, sy, sz) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(x, yy, z); mm.scale.set(sx, sy, sz); mm.castShadow = true; mm.receiveShadow = true; g.add(mm); return mm; };
      const B = new THREE.BoxGeometry(1, 1, 1), Cy = new THREE.CylinderGeometry(1, 1, 1, 10), Co = new THREE.ConeGeometry(1, 1, 10);
      add(B, M.stone, 0, 1.5, 0, 9, 3, 9);
      for (const [x, z] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) { add(Cy, M.stone, x, 2.8, z, 1.4, 5.6, 1.4); }
      add(B, M.stone, 0, 4.5, 0, 4.5, 6, 4.5);
      const roofMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const roofs2 = [add(Co, roofMat, 0, 8.8, 0, 3.4, 2.8, 3.4)];
      for (const [x, z] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) roofs2.push(add(Co, roofMat, x, 6.6, z, 1.8, 2, 1.8));
      add(Cy, M.metal, 0, 12.5, 0, 0.12, 5, 0.12);
      const fl = GFX.flag(0xffffff, 4, 2.4); fl.position.set(0.1, 13.6, 0); g.add(fl);
      g.scale.setScalar(1.15);
      scene.add(g);
      castles.push({ g, region: i, roofMat, flag: fl });
    });
  }
  function buildClouds() {
    const tex = GFX.cloud();
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.45, depthWrite: false, fog: true }));
      s.position.set(Math.random() * 1400 - 700, 170 + Math.random() * 70, Math.random() * 800 - 400);
      const sc = 90 + Math.random() * 100; s.scale.set(sc, sc / 2, 1);
      s.userData.v = 3 + Math.random() * 4;
      scene.add(s); clouds.push(s);
    }
  }

  // ── 작은 모형들
  function miniTank(mat) {
    const g = new THREE.Group();
    const a = (geo, m, x, y, z, sx, sy, sz) => { const mm = new THREE.Mesh(geo, m); mm.position.set(x, y, z); mm.scale.set(sx, sy, sz); mm.castShadow = true; g.add(mm); return mm; };
    const B = BOXG();
    a(B, M.dark, 0, 0.5, 0, 2.6, 0.8, 4); a(B, mat, 0, 1.1, 0, 2.2, 0.6, 3.6); a(B, mat, 0, 1.7, -0.2, 1.5, 0.6, 1.7);
    const bar = a(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 6), M.metal, 0, 1.75, 1.6, 1, 1, 1); bar.rotation.x = Math.PI / 2;
    return g;
  }
  function miniBoat(mat) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(BOXG(), M.hull); hull.scale.set(3, 1.4, 10); hull.position.y = 0.4; hull.castShadow = true; g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3, 4), M.hull); bow.rotation.x = Math.PI / 2; bow.position.set(0, 0.4, 6.4); bow.scale.set(1, 1, 0.5); g.add(bow);
    const top = new THREE.Mesh(BOXG(), mat); top.scale.set(2, 1.6, 3); top.position.set(0, 1.8, -1); g.add(top);
    return g;
  }
  function miniJet(mat) {
    const g = new THREE.Group();
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.6, 6, 8), mat); f.rotation.x = Math.PI / 2; g.add(f);
    const w = new THREE.Mesh(BOXG(), mat); w.scale.set(6, 0.15, 1.6); w.position.z = -0.6; g.add(w);
    const t = new THREE.Mesh(BOXG(), mat); t.scale.set(0.15, 1.4, 1); t.position.set(0, 0.6, -2.4); g.add(t);
    g.traverse((o) => (o.castShadow = true));
    return g;
  }
  let _box = null; const BOXG = () => _box || (_box = new THREE.BoxGeometry(1, 1, 1));
  function banner(color) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 5), M.metal); pole.position.y = 3; g.add(pole);
    const fl = GFX.flag(color, 2.6, 1.6); fl.position.set(0.1, 5.2, 0); g.add(fl);
    g.userData.flag = fl;
    return g;
  }

  // ── 실시간: 군대, 전투, 떠오르는 글자
  function syncLive(now, dt) {
    // 군대 이동
    const live = LIVE.armies;
    for (const a of live) if (!tokens.has(a.id)) {
      const g = new THREE.Group(), mat = teamMat(a.color);
      const land = new THREE.Group();
      for (let i = 0; i < 3; i++) { const t = miniTank(mat); t.position.set((i - 1) * 3.6, 0, i === 1 ? 2 : -1); land.add(t); }
      const boat = miniBoat(mat); boat.visible = false;
      const bn = banner(a.color); bn.position.set(0, 1, -3);
      g.add(land, boat, bn); g.scale.setScalar(1.1); scene.add(g);
      const lab = document.createElement("div"); lab.className = "wl army"; lab.innerHTML = `🪖 ${esc(a.label || "")}`; labelsEl.appendChild(lab);
      tokens.set(a.id, { g, land, boat, bn, lab });
    }
    for (const [id, t] of tokens) {
      const a = live.find((x) => x.id === id);
      if (!a) { scene.remove(t.g); t.lab.remove(); tokens.delete(id); continue; }
      const k = Math.min(1, Math.max(0, (now - a.start) / a.dur));
      const f = P(a.from.x, a.from.y), to = P(a.to.x, a.to.y);
      const x = f.x + (to.x - f.x) * k, z = f.z + (to.z - f.z) * k, h = hW(x, z);
      const wet = h < 0.3;
      t.land.visible = !wet; t.boat.visible = wet;
      t.g.position.set(x, wet ? 0 : h, z);
      t.g.rotation.y = Math.atan2(to.x - f.x, to.z - f.z);
      t.bn.userData.flag.userData.wave(now / 1000);
      if (!wet && k < 1 && Math.random() < dt * 12) parts.emit({ x: x + (Math.random() - 0.5) * 6, y: h + 0.5, z: z + (Math.random() - 0.5) * 6, vy: 1.5, life: 1.6, size: 2.5, size1: 6, color: [0.75, 0.68, 0.55], a: 0.45 });
      if (wet && Math.random() < dt * 20) parts.emit({ x: x + (Math.random() - 0.5) * 3, y: 0.3, z, life: 2, size: 2, size1: 5, color: [1, 1, 1], a: 0.5 });
      placeLabel(t.lab, tv.set(x, (wet ? 0 : h) + 12, z));
    }
    // 전투
    for (const b of LIVE.battles) if (!battles.has(b.id)) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(6, 7.5, 40), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; scene.add(ring);
      const lab = document.createElement("div"); lab.className = "wl battle"; lab.innerHTML = `⚔️ ${esc(b.label)}`; labelsEl.appendChild(lab);
      battles.set(b.id, { ring, lab });
    }
    for (const [id, m] of battles) {
      const b = LIVE.battles.find((x) => x.id === id);
      if (!b) { scene.remove(m.ring); m.ring.material.dispose(); m.lab.remove(); battles.delete(id); continue; }
      const p = P(b.x, b.y), h = surf(p.x, p.z);
      const pulse = (now / 600) % 1;
      m.ring.position.set(p.x, h + 0.6, p.z); m.ring.scale.setScalar(1 + pulse * 2.2); m.ring.material.opacity = 1 - pulse;
      if (Math.random() < dt * (b.mine ? 14 : 8)) {
        const ex = p.x + (Math.random() - 0.5) * 22, ez = p.z + (Math.random() - 0.5) * 22, ey = surf(ex, ez);
        for (let i = 0; i < 10; i++) fire.emit({ x: ex, y: ey + 1, z: ez, vx: (Math.random() - 0.5) * 8, vy: Math.random() * 8, vz: (Math.random() - 0.5) * 8, drag: 2, life: 0.6, size: 4, size1: 9, color: [1, 0.75, 0.3], color1: [0.8, 0.2, 0.05], a: 0.9 });
        parts.emit({ x: ex, y: ey + 3, z: ez, vy: 4, life: 4, size: 6, size1: 18, color: [0.25, 0.24, 0.23], a: 0.55 });
      }
      placeLabel(m.lab, tv.set(p.x, h + 16, p.z));
    }
    // 떠오르는 글자
    for (const f of LIVE.floats) if (!floats.has(f.id)) {
      const lab = document.createElement("div"); lab.className = "wl float"; lab.textContent = f.text; labelsEl.appendChild(lab);
      floats.set(f.id, lab);
    }
    for (const [id, lab] of floats) {
      const f = LIVE.floats.find((x) => x.id === id);
      if (!f) { lab.remove(); floats.delete(id); continue; }
      const k = (now - f.start) / 2200, p = P(f.x, f.y);
      placeLabel(lab, tv.set(p.x, surf(p.x, p.z) + 14 + k * 18, p.z));
      lab.style.opacity = String(Math.max(0, 1 - k));
    }
  }
  function placeLabel(el, p) {
    tv.copy(p).project(cam);
    if (tv.z > 1 || tv.x < -1.1 || tv.x > 1.1 || tv.y < -1.1 || tv.y > 1.1) { el.style.display = "none"; return; }
    el.style.display = "";
    el.style.transform = `translate(-50%,-50%) translate(${((tv.x + 1) / 2) * box.clientWidth}px,${((1 - tv.y) / 2) * box.clientHeight}px)`;
  }

  // ── 내 군대와 각 나라 순찰기
  function seaNear(px, py) {
    let best = null, bd = 1e12;
    const { GW, GH, CS, cell } = MAP;
    for (let gy = 0; gy < GH; gy += 2) for (let gx = 0; gx < GW; gx += 2) {
      if (cell[gy * GW + gx] >= 0) continue;
      const x = gx * CS, y = gy * CS; if (hAt(x, y) > -3) continue;
      const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  }
  function capitalOf(k) {
    const own = MAP.regions.map((r, i) => ({ r, i })).filter((o) => S.owner[o.i] === k);
    if (!own.length) return null;
    return (own.find((o) => o.r.capital && o.r.home === k) || own.find((o) => o.r.capital) || own[0]).r;
  }
  function buildForces() {
    const myJets = [], myShips = [], myTanks = [];
    for (const id in S.veh) { const v = VEHI[id]; for (let i = 0; i < S.veh[id]; i++) (v.type === "jet" ? myJets : v.type === "ship" ? myShips : myTanks).push(v); }
    const sig = [S.color, myJets.length, myShips.length, myTanks.length, S.owner.join(""), S.nations.map((n) => n.alive).join()].join("|");
    if (sig === forcesSig) return;
    forcesSig = sig;
    for (const f of flyers) scene.remove(f.g);
    flyers.length = 0;
    const cap = capitalOf(0);
    if (cap) {
      const c = P(cap.x, cap.y), mat = teamMat(S.color);
      myJets.slice(0, 8).forEach((v, i) => { const g = miniJet(mat); g.scale.setScalar(v.note === "폭격기" ? 2 : 1.2); scene.add(g); flyers.push({ g, kind: "jet", cx: c.x, cz: c.z, r: 28 + i * 7, a: (i / 8) * 6.28, sp: 0.45 + Math.random() * 0.1, y: 34 + i * 3 }); });
      const sea = seaNear(cap.x, cap.y);
      if (sea) myShips.slice(0, 5).forEach((v, i) => { const g = miniBoat(mat); g.scale.setScalar(v.note === "항공모함" ? 2.2 : 1.4); scene.add(g); const s = P(sea.x, sea.y); flyers.push({ g, kind: "ship", cx: s.x, cz: s.z, r: 14 + i * 9, a: i * 1.3, sp: 0.06 + Math.random() * 0.03 }); });
      myTanks.slice(0, 8).forEach((v, i) => {
        const g = miniTank(mat); const a = (i / 8) * 6.28, x = c.x + Math.cos(a) * 15, z = c.z + Math.sin(a) * 15;
        g.position.set(x, surf(x, z), z); g.rotation.y = a + Math.PI / 2; scene.add(g); flyers.push({ g, kind: "tank" });
      });
    }
    // AI 나라 순찰기
    S.nations.forEach((n, k) => {
      if (!n.alive) return;
      const cp = capitalOf(k + 1); if (!cp) return;
      const c = P(cp.x, cp.y), cnt = Math.min(3, Math.floor(n.lvl / 3));
      for (let i = 0; i < cnt; i++) { const g = miniJet(teamMat(n.color)); scene.add(g); flyers.push({ g, kind: "jet", cx: c.x, cz: c.z, r: 22 + i * 8, a: i * 2, sp: -(0.35 + Math.random() * 0.15), y: 30 + i * 4 }); }
    });
  }
  function animForces(dt, t) {
    for (const f of flyers) {
      if (f.kind === "jet") {
        f.a += f.sp * dt;
        const x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r;
        f.g.position.set(x, f.y + Math.sin(t + f.r) * 2, z);
        f.g.rotation.set(0, -f.a + (f.sp > 0 ? 0 : Math.PI), f.sp > 0 ? 0.5 : -0.5, "YXZ");
        if (Math.random() < dt * 8) parts.emit({ x, y: f.g.position.y, z, life: 1.5, size: 1, size1: 3, color: [1, 1, 1], a: 0.4 });
      } else if (f.kind === "ship") {
        f.a += f.sp * dt;
        const x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r;
        f.g.position.set(x, Math.sin(t * 1.3 + f.r) * 0.15, z);
        f.g.rotation.y = -f.a;
        if (Math.random() < dt * 10) parts.emit({ x, y: 0.3, z, life: 2.5, size: 2, size1: 6, color: [1, 1, 1], a: 0.45 });
      }
    }
  }

  // ── 나라 이름표
  function rebuildLabels() {
    natLabels.forEach((l) => l.el.remove()); natLabels = [];
    for (let k = 0; k <= S.nations.length; k++) {
      const r = labelRegion(k); if (r < 0) continue;
      const el = document.createElement("div"); el.className = "wl nation" + (k === 0 ? " me" : "") + (selected === k ? " sel" : "");
      el.innerHTML = `<i style="background:${natColor(k)}"></i>${k === 0 ? "👑 " : ""}${esc(natName(k))}<small>${regionsOf(k)}칸</small>`;
      el.onclick = () => { selected = k; if (pickCb) pickCb(k); };
      labelsEl.appendChild(el);
      const R0 = MAP.regions[r];
      natLabels.push({ el, x: R0.cx - W / 2, z: R0.cy - H / 2 });
    }
    // 성 색
    for (const c of castles) {
      const col = natColor(S.owner[c.region]);
      c.roofMat.color.copy(linC(col)); c.flag.material.color.copy(linC(col));
    }
  }
  function refresh() {
    if (!ready || !S) return;
    recolor(); rebuildLabels(); buildForces();
  }
  function select(k) { selected = k; if (ready) { recolor(); rebuildLabels(); } }
  function focusRegion(i) { const r = MAP.regions[i]; if (!r) return; view.ttx = r.cx - W / 2; view.ttz = r.cy - H / 2; view.tdist = Math.min(view.tdist, 300); }
  function focusNation(k) { const r = labelRegion(k); if (r >= 0) focusRegion(r); }

  // ── 조작: 왼쪽 드래그 이동, 오른쪽 드래그 회전, 휠 확대
  function controls() {
    const cv = R.domElement;
    let drag = null;
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: 0 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) { hover(e); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.b === 2 || e.shiftKey) { view.tyaw -= dx * 0.005; view.tpitch = Math.max(0.32, Math.min(1.45, view.tpitch + dy * 0.004)); }
      else {
        const s = view.dist * 0.0016, cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
        view.ttx += (-dx * cy - dy * sy) * s; view.ttz += (dx * sy - dy * cy) * s;
        view.ttx = Math.max(-W / 2 - 100, Math.min(W / 2 + 100, view.ttx)); view.ttz = Math.max(-H / 2 - 100, Math.min(H / 2 + 100, view.ttz));
      }
    });
    cv.addEventListener("pointerup", (e) => { if (drag && drag.moved < 5 && drag.b === 0) pick(e); drag = null; });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); view.tdist = Math.max(90, Math.min(1100, view.tdist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
    cv.addEventListener("dblclick", (e) => { const r = regionAt(e); if (r >= 0) { focusRegion(r); view.tdist = 200; } });
    cv.addEventListener("pointerleave", () => (tipEl.style.display = "none"));
    const miniMove = (e) => { const rc = miniCv.getBoundingClientRect(); view.ttx = ((e.clientX - rc.left) / rc.width) * W - W / 2; view.ttz = ((e.clientY - rc.top) / rc.height) * H - H / 2; };
    let md = false;
    miniCv.addEventListener("pointerdown", (e) => { md = true; miniMove(e); });
    addEventListener("pointermove", (e) => { if (md) miniMove(e); });
    addEventListener("pointerup", () => (md = false));
  }
  function regionAt(e) {
    const rc = R.domElement.getBoundingClientRect();
    v2.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(v2, cam);
    const hit = ray.intersectObject(terrain)[0];
    if (!hit) return -1;
    const gx = Math.floor((hit.point.x + W / 2) / MAP.CS), gy = Math.floor((hit.point.z + H / 2) / MAP.CS);
    if (gx < 0 || gy < 0 || gx >= MAP.GW || gy >= MAP.GH) return -1;
    return MAP.cell[gy * MAP.GW + gx];
  }
  function pick(e) { const r = regionAt(e); selected = r >= 0 ? S.owner[r] : -1; recolor(); rebuildLabels(); if (pickCb) pickCb(selected, r); }
  function hover(e) {
    const now = performance.now(); if (now - hoverT < 70) return; hoverT = now;
    const r = regionAt(e);
    if (r < 0) { tipEl.style.display = "none"; return; }
    const o = S.owner[r], rc = box.getBoundingClientRect();
    const war = LIVE.battles.find((b) => Math.hypot(b.x - MAP.regions[r].cx, b.y - MAP.regions[r].cy) < 30);
    tipEl.innerHTML = `<b style="color:${natColor(o)}">■</b> ${esc(natName(o))}${MAP.regions[r].capital ? " · ★ 수도" : ""}<br><span>${o === 0 ? "내 영토" : "영토 " + regionsOf(o) + "칸"}${war ? " · ⚔️ 전투 중!" : ""}</span>`;
    tipEl.style.display = "block"; tipEl.style.left = e.clientX - rc.left + 14 + "px"; tipEl.style.top = e.clientY - rc.top + 14 + "px";
  }

  // ── 작은 지도
  function drawMini() {
    const g = miniCv.getContext("2d"), w = miniCv.width, h = miniCv.height;
    g.drawImage(MAP2D, 0, 0, w, h);
    const sx = w / W, sy = h / H, now = Date.now();
    // 카메라가 보는 곳
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pts = [];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v2.set(x, y); ray.setFromCamera(v2, cam);
      const p = new THREE.Vector3();
      if (!ray.ray.intersectPlane(pl, p)) { p.copy(ray.ray.direction).setY(0).normalize().multiplyScalar(2000).add(cam.position); }
      pts.push([(p.x + W / 2) * sx, (p.z + H / 2) * sy]);
    }
    g.fillStyle = "rgba(255,255,255,0.12)"; g.strokeStyle = "#fff"; g.lineWidth = 1.5;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.stroke();
    for (const a of LIVE.armies) {
      const k = Math.min(1, Math.max(0, (now - a.start) / a.dur));
      const x = (a.from.x + (a.to.x - a.from.x) * k) * sx, y = (a.from.y + (a.to.y - a.from.y) * k) * sy;
      g.strokeStyle = a.color; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(a.from.x * sx, a.from.y * sy); g.lineTo(a.to.x * sx, a.to.y * sy); g.stroke(); g.setLineDash([]);
      g.fillStyle = a.color; g.strokeStyle = "#fff"; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.stroke();
    }
    for (const b of LIVE.battles) {
      const blink = (now / 300) % 2 < 1;
      g.strokeStyle = blink ? "#ff3b30" : "#ffd23f"; g.lineWidth = 2; g.beginPath(); g.arc(b.x * sx, b.y * sy, 6, 0, 7); g.stroke();
      g.fillStyle = "#fff"; g.font = "9px sans-serif"; g.fillText("⚔", b.x * sx - 4, b.y * sy + 3);
    }
    g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  // ── 그리기
  function frame(t) {
    if (!visible) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    const k = Math.min(1, dt * 6);
    view.tx += (view.ttx - view.tx) * k; view.tz += (view.ttz - view.tz) * k; view.dist += (view.tdist - view.dist) * k;
    view.yaw += (view.tyaw - view.yaw) * k; view.pitch += (view.tpitch - view.pitch) * k;
    const ty = Math.max(0, hW(view.tx, view.tz) * 0.5);
    cam.position.set(view.tx + Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist, ty + Math.sin(view.pitch) * view.dist, view.tz + Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist);
    cam.lookAt(view.tx, ty, view.tz);
    const sec = t / 1000;
    water.material.normalMap.offset.set(sec * 0.01, sec * 0.006);
    for (const c of castles) c.flag.userData.wave(sec);
    const co = Math.max(0, Math.min(0.45, (view.dist - 220) / 900));
    for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 800) c.position.x = -800; c.material.opacity = co; c.visible = co > 0.02; }
    syncLive(Date.now(), dt); animForces(dt, sec);
    for (const l of natLabels) placeLabel(l.el, tv.set(l.x, surf(l.x, l.z) + 18, l.z));
    labelsEl.classList.toggle("far", view.dist > 750);
    parts.update(dt, cam, box.clientHeight); fire.update(dt, cam, box.clientHeight);
    if (t - miniT > 100) { miniT = t; drawMini(); }
    R.render(scene, cam);
  }
  function setVisible(b) {
    if (!R) return;
    if (b && !visible) { visible = true; lastT = 0; resize(); requestAnimationFrame(frame); }
    visible = b;
  }
  return { init, refresh, select, setVisible, focusRegion, focusNation, onPick: (cb) => (pickCb = cb), get visible() { return visible; } };
})();
