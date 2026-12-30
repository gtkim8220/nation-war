// 나라 전쟁 - 3D 무쌍 전투 (three.js r128)
// 나 혼자 수많은 적을 쓰러뜨리는 전투. 걸어서 싸우거나 탱크·전투기·군함에 직접 타서 조종할 수 있어요.
"use strict";
const Battle = (() => {
  const SEA = 240, MINX = -260, MAXX = 620, MINZ = -230, MAXZ = 230;
  const HQX0 = MINX + 40, HQX1 = 205;
  const ALLY_CAP = 30, ENEMY_CAP = 60;
  const V3 = THREE.Vector3;
  let R = null, GEO = null, M = null, B = null;
  const keys = {};
  const t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3();
  const $ = (s) => document.querySelector(s);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  const L = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: GFX.lin(c) }, o || {}));
  const WOODY = new Set(["ak47", "akm", "type56", "sks", "mosin", "kar98k", "garand", "m1897", "thompson", "ppsh", "enfield", "m14", "svd", "stg44", "rpd", "vz58", "m870", "m500", "fal", "g3", "mg42"]);
  const HALF = Math.PI / 2;

  // ───────────── 땅 높이 ─────────────
  function groundH(x, z) {
    let h = 1.0 * Math.sin(x * 0.021 + 0.5) * Math.cos(z * 0.027) + 0.6 * Math.sin(x * 0.053 + z * 0.031) + 0.3 * Math.sin(z * 0.09 + x * 0.02);
    const dq = Math.min(Math.hypot(x - HQX0, z), Math.hypot(x - HQX1, z));
    h *= Math.min(1, dq / 50, Math.abs(z) / 14 + 0.12);
    h += 2.2;
    if (x < MINX + 15) h += (MINX + 15 - x) * 0.42 + Math.sin(z * 0.05) * 3 * Math.min(1, (MINX + 15 - x) / 30);
    const az = Math.abs(z); if (az > MAXZ - 15) h += (az - (MAXZ - 15)) * 0.35 + Math.sin(x * 0.04) * 2 * Math.min(1, (az - MAXZ + 15) / 30);
    if (x > SEA - 28) { const k = Math.min(1, (x - (SEA - 28)) / 36); h = h * (1 - k) - 4 * k; }
    return h;
  }
  const surfH = (x, z) => Math.max(0, groundH(x, z));
  const LANDX = SEA - 18;

  // ───────────── 준비 ─────────────
  function init() {
    if (R) return;
    R = new THREE.WebGLRenderer({ antialias: true });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    R.setSize(innerWidth, innerHeight);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.08; R.outputEncoding = THREE.sRGBEncoding;
    $("#battle").prepend(R.domElement);
    GEO = {
      box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 14, 10), sphLo: new THREE.SphereGeometry(1, 8, 6),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cylLo: new THREE.CylinderGeometry(1, 1, 1, 7), cone: new THREE.ConeGeometry(1, 1, 12),
      ring: new THREE.RingGeometry(0.85, 1, 48), circle: new THREE.CircleGeometry(1, 20), fus: new THREE.CylinderGeometry(0.42, 0.62, 1, 14),
      hemi: new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dode: new THREE.DodecahedronGeometry(1, 0), taper: new THREE.CylinderGeometry(0.82, 1, 1, 12),
    };
    M = {
      dark: L(0x2b2f33), skin: L(0xe0b58a), gun: L(0x2a2d31), wood: L(0x7a4f2c), olive: L(0x55603a), boot: L(0x2a2420), metal: L(0x5b6168), track: L(0x232528),
      gold: L(0xffd23f, { emissive: GFX.lin(0x553300) }), glass: new THREE.MeshPhongMaterial({ color: GFX.lin(0x6f9ab8), specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.75 }),
      hull: L(0x7b828a), hull2: L(0x9aa1a8), deckM: L(0x5d6166), sub: L(0x24282d), white: L(0xf2f2f2), red: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
      stone: L(0xb7b0a0), sand: L(0xc9b27c), wallT: new THREE.MeshLambertMaterial({ map: GFX.wall() }), concrete: L(0x8d8a84),
      crater: new THREE.MeshBasicMaterial({ color: 0x1b1611, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      debris: L(0x3a3632), burnt: L(0x2a2522),
      et: L(0xf0a010, { emissive: GFX.lin(0x4a2800) }), etD: L(0x6a35c9, { emissive: GFX.lin(0x2c0f66) }), // 영원의 무기 (금색·보라색)
    };
    addEventListener("resize", () => { R.setSize(innerWidth, innerHeight); if (B) { B.cam.aspect = innerWidth / innerHeight; B.cam.updateProjectionMatrix(); } });
    addEventListener("keydown", (e) => { if (!B) return; const rep = e.repeat; keys[e.code] = true; if (!rep) onKey(e); if (["Space", "Tab"].includes(e.code)) e.preventDefault(); });
    addEventListener("keyup", (e) => { keys[e.code] = false; if (B && e.code === "KeyM") toggleBigMap(false); });
    const cv = R.domElement;
    cv.addEventListener("mousedown", (e) => {
      if (!B) return;
      if (B.paused) { resume(); return; }
      if (e.button === 0) B.mouse = true;
      if (e.button === 2) B.right = true;
    });
    addEventListener("mouseup", (e) => { if (!B) return; if (e.button === 0) B.mouse = false; if (e.button === 2) B.right = false; });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("mousemove", (e) => {
      if (!B || B.paused) return;
      let dx, dy;
      if (document.pointerLockElement === cv) { dx = e.movementX; dy = e.movementY; }
      else if (B.noLock) { if (B.lastMX == null) { B.lastMX = e.clientX; B.lastMY = e.clientY; } dx = e.clientX - B.lastMX; dy = e.clientY - B.lastMY; B.lastMX = e.clientX; B.lastMY = e.clientY; }
      else return;
      look(dx, dy);
    });
    document.addEventListener("pointerlockchange", () => {
      if (!B) return;
      if (document.pointerLockElement === cv) { B.locked = true; B.paused = false; $("#pause").classList.remove("on"); }
      else if (B.locked && !B.over) { B.locked = false; pause(); }
    });
    document.addEventListener("pointerlockerror", () => { if (!B) return; B.noLock = true; B.paused = false; $("#pause").classList.remove("on"); });
    $("#resumeBtn").onclick = resume;
    $("#pause").addEventListener("click", (e) => { if (e.target.id === "pause") resume(); });
    $("#autoBtn").onclick = () => { if (B && !B.over) delegate(); };
    $("#giveupBtn").onclick = () => { if (B && !B.over) end(false, "항복했어요"); };
  }
  function resume() {
    if (!B) return;
    B.paused = false; $("#pause").classList.remove("on");
    if (!B.noLock) { try { const p = R.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { if (B) B.noLock = true; }); } catch (e) { B.noLock = true; } }
  }
  function pause() { if (!B || B.over) return; $("#pause").firstElementChild.textContent = "잠깐 멈춤"; B.paused = true; B.mouse = false; $("#pause").classList.add("on"); SFX.stopEngine(); }

  // 모양 도우미
  const mk = (geo, mat, x, y, z, sx, sy, sz, p, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0); p.add(m); return m; };
  const box = (mat, w, h, d, x, y, z, p, rx, ry, rz) => mk(GEO.box, mat, x, y, z, w, h, d, p, rx, ry, rz);
  const cyl = (mat, r, h, x, y, z, p, rx, ry, rz) => mk(GEO.cyl, mat, x, y, z, r, h, r, p, rx, ry, rz);
  const sph = (mat, r, x, y, z, p) => mk(GEO.sph, mat, x, y, z, r, r, r, p);
  const cone = (mat, r, h, x, y, z, p, rx, ry, rz) => mk(GEO.cone, mat, x, y, z, r, h, r, p, rx, ry, rz);
  const shadow = (m) => { m.castShadow = true; return m; };

  // ───────────── 총 모형 (부착품까지) ─────────────
  function gunModel(gid, eq) {
    const g = new THREE.Group(), gun = GUN[gid], cat = gun.cat, w = gun.et ? M.etD : WOODY.has(gid) ? M.wood : M.gun, mg = gun.et ? M.et : M.gun;
    const len = { pistol: 0.22, smg: 0.42, ar: 0.62, br: 0.72, sg: 0.7, lmg: 0.75, dmr: 0.8, sr: 0.88, ln: 1.1 }[cat];
    let muzzleZ = len;
    if (cat === "ln") {
      cyl(M.olive, 0.075, 1.1, 0, 0, 0.1, g, HALF); cone(M.olive, 0.12, 0.32, 0, 0, 0.8, g, HALF);
      box(M.gun, 0.04, 0.16, 0.06, 0, -0.12, 0.05, g); box(M.gun, 0.05, 0.08, 0.14, 0.09, 0.05, 0.1, g);
      muzzleZ = 0.95;
    } else {
      box(mg, 0.07, 0.11, len * 0.55, 0, 0, 0, g);
      cyl(mg, cat === "sg" ? 0.026 : 0.016, len * 0.62, 0, 0.02, len * 0.56, g, HALF);
      if (cat !== "pistol") { box(w, 0.06, 0.12, len * 0.36, 0, -0.025, -len * 0.44, g); box(w, 0.075, 0.09, len * 0.3, 0, 0, len * 0.32, g); }
      box(M.gun, 0.045, 0.12, 0.05, 0, -0.1, -0.06, g, 0.25);
      if (["ar", "smg", "br", "dmr"].includes(cat) && !(eq && eq.mag)) box(M.gun, 0.05, 0.19, 0.07, 0, -0.15, 0.1, g, ["ak47", "akm", "type56", "ak74m", "ak12"].includes(gid) ? -0.35 : -0.1);
      if (cat === "lmg") box(gun.et ? M.et : M.olive, 0.12, 0.13, 0.14, 0.07, -0.1, 0.04, g);
      if ((cat === "sr" || cat === "dmr") && !(eq && eq.optic)) { cyl(M.gun, 0.03, 0.3, 0, 0.1, 0.02, g, HALF); cyl(M.gun, 0.04, 0.05, 0, 0.1, 0.17, g, HALF); }
      if (cat === "sg") box(w, 0.06, 0.06, 0.2, 0, -0.06, len * 0.34, g);
      muzzleZ = len * 0.87;
    }
    if (eq) {
      const o = eq.optic;
      if (o === "red" || o === "holo" || o === "rsight") { box(M.gun, 0.045, 0.055, 0.08, 0, 0.09, 0.06, g); box(M.red, 0.012, 0.012, 0.01, 0, 0.1, 0.1, g); }
      else if (o) { const sl = { acog: 0.16, pso: 0.2, s8: 0.32, s12: 0.4, thermal: 0.24 }[o] || 0.2; cyl(M.gun, 0.03, sl, 0, 0.1, 0.03, g, HALF); cyl(M.gun, 0.042, 0.05, 0, 0.1, 0.03 + sl / 2, g, HALF); cyl(M.glass, 0.035, 0.01, 0, 0.1, 0.06 + sl / 2, g, HALF); }
      const mz = eq.muzzle;
      if (mz && /^s\d/.test(mz)) { cyl(M.gun, 0.032, 0.24, 0, 0.02, muzzleZ + 0.12, g, HALF); muzzleZ += 0.24; }
      else if (mz) { cyl(M.gun, 0.026, 0.07, 0, 0.02, muzzleZ + 0.035, g, HALF); muzzleZ += 0.07; }
      const u = eq.under;
      if (u === "m203" || u === "gp25") cyl(M.olive, 0.032, 0.26, 0, -0.08, len * 0.36, g, HALF);
      if (u === "vgrip" || u === "agrip") box(M.gun, 0.035, 0.1, 0.04, 0, -0.1, len * 0.34, g, u === "agrip" ? 0.6 : 0);
      if (u === "bipod") { cyl(M.gun, 0.008, 0.22, 0.04, -0.1, len * 0.45, g, 0, 0, 0.3); cyl(M.gun, 0.008, 0.22, -0.04, -0.1, len * 0.45, g, 0, 0, -0.3); }
      if (u === "laser") { box(M.gun, 0.03, 0.03, 0.07, 0.05, 0, len * 0.3, g); box(M.red, 0.01, 0.01, 0.01, 0.05, 0, len * 0.34, g); }
      if (eq.mag === "drum") cyl(M.gun, 0.085, 0.07, 0, -0.15, 0.1, g, 0, 0, HALF);
      else if (eq.mag === "ext") box(M.gun, 0.05, 0.28, 0.07, 0, -0.19, 0.1, g, -0.1);
      else if (eq.mag === "fast") { box(M.gun, 0.05, 0.19, 0.07, 0.03, -0.15, 0.1, g); box(M.gun, 0.05, 0.19, 0.07, -0.03, -0.15, 0.1, g); }
    }
    g.userData.muzzleZ = muzzleZ;
    return g;
  }

  // ───────────── 병사 모형 (자세한 모양을 한 덩어리로 구워서 가볍게) ─────────────
  const PAL = {};
  const C = (c, k) => { const key = c + "|" + (k || 1); return PAL[key] || (PAL[key] = { color: GFX.lin(c).multiplyScalar(k || 1) }); };
  function bake(build) {
    const root = new THREE.Group(); build(root); root.updateMatrixWorld(true);
    const pos = [], nor = [], col = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = o.material.color;
      for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r, c.g, c.b); }
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
  const GUNGEO = {};
  function gunGeo(gid, eq) {
    const key = gid + "|" + JSON.stringify(eq || {});
    if (!GUNGEO[key]) { let mz = 0; GUNGEO[key] = bake((r) => { const g = gunModel(gid, eq); mz = g.userData.muzzleZ; r.add(g); }); GUNGEO[key].userData.muzzleZ = mz; }
    return GUNGEO[key];
  }
  // 한 편(팀)의 몸 부분 모양들
  function bodyParts(team, kind) {
    const key = team + kind;
    if (B.parts3[key]) return B.parts3[key];
    const tc = B.cfg[team ? "enemy" : "me"].color;
    const hero = kind === "hero", boss = kind === "boss";
    const uni = C(tc, 0.8), pants = C(tc, 0.62), vest = boss ? C(0x26292d) : C(tc, 0.45), gear = C(0x3b3f2c), dark = C(0x1f2124), boot = C(0x2b2018), skin = C(0xe2b48a), skin2 = C(0xc99a70);
    const helm = hero ? M.gold : boss ? C(0x1d1f22) : C(tc, 0.5), gold = M.gold, eye = C(0x1a1410), lens = C(0x203a4a);
    const TAP = GEO.taper;
    const P = {};
    P.thighL = bake((g) => {
      mk(TAP, pants, 0, -0.24, 0, 0.122, 0.5, 0.13, g, Math.PI);
      box(pants, 0.05, 0.16, 0.13, -0.12, -0.2, 0.01, g);
      mk(GEO.sph, dark, 0, -0.47, 0.085, 0.085, 0.08, 0.05, g);
    });
    P.thighR = bake((g) => {
      mk(TAP, pants, 0, -0.24, 0, 0.122, 0.5, 0.13, g, Math.PI);
      box(pants, 0.05, 0.16, 0.13, 0.12, -0.2, 0.01, g);
      mk(GEO.sph, dark, 0, -0.47, 0.085, 0.085, 0.08, 0.05, g);
      if (!hero) { box(dark, 0.06, 0.2, 0.1, 0.13, -0.08, 0, g); box(dark, 0.05, 0.12, 0.06, 0.14, 0.0, 0, g); }
    });
    P.shin = bake((g) => {
      mk(TAP, pants, 0, -0.2, 0, 0.1, 0.4, 0.105, g);
      cyl(boot, 0.098, 0.13, 0, -0.38, 0, g);
      box(boot, 0.19, 0.15, 0.3, 0, -0.47, 0.05, g);
      mk(GEO.sph, boot, 0, -0.45, 0.17, 0.095, 0.08, 0.07, g);
      box(dark, 0.2, 0.04, 0.33, 0, -0.545, 0.06, g);
      box(dark, 0.19, 0.012, 0.02, 0, -0.33, 0.085, g);
    });
    P.torso = bake((g) => {
      box(pants, 0.48, 0.18, 0.3, 0, 0.02, 0, g);
      box(dark, 0.5, 0.06, 0.32, 0, 0.11, 0, g);
      box(hero ? gold : C(0x8a7a50), 0.07, 0.05, 0.02, 0, 0.11, 0.165, g);
      mk(GEO.cyl, uni, 0, 0.25, 0, 0.22, 0.24, 0.15, g);
      mk(TAP, uni, 0, 0.52, 0, 0.29, 0.42, 0.18, g);
      mk(GEO.sph, uni, 0.29, 0.66, 0, 0.11, 0.1, 0.11, g); mk(GEO.sph, uni, -0.29, 0.66, 0, 0.11, 0.1, 0.11, g);
      box(vest, 0.5, 0.42, 0.33, 0, 0.5, 0, g);
      box(vest, 0.12, 0.06, 0.3, 0.18, 0.72, 0, g); box(vest, 0.12, 0.06, 0.3, -0.18, 0.72, 0, g);
      for (const x of [-0.15, 0, 0.15]) { box(gear, 0.12, 0.14, 0.07, x, 0.39, 0.19, g); box(dark, 0.12, 0.02, 0.075, x, 0.45, 0.19, g); }
      box(gear, 0.34, 0.08, 0.05, 0, 0.6, 0.18, g);
      box(gear, 0.08, 0.12, 0.06, 0.2, 0.25, 0.14, g); box(gear, 0.08, 0.12, 0.06, -0.2, 0.25, 0.14, g);
      cyl(uni, 0.13, 0.06, 0, 0.75, 0, g);
      cyl(skin, 0.065, 0.12, 0, 0.8, 0, g);
      if (hero) {
        box(gold, 0.52, 0.04, 0.35, 0, 0.71, 0, g); box(gold, 0.04, 0.42, 0.34, 0.25, 0.5, 0, g); box(gold, 0.04, 0.42, 0.34, -0.25, 0.5, 0, g);
        mk(GEO.sph, gold, 0.31, 0.68, 0, 0.13, 0.08, 0.13, g); mk(GEO.sph, gold, -0.31, 0.68, 0, 0.13, 0.08, 0.13, g);
        mk(GEO.sph, gold, 0, 0.55, 0.17, 0.08, 0.08, 0.03, g);
        box(vest, 0.36, 0.4, 0.14, 0, 0.5, -0.23, g); box(gold, 0.38, 0.03, 0.15, 0, 0.71, -0.23, g); box(gold, 0.38, 0.03, 0.15, 0, 0.29, -0.23, g);
        mk(GEO.cyl, gold, 0, 0.52, -0.305, 0.09, 0.02, 0.09, g, HALF); mk(GEO.cone, C(tc, 1.1), 0, 0.53, -0.32, 0.05, 0.02, 0.06, g, HALF);
        box(gear, 0.1, 0.16, 0.08, 0.15, 0.36, -0.32, g); box(gear, 0.1, 0.16, 0.08, -0.15, 0.36, -0.32, g);
        cyl(dark, 0.007, 0.45, -0.15, 0.92, -0.26, g);
      } else {
        box(boss ? dark : gear, 0.38, 0.44, 0.18, 0, 0.5, -0.25, g);
        box(gear, 0.3, 0.14, 0.05, 0, 0.4, -0.35, g);
        cyl(C(0x5a5a3a), 0.07, 0.42, 0, 0.77, -0.25, g, 0, 0, HALF);
        box(dark, 0.1, 0.18, 0.08, 0.14, 0.64, -0.37, g); cyl(dark, 0.007, 0.5, 0.17, 0.96, -0.38, g);
        if (boss) { mk(GEO.sph, dark, 0.33, 0.69, 0, 0.14, 0.09, 0.14, g); mk(GEO.sph, dark, -0.33, 0.69, 0, 0.14, 0.09, 0.14, g); box(C(0xaa2222), 0.5, 0.03, 0.335, 0, 0.62, 0, g); }
      }
    });
    P.head = bake((g) => {
      mk(GEO.sph, skin, 0, 0.11, 0, 0.13, 0.145, 0.137, g);
      box(skin, 0.15, 0.08, 0.13, 0, 0.03, 0.025, g);
      box(skin2, 0.03, 0.05, 0.04, 0, 0.1, 0.14, g);
      mk(GEO.sph, eye, 0.048, 0.135, 0.118, 0.018, 0.018, 0.012, g); mk(GEO.sph, eye, -0.048, 0.135, 0.118, 0.018, 0.018, 0.012, g);
      box(eye, 0.05, 0.012, 0.02, 0.048, 0.165, 0.122, g); box(eye, 0.05, 0.012, 0.02, -0.048, 0.165, 0.122, g);
      box(skin2, 0.06, 0.012, 0.02, 0, 0.05, 0.135, g);
      mk(GEO.sph, skin2, 0.133, 0.11, 0, 0.02, 0.035, 0.028, g); mk(GEO.sph, skin2, -0.133, 0.11, 0, 0.02, 0.035, 0.028, g);
      mk(GEO.hemi, helm, 0, 0.15, -0.005, 0.168, 0.16, 0.182, g);
      mk(GEO.cyl, helm, 0, 0.15, -0.005, 0.172, 0.025, 0.186, g);
      box(dark, 0.012, 0.13, 0.02, 0.135, 0.07, 0.03, g); box(dark, 0.012, 0.13, 0.02, -0.135, 0.07, 0.03, g);
      if (hero) {
        mk(GEO.cone, C(0xd02020), 0, 0.38, -0.02, 0.03, 0.12, 0.09, g); box(C(0xd02020), 0.03, 0.06, 0.24, 0, 0.32, -0.02, g);
        box(lens, 0.22, 0.05, 0.03, 0, 0.17, 0.16, g);
      } else if (boss) {
        box(C(0xff2a2a), 0.2, 0.035, 0.03, 0, 0.16, 0.165, g); mk(GEO.cone, C(0xaa1111), 0, 0.37, -0.02, 0.04, 0.12, 0.04, g);
      } else {
        box(dark, 0.24, 0.03, 0.02, 0, 0.24, 0.16, g, -0.3);
        box(lens, 0.06, 0.04, 0.035, 0.045, 0.24, 0.165, g, -0.3); box(lens, 0.06, 0.04, 0.035, -0.045, 0.24, 0.165, g, -0.3);
        box(dark, 0.05, 0.04, 0.04, 0, 0.27, 0.15, g);
      }
    });
    P.upper = bake((g) => {
      mk(TAP, uni, 0, -0.15, 0, 0.088, 0.32, 0.092, g, Math.PI);
      box(vest, 0.1, 0.07, 0.12, 0, -0.06, 0, g);
      if (hero) box(gold, 0.11, 0.03, 0.12, 0, -0.03, 0, g);
    });
    P.fore = bake((g) => {
      mk(TAP, uni, 0, -0.12, 0, 0.075, 0.24, 0.078, g, Math.PI);
      mk(GEO.sph, dark, 0, 0, 0, 0.07, 0.06, 0.07, g);
      box(hero ? gold : dark, 0.085, 0.11, 0.1, 0, -0.29, 0.01, g);
    });
    P.cape = null;
    for (const k in P) if (P[k]) B.extra.push(P[k]);
    return (B.parts3[key] = P);
  }
  function soldierModel(team, gunId, kind, eq) {
    const P = bodyParts(team, kind === "hero" || kind === "boss" ? kind : ""), mat = B.SM[team];
    const part = (geo, parent, x, y, z, cast) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (cast) m.castShadow = true; parent.add(m); return m; };
    const grp = (parent, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    const g = new THREE.Group();
    const body = grp(g, 0, 0, 0); body.scale.setScalar(0.86);
    const hips = grp(body, 0, 1.02, 0);
    const legL = grp(hips, -0.13, 0, 0), legR = grp(hips, 0.13, 0, 0);
    part(P.thighL, legL, 0, 0, 0, true); part(P.thighR, legR, 0, 0, 0, true);
    const shinL = grp(legL, 0, -0.48, 0), shinR = grp(legR, 0, -0.48, 0);
    part(P.shin, shinL, 0, 0, 0, true); part(P.shin, shinR, 0, 0, 0, true);
    const torso = grp(hips, 0, 0, 0);
    part(P.torso, torso, 0, 0, 0, true);
    const head = grp(torso, 0, 0.84, 0); part(P.head, head, 0, 0, 0, true);
    const armR = grp(torso, 0.3, 0.64, 0), armL = grp(torso, -0.3, 0.64, 0);
    part(P.upper, armR); part(P.upper, armL);
    const foreR = grp(armR, 0, -0.3, 0), foreL = grp(armL, 0, -0.3, 0);
    part(P.fore, foreR); part(P.fore, foreL);
    const ln = GUN[gunId].cat === "ln", pistol = GUN[gunId].cat === "pistol";
    const gg = gunGeo(gunId, eq);
    const gun = new THREE.Mesh(gg, mat); gun.userData.muzzleZ = gg.userData.muzzleZ; gun.castShadow = true; torso.add(gun);
    if (ln) { gun.position.set(0.17, 0.82, 0.02); armR.rotation.set(-0.35, 0, 0.35); foreR.rotation.set(-1.9, 0, 0); armL.rotation.set(-1.15, 0, 0.55); foreL.rotation.set(-1.0, 0, 0); }
    else if (pistol) { gun.position.set(0.0, 0.62, 0.5); armR.rotation.set(-1.45, 0, 0.42); foreR.rotation.set(-0.15, 0, 0); armL.rotation.set(-1.4, 0, -0.42); foreL.rotation.set(-0.2, 0, 0); }
    else { gun.position.set(0.07, 0.56, 0.3); armR.rotation.set(-0.45, 0, 0.28); foreR.rotation.set(-1.3, -0.5, 0); armL.rotation.set(-1.25, 0, 0.5); foreL.rotation.set(-0.45, 0, 0); }
    gun.userData.rest = gun.position.z;
    if (P.cape) { const cape = grp(torso, 0, 0.74, -0.2); part(P.cape, cape, 0, 0, 0, true); g.userData.cape = cape; }
    return { g, body, hips, legL, legR, shinL, shinR, armL, armR, torso, head, gun };
  }

  // ───────────── 탱크 모형 ─────────────
  function tankModel(team, v) {
    const g = new THREE.Group(), tm = v.et ? M.et : B.TM[team], td = v.et ? M.etD : B.TD[team];
    const ww2 = v.price < 16000, ifv = ["bmp3", "bradley", "k21"].includes(v.id), spg = v.id === "k9";
    for (const s of [-1, 1]) {
      box(M.track, 0.85, 0.85, 6.6, s * 1.75, 0.5, 0, g);
      for (let i = 0; i < 6; i++) mk(GEO.cylLo, M.metal, s * 1.75, 0.45, -2.45 + i * 0.98, 0.42, 0.9, 0.42, g, 0, 0, HALF);
      box(td, 0.1, 0.55, 5.8, s * 2.22, 1.05, 0, g);
    }
    shadow(box(tm, 3.3, 0.85, 5.9, 0, 1.2, 0, g));
    box(tm, 3.3, 0.7, 1.3, 0, 1.25, 3.15, g, 0.75);
    box(td, 3.0, 0.22, 1.9, 0, 1.72, -2.0, g);
    box(M.dark, 0.5, 0.2, 0.25, 1.0, 1.55, -3.0, g); box(M.dark, 0.5, 0.2, 0.25, -1.0, 1.55, -3.0, g);
    box(M.metal, 0.3, 0.15, 0.15, 1.2, 1.7, 2.7, g); box(M.metal, 0.3, 0.15, 0.15, -1.2, 1.7, 2.7, g);
    const tur = new THREE.Group(); tur.position.set(0, 1.65, ifv ? 0.4 : -0.2); g.add(tur);
    if (ww2) shadow(cyl(tm, 1.3, 0.95, 0, 0.47, 0, tur));
    else if (spg) shadow(box(tm, 2.9, 1.6, 3.7, 0, 0.8, -0.3, tur));
    else { shadow(box(tm, 2.6, 0.85, 3.0, 0, 0.42, -0.2, tur)); box(tm, 1.1, 0.8, 1.4, 0.75, 0.42, 1.2, tur, 0, -0.45); box(tm, 1.1, 0.8, 1.4, -0.75, 0.42, 1.2, tur, 0, 0.45); box(td, 2.4, 0.5, 0.9, 0, 0.45, -1.9, tur); }
    const gunP = new THREE.Group(); gunP.position.set(0, spg ? 0.9 : 0.45, ww2 ? 1.1 : 1.6); tur.add(gunP);
    box(td, 0.9, 0.55, 0.5, 0, 0, 0, gunP);
    const bl = ifv ? 2.2 : spg ? 6.2 : ww2 ? 3.6 : 4.7, br = ifv ? 0.07 : 0.13;
    const barrel = new THREE.Group(); gunP.add(barrel);
    cyl(M.metal, br, bl, 0, 0, bl / 2, barrel, HALF);
    if (!ww2 && !ifv) cyl(M.metal, br * 1.5, 0.5, 0, 0, bl * 0.55, barrel, HALF);
    if (!ww2) cyl(M.metal, br * 1.35, 0.35, 0, 0, bl - 0.15, barrel, HALF);
    cyl(td, 0.35, 0.3, 0.6, spg ? 1.75 : 0.95, -0.6, tur); box(M.gun, 0.08, 0.08, 0.7, 0.6, spg ? 2.05 : 1.25, -0.3, tur);
    if (!ww2) { cyl(M.metal, 0.02, 2.6, -0.9, spg ? 2.9 : 2.1, -1.3, tur); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cyl(M.dark, 0.07, 0.3, s * 1.2, 0.75, 0.6 - i * 0.18, tur, 0.4); }
    g.userData.barrelLen = bl;
    return { g, tur, barrel };
  }

  // ───────────── 전투기 모형 ─────────────
  const SHAPES = {};
  function wingGeo(kind) {
    if (SHAPES[kind]) return SHAPES[kind];
    const pts = {
      delta: [[0, 2.4], [4.6, -1.5], [4.6, -2.3], [0.6, -2.6], [-0.6, -2.6], [-4.6, -2.3], [-4.6, -1.5]],
      prop: [[0, 0.9], [5.6, 0.45], [5.8, -0.35], [0, -0.9], [-5.8, -0.35], [-5.6, 0.45]],
      straight: [[0, 1.2], [8.5, 0.6], [8.6, -0.6], [0, -1.0], [-8.6, -0.6], [-8.5, 0.6]],
      swept: [[0, 2.6], [8, -3.2], [8, -4.1], [0, -1.3], [-8, -4.1], [-8, -3.2]],
      flying: [[0, 5], [9.5, -1.2], [8.4, -2.4], [5.2, -1.3], [2.6, -2.8], [0, -1.5], [-2.6, -2.8], [-5.2, -1.3], [-8.4, -2.4], [-9.5, -1.2]],
      fin: [[0, 0], [1.7, 0], [0.7, 2.0], [-0.1, 2.0]],
      stab: [[0, 0.6], [1.9, -0.5], [1.9, -0.9], [-1.9, -0.9], [-1.9, -0.5]],
    }[kind];
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    const depth = kind === "flying" ? 0.7 : 0.16;
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    if (kind === "fin") { geo.translate(0, 0, -depth / 2); geo.rotateY(HALF); }
    else { geo.rotateX(HALF); geo.translate(0, depth / 2, 0); }
    return (SHAPES[kind] = geo);
  }
  function jetModel(team, v) {
    const g = new THREE.Group(), body = new THREE.Group(), tm = v.et ? M.et : B.TM[team], td = v.et ? M.etD : B.TD[team];
    g.add(body); g.rotation.order = "YXZ";
    const prop = ["zero", "p51", "spitfire", "bf109"].includes(v.id), bomber = v.note === "폭격기", attack = ["a10", "su25"].includes(v.id);
    const twin = ["eternal_jet", "f22", "f35", "f15ex", "su27", "su35", "su57", "j20", "kf21", "f14", "fa18", "mig29", "mig31"].includes(v.id);
    const glows = [];
    if (v.id === "b2") {
      shadow(mk(wingGeo("flying"), td, 0, 0, 0, 1, 1, 1, body));
      mk(GEO.sph, td, 0, 0.5, 1.2, 1.6, 0.6, 3, body);
      mk(GEO.box, M.glass, 0, 0.9, 2.6, 0.9, 0.25, 0.6, body);
      body.scale.setScalar(2.1);
    } else {
      shadow(mk(GEO.fus, tm, 0, 0, 0, bomber ? 1.3 : 1, prop ? 8 : 9.5, bomber ? 1.3 : 1, body, HALF));
      cone(tm, bomber ? 0.55 : 0.42, prop ? 1 : 2.4, 0, 0, prop ? 4.5 : 5.95, body, HALF);
      mk(GEO.sph, M.glass, 0, 0.42, prop ? 0.4 : 2.9, 0.34, 0.32, 1.05, body);
      const wk = prop || attack ? "prop" : bomber ? (v.id === "b52" ? "straight" : "swept") : "delta";
      shadow(mk(wingGeo(wk), tm, 0, prop || attack ? -0.15 : -0.05, prop ? 0.6 : attack ? -0.2 : -0.6, attack ? 1.3 : 1, 1, 1, body));
      if (twin) { mk(wingGeo("fin"), td, 0.9, 0.3, -3.4, 1, 1, 1, body, 0, 0, -0.38); mk(wingGeo("fin"), td, -0.9, 0.3, -3.4, 1, 1, 1, body, 0, 0, 0.38); }
      else mk(wingGeo("fin"), td, 0, 0.35, prop ? -3.0 : -3.5, bomber ? 1.6 : 1, bomber ? 1.6 : 1, 1, body);
      mk(wingGeo("stab"), tm, 0, 0.05, prop ? -3.4 : -4.0, bomber ? 1.8 : 1, 1, 1, body);
      if (!prop) {
        if (!bomber) { box(td, 0.5, 0.55, 2.4, 0.62, -0.1, 1.2, body); box(td, 0.5, 0.55, 2.4, -0.62, -0.1, 1.2, body); }
        const xs = twin ? [-0.42, 0.42] : [0];
        for (const x of xs) { cyl(M.dark, 0.4, 0.8, x, 0, -4.9, body, HALF); glows.push(cone(M.glow, 0.36, 1.6, x, 0, -6.0, body, -HALF)); }
        if (!bomber) for (const x of [-2.3, 2.3]) { cyl(M.white, 0.09, 2.2, x, -0.3, -0.6, body, HALF); cone(M.white, 0.09, 0.3, x, -0.3, 0.65, body, HALF); }
        if (v.id === "b52" || attack) for (const x of attack ? [-1.1, 1.1] : [-3.2, -5.6, 3.2, 5.6]) { cyl(M.dark, 0.45, 2.4, x, attack ? 0.7 : -0.6, attack ? -2.6 : 0.6, body, HALF); if (!attack) glows.push(cone(M.glow, 0.35, 1.2, x, -0.6, -1.2, body, -HALF)); }
      }
      if (prop) { const pr = new THREE.Group(); pr.position.z = 5.05; body.add(pr); cone(M.dark, 0.25, 0.5, 0, 0, 0.1, pr, HALF); box(M.dark, 0.14, 2.8, 0.05, 0, 0, 0, pr); box(M.dark, 2.8, 0.14, 0.05, 0, 0, 0, pr); g.userData.prop = pr; }
      if (bomber) body.scale.setScalar(2.2);
    }
    g.userData.glows = glows;
    return { g, body };
  }

  // ───────────── 군함 모형 ─────────────
  const HULLS = {};
  function hullGeo(w, Lh, h) {
    const k = w + "_" + Lh + "_" + h; if (HULLS[k]) return HULLS[k];
    const s = new THREE.Shape();
    s.moveTo(-w / 2, -Lh / 2); s.lineTo(w / 2, -Lh / 2); s.lineTo(w / 2, Lh * 0.15); s.quadraticCurveTo(w / 2, Lh * 0.4, 0, Lh / 2); s.quadraticCurveTo(-w / 2, Lh * 0.4, -w / 2, Lh * 0.15); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(HALF); geo.translate(0, h, 0);
    return (HULLS[k] = geo);
  }
  function turretM(p, z, y, n, s, rear) {
    const t = new THREE.Group(); t.position.set(0, y, z); if (rear) t.rotation.y = Math.PI; p.add(t);
    box(M.hull2, 2.4 * s, 1.2 * s, 3 * s, 0, 0.6 * s, 0, t); cyl(M.hull2, 1.3 * s, 0.4 * s, 0, 1.2 * s, -0.3 * s, t);
    for (let i = 0; i < n; i++) cyl(M.metal, 0.16 * s, 4.4 * s, (i - (n - 1) / 2) * 0.55 * s, 0.6 * s, 3.4 * s, t, HALF);
    return t;
  }
  function shipModel(team, v) {
    const g = new THREE.Group(), tm = v.et ? M.et : B.TM[team], h2 = v.et ? M.et : M.hull2;
    const carrier = v.note === "항공모함", sub = v.note === "잠수함", bb = ["iowa", "yamato", "bismarck"].includes(v.id), small = ["pkg", "fff"].includes(v.id);
    const turrets = []; let radar = null, len;
    if (sub) {
      len = 36;
      shadow(cyl(M.sub, 1.9, len - 4, 0, 0.2, 0, g, HALF)); mk(GEO.sph, M.sub, 0, 0.2, (len - 4) / 2, 1.9, 1.9, 3.2, g); mk(GEO.sph, M.sub, 0, 0.2, -(len - 4) / 2, 1.9, 1.9, 4, g);
      box(M.sub, 1.3, 3.2, 5.2, 0, 2.4, 5, g); box(M.sub, 4, 0.15, 0.9, 0, 2.9, 5.6, g); box(M.sub, 0.15, 2.4, 1.5, 0, 0.8, -len / 2 - 1.5, g);
      box(tm, 1.32, 0.4, 5.22, 0, 3.6, 5, g);
    } else if (carrier) {
      len = 72; const w = 17;
      const hull = new THREE.Mesh(hullGeo(w, len, 6), [M.deckM, v.et ? M.etD : M.hull]); hull.position.y = -2; hull.castShadow = hull.receiveShadow = true; g.add(hull);
      const dk = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, len * 0.78), new THREE.MeshLambertMaterial({ map: GFX.deck() }));
      dk.rotation.x = -HALF; dk.position.set(0, 4.03, -len * 0.06); g.add(dk); B.extra.push(dk.geometry);
      shadow(box(h2, 3.5, 7, 12, w * 0.36, 7.5, -6, g)); box(M.glass, 3.55, 0.8, 11, w * 0.36, 9.6, -6, g);
      cyl(M.metal, 0.2, 6, w * 0.36, 14, -6, g); radar = box(M.metal, 3, 0.8, 0.2, w * 0.36, 16.5, -6, g);
      for (let i = 0; i < 4; i++) { const j = new THREE.Group(); j.position.set(-4 + (i % 2) * 3, 4.5, 10 - i * 7); j.rotation.y = 0.5; j.scale.setScalar(0.45); g.add(j); cone(h2, 0.6, 6, 0, 0, 0, j, HALF); box(h2, 6, 0.2, 2, 0, 0, -0.5, j); }
      box(tm, w * 1.01, 0.5, len * 0.6, 0, 0.4, -len * 0.08, g);
    } else {
      len = bb ? 62 : small ? 28 : v.hp > 3000 ? 46 : 40; const w = bb ? 11 : small ? 6 : 8.5, h = bb ? 6 : 4.5;
      const hull = new THREE.Mesh(hullGeo(w, len, h), [M.deckM, M.hull]); hull.position.y = -1.6; hull.castShadow = hull.receiveShadow = true; g.add(hull);
      const top = h - 1.6;
      shadow(box(M.hull2, w * 0.6, 4, len * 0.18, 0, top + 2, -len * 0.04, g));
      box(M.hull2, w * 0.45, 3, len * 0.12, 0, top + 5.2, -len * 0.04, g);
      box(M.glass, w * 0.46, 0.6, 0.2, 0, top + 5.6, len * 0.02 + 0.05, g);
      cyl(M.metal, 0.25, 9, 0, top + 9, -len * 0.06, g);
      radar = box(M.metal, 3, 0.6, 0.2, 0, top + 12.5, -len * 0.06, g);
      if (bb) { cyl(M.hull2, 1.6, 6, 0, top + 4, -len * 0.16, g, -0.15); turrets.push(turretM(g, len * 0.3, top, 3, 1.4), turretM(g, len * 0.17, top + 1.8, 3, 1.4), turretM(g, -len * 0.3, top, 3, 1.4, true)); }
      else { turrets.push(turretM(g, len * 0.3, top, 1, small ? 0.8 : 1)); if (!small) { box(M.dark, w * 0.4, 0.4, 3, 0, top + 0.2, len * 0.17, g); cyl(M.hull2, 1.1, 3, 0, top + 4.5, -len * 0.2, g); } }
      box(tm, w * 1.02, 0.45, len * 0.62, 0, 0.35, -len * 0.08, g);
    }
    const fl = GFX.flag(B.cfg[team ? "enemy" : "me"].color, 3, 1.8); fl.position.set(0.1, sub ? 4.3 : carrier ? 19 : 15, sub ? 5 : carrier ? -6 : -len * 0.06); g.add(fl);
    return { g, turrets, radar, len, flag: fl };
  }

  // ───────────── 본부 모형 ─────────────
  function hqModel(team) {
    const g = new THREE.Group(), tm = B.TM[team];
    for (const [x, z, w, d] of [[0, -13, 26, 1.6], [0, 13, 26, 1.6], [-13, 0, 1.6, 26], [13, -8, 1.6, 10], [13, 8, 1.6, 10]]) { const m = box(M.stone, w, 4, d, team ? -x : x, 2, z, g); m.castShadow = m.receiveShadow = true; }
    for (const [x, z] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) { shadow(cyl(M.stone, 2.2, 8, x, 4, z, g)); cone(tm, 2.8, 3, x, 9.5, z, g); }
    const keep = box(M.wallT, 11, 12, 11, 0, 6, 0, g); keep.castShadow = keep.receiveShadow = true;
    box(tm, 11.8, 1.2, 11.8, 0, 12.6, 0, g);
    cyl(M.metal, 0.2, 10, 0, 18, 0, g);
    const dish = mk(GEO.hemi, M.white, 3.5, 13.8, 3.5, 1.6, 0.8, 1.6, g, Math.PI * 0.75);
    const fl = GFX.flag(B.cfg[team ? "enemy" : "me"].color, 6, 3.6); fl.position.set(0.2, 21, 0); g.add(fl);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.6 + (team ? Math.PI : 0); box(M.sand, 3, 1, 1.4, Math.sin(a + HALF) * 22, 0.5, Math.cos(a + HALF) * 22, g, 0, a); }
    return { g, flag: fl, dish };
  }

  // ───────────── 유닛 만들기 ─────────────
  function addEnt(e) { e.alive = true; e.cd = e.cd || rand(0.5, 2); e.rt = 0; e.tgt = null; e.walk = Math.random() * 6; B.ents.push(e); B.scene.add(e.g); return e; }
  function soldier(team, x, z, gunId, kind) {
    const m = soldierModel(team, gunId, kind, kind === "hero" ? B.cfg.me.eq : null);
    const e = { kind: "sol", team, g: m.g, m, hp: 30, maxhp: 30, r: 0.9, cy: 1.2, len: 0, gunId, gun: gunStats(gunId, {}), spd: rand(5, 6.5), lz: rand(-150, 150), yaw: team ? -HALF : HALF };
    if (kind === "hero" || kind === "boss") {
      m.g.scale.setScalar(1.25); e.kind = kind; e.r = 1.2; e.cy = 1.5;
      e.hp = e.maxhp = kind === "hero" ? 900 : 300 + B.cfg.enemy.lvl * 60;
    }
    m.g.position.set(x, groundH(x, z), z);
    return addEnt(e);
  }
  function tank(team, v, x, z) {
    const m = tankModel(team, v), yaw = team ? -HALF : HALF;
    m.g.position.set(x, groundH(x, z), z); m.g.rotation.y = yaw;
    return addEnt({ kind: "tank", team, g: m.g, m, v, tur: m.tur, hp: v.hp, maxhp: v.hp, r: 3.4, cy: 1.4, len: 2, dmg: v.dmg, spd: 6 + v.spd * 0.5, yaw, ty: 0, lz: rand(-120, 120) });
  }
  function jet(team, v, x, z) {
    const m = jetModel(team, v), big = v.note === "폭격기";
    m.g.position.set(x, rand(70, 100), z);
    return addEnt({ kind: "jet", team, g: m.g, m, v, hp: v.hp, maxhp: v.hp, r: big ? 9 : 5, cy: 0, len: big ? 6 : 3, dmg: v.dmg, spd: 45 + v.spd * 0.6, yaw: team ? -HALF : HALF, pitch: 0, roll: 0, mcd: rand(1, 3), thr: 1, lz: rand(0, 6) });
  }
  function ship(team, v, x, z) {
    const m = shipModel(team, v);
    m.g.position.set(x, 0, z);
    return addEnt({ kind: "ship", team, g: m.g, m, v, hp: v.hp, maxhp: v.hp, r: v.note === "항공모함" ? 8 : 5.5, cy: 2, len: m.len * 0.42, dmg: v.dmg, spd: 4 + v.spd * 0.45, yaw: 0, dir: Math.random() < 0.5 ? 1 : -1, sub: v.note === "잠수함" });
  }
  function hq(team, x) {
    const m = hqModel(team);
    m.g.position.set(x, groundH(x, 0) - 0.1, 0);
    const hp = team ? 2500 + B.cfg.enemy.lvl * 700 : 5000;
    B.solids.push({ x0: x - 5.5, x1: x + 5.5, z0: -5.5, z1: 5.5, y1: 14 });
    return addEnt({ kind: "hq", team, g: m.g, m, hp, maxhp: hp, r: 11, cy: 5, len: 0 });
  }

  // ───────────── 전장 만들기 ─────────────
  function buildWorld() {
    const sc = B.scene;
    const horizon = LOOK.horizon;
    sc.fog = new THREE.Fog(GFX.lin(horizon), 260, 1300);
    sc.add(GFX.sky(2400, LOOK.sky, horizon, new THREE.Vector3(-0.4, 0.55, 0.35)));
    sc.add(new THREE.HemisphereLight(LOOK.amb, 0x4b5a3a, LOOK.ambI));
    const sun = new THREE.DirectionalLight(LOOK.sun, LOOK.sunI);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 600 });
    sun.shadow.bias = -0.0006; sc.add(sun); sc.add(sun.target); B.sun = sun;
    // 땅
    const GWID = SEA + 80 - (MINX - 420), gx0 = MINX - 420;
    const geo = new THREE.PlaneGeometry(GWID, 1500, 200, 170); geo.rotateX(-HALF);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
    const cG = LOOK.ground.map((c) => GFX.lin(c)), cD = GFX.lin(LOOK.road), cS = GFX.lin(0xe0cf9c), cR = GFX.lin(0x8d877a), cc = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + gx0 + GWID / 2, z = pos.getZ(i);
      pos.setX(i, x);
      const h = groundH(x, z); pos.setY(i, h);
      cc.copy(cG[(Math.floor(x * 0.13) + Math.floor(z * 0.11)) & 1 ? 0 : 1]).lerp(cG[2], (Math.sin(x * 0.07) * Math.cos(z * 0.05) + 1) * 0.25);
      if (Math.abs(z) < 7 && x > HQX0 && x < HQX1) cc.lerp(cD, 0.75 - Math.abs(z) / 14);
      const dq = Math.min(Math.hypot(x - HQX0, z), Math.hypot(x - HQX1, z)); if (dq < 30) cc.lerp(cD, 0.45 * (1 - dq / 30));
      if (x > SEA - 34) cc.lerp(cS, clamp((x - (SEA - 34)) / 12, 0, 0.9));
      if (h > 9) cc.lerp(cR, clamp((h - 9) / 14, 0, 0.8));
      cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const gt = GFX.grass(LOOK.tex).clone(); gt.needsUpdate = true; gt.repeat.set(90, 100);
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: gt }));
    ground.receiveShadow = true; sc.add(ground);
    const wn = GFX.waterNormal().clone(); wn.needsUpdate = true; wn.repeat.set(70, 70);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200), new THREE.MeshPhongMaterial({ color: GFX.lin(0x1d6aa8), specular: 0xbfe2ff, shininess: 110, normalMap: wn, normalScale: new THREE.Vector2(0.7, 0.7), transparent: true, opacity: 0.9 }));
    sea.rotation.x = -HALF; sea.position.set(SEA - 30 + 1100, 0, 0); sea.receiveShadow = true; sc.add(sea); B.water = sea;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), L(0x14405f)); floor.rotation.x = -HALF; floor.position.set(SEA + 1100, -6, 0); sc.add(floor);
    B.extra.push(geo, gt, sea.geometry, wn, floor.geometry);
    // 건물 (부딪힘)
    const N = 30, walls = new THREE.InstancedMesh(GEO.box, M.wallT, N), roofs = new THREE.InstancedMesh(GEO.box, M.concrete, N * 2);
    walls.castShadow = roofs.castShadow = true; walls.receiveShadow = true;
    const o = new THREE.Object3D(); let k = 0, rk = 0;
    for (let i = 0; i < 300 && k < N; i++) {
      const x = rand(-120, 190), z = rand(-205, 205);
      if (Math.abs(z) < 26) continue;
      if (Math.abs(x - HQX1) < 42 && Math.abs(z) < 42) continue;
      const w = rand(7, 14), h = rand(5, 15), d = rand(7, 14);
      if (B.solids.some((s) => x + w / 2 + 6 > s.x0 && x - w / 2 - 6 < s.x1 && z + d / 2 + 6 > s.z0 && z - d / 2 - 6 < s.z1)) continue;
      const y = groundH(x, z) - 0.6;
      o.position.set(x, y + h / 2, z); o.scale.set(w, h, d); o.rotation.set(0, 0, 0); o.updateMatrix(); walls.setMatrixAt(k, o.matrix);
      o.position.set(x, y + h + 0.3, z); o.scale.set(w + 0.5, 0.6, d + 0.5); o.updateMatrix(); roofs.setMatrixAt(rk++, o.matrix);
      o.position.set(x + rand(-w / 4, w / 4), y + h + 1.1, z + rand(-d / 4, d / 4)); o.scale.set(1.6, 1, 1.6); o.updateMatrix(); roofs.setMatrixAt(rk++, o.matrix);
      B.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y1: y + h + 0.6 });
      k++;
    }
    walls.count = k; roofs.count = rk; sc.add(walls, roofs);
    // 나무
    const T = 260, trunks = new THREE.InstancedMesh(GEO.cylLo, M.wood, T), leaves = new THREE.InstancedMesh(GEO.cone, new THREE.MeshLambertMaterial({ color: 0xffffff }), T * 2);
    leaves.castShadow = true; trunks.castShadow = true;
    const lc = LOOK.leaves.map((c) => GFX.lin(c));
    k = 0; let lk = 0;
    for (let i = 0; i < 2000 && k < T; i++) {
      const x = rand(MINX - 60, LANDX - 6), z = rand(MINZ - 40, MAXZ + 40);
      if (Math.abs(z) < 22 && x > HQX0 - 30 && x < HQX1 + 30) continue;
      if (Math.min(Math.hypot(x - HQX0, z), Math.hypot(x - HQX1, z)) < 30) continue;
      if (B.solids.some((s) => x > s.x0 - 3 && x < s.x1 + 3 && z > s.z0 - 3 && z < s.z1 + 3)) continue;
      const y = groundH(x, z), s = rand(0.8, 1.5);
      o.position.set(x, y + 1.2 * s, z); o.scale.set(0.3 * s, 2.4 * s, 0.3 * s); o.updateMatrix(); trunks.setMatrixAt(k, o.matrix);
      o.position.set(x, y + 3.6 * s, z); o.scale.set(2.3 * s, 3.6 * s, 2.3 * s); o.updateMatrix(); leaves.setMatrixAt(lk, o.matrix); leaves.setColorAt(lk++, lc[k % 5]);
      o.position.set(x, y + 5.4 * s, z); o.scale.set(1.6 * s, 2.8 * s, 1.6 * s); o.updateMatrix(); leaves.setMatrixAt(lk, o.matrix); leaves.setColorAt(lk++, lc[(k + 2) % 5]);
      k++;
    }
    trunks.count = k; leaves.count = lk; sc.add(trunks, leaves);
    // 바위
    const rocks = new THREE.InstancedMesh(GEO.dode, L(0x8a857c), 70); rocks.castShadow = rocks.receiveShadow = true;
    for (let i = 0; i < 70; i++) { let x, z; do { x = rand(MINX - 40, LANDX); z = rand(MINZ - 30, MAXZ + 30); } while (Math.abs(z) < 20); const s = rand(0.6, 2.6); o.position.set(x, groundH(x, z) + s * 0.3, z); o.scale.set(s, s * 0.7, s * rand(0.8, 1.3)); o.rotation.set(rand(0, 3), rand(0, 3), 0); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix); }
    sc.add(rocks);
    // 먼 산
    const mt = L(0x6f7c6a), snow = L(0xf1f4f8);
    for (let i = 0; i < 16; i++) { const x = MINX - rand(160, 380), z = rand(-800, 800), h = rand(90, 200); cone(mt, rand(90, 150), h, x, h / 2 - 5, z, sc); cone(snow, h * 0.22, h * 0.24, x, h - h * 0.12 - 5, z, sc); }
    for (let i = 0; i < 10; i++) { const z = (i % 2 ? 1 : -1) * rand(330, 650), x = rand(MINX - 100, SEA - 40), h = rand(50, 110); cone(mt, rand(60, 100), h, x, h / 2, z, sc); }
    // 구름
    const ct = GFX.cloud();
    for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.8, depthWrite: false })); s.position.set(rand(-700, 900), rand(170, 260), rand(-700, 700)); const sc2 = rand(160, 300); s.scale.set(sc2, sc2 / 2, 1); sc.add(s); B.clouds.push(s); }
    // 효과
    B.parts = new GFX.Particles(sc, 3500, false);
    B.fire = new GFX.Particles(sc, 3000, true);
    B.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb060, 0, 40, 2); sc.add(l); return { l, t: 0, max: 0, dur: 1 }; });
    const tg = new THREE.BufferGeometry();
    B.trPos = new Float32Array(600 * 6);
    tg.setAttribute("position", new THREE.BufferAttribute(B.trPos, 3));
    B.trGeo = tg;
    B.trLines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
    B.trLines.frustumCulled = false; sc.add(B.trLines);
    B.extra.push(tg);
    // 작은 지도 바탕
    B.mapImg = document.createElement("canvas"); B.mapImg.width = 440; B.mapImg.height = 230;
    const g = B.mapImg.getContext("2d"), sx = 440 / (MAXX - MINX), sz = 230 / (MAXZ - MINZ);
    for (let y = 0; y < 230; y += 2) for (let x = 0; x < 440; x += 2) {
      const wx = MINX + x / sx, wz = MINZ + y / sz, h = groundH(wx, wz);
      g.fillStyle = h < 0 ? "#1d5f95" : wx > SEA - 34 ? "#cdb98a" : Math.abs(wz) < 7 && wx > HQX0 && wx < HQX1 ? "#8d7a5a" : h > 8 ? "#7c8a6a" : LOOK.mapLand;
      g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = "#c9c2b3";
    for (const s of B.solids) g.fillRect((s.x0 - MINX) * sx, (s.z0 - MINZ) * sz, (s.x1 - s.x0) * sx, (s.z1 - s.z0) * sz);
  }

  // ───────────── 시작 ─────────────
  function start(cfg, onEnd) {
    init();
    $("#loading").classList.add("on");
    setTimeout(() => build(cfg, onEnd), 40);
  }
  function build(cfg, onEnd) {
    const mkT = (c, k) => new THREE.MeshLambertMaterial({ color: GFX.lin(c).multiplyScalar(k) });
    B = {
      cfg, onEnd, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.2, 4000),
      ents: [], proj: [], fx: [], tracers: [], extra: [], log: [], solids: [], clouds: [], craters: [], debris: [], nums: [],
      TM: [mkT(cfg.me.color, 1), mkT(cfg.enemy.color, 1)], TD: [mkT(cfg.me.color, 0.55), mkT(cfg.enemy.color, 0.55)],
      yaw: HALF, pitch: -0.05, time: 0, kills: 0, myKills: 0, lost: 0, musou: 30, kick: 0,
      allyPool: Math.max(0, cfg.me.soldiers), enemyPool: Math.max(0, cfg.enemy.soldiers), spawnT: 0, hudT: 0,
      nukes: cfg.me.nukes.slice(), usedNukes: [], nukeT: 0, paused: true, over: false, locked: false, noLock: false,
      parts3: {}, SM: [new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshLambertMaterial({ vertexColors: true })],
      ammo: 0, reloadT: 0, fireCd: 0, glCd: 0, hurtT: 0, shake: 0, zoom: false, camPos: new V3(), bigMap: false,
    };
    buildWorld();
    B.gun = gunStats(cfg.me.heroGun, cfg.me.eq);
    B.ammo = B.gun.mag;
    if (B.gun.thermal) { B.TM[1].emissive = GFX.lin(0x882222); B.SM[1].emissive = GFX.lin(0x882222); }
    B.extra.push(...B.SM);
    B.myHQ = hq(0, HQX0);
    B.enHQ = hq(1, HQX1);
    B.hero = soldier(0, MINX + 75, 0, cfg.me.heroGun, "hero");
    B.ctrl = B.hero;
    B.boss = soldier(1, 186, rand(-20, 20), cfg.enemy.heroGun, "boss");
    let k = { tank: 0, jet: 0, ship: 0 };
    for (const id of cfg.me.veh) {
      const v = VEHI[id]; if (!v) continue;
      const i = k[v.type]++;
      if (v.type === "tank") tank(0, v, MINX + 92, -42 + i * 16);
      if (v.type === "jet") jet(0, v, MINX + 20, -60 + i * 25);
      if (v.type === "ship") ship(0, v, SEA + 45 + i * 30, -150 + i * 22);
    }
    k = { tank: 0, jet: 0, ship: 0 };
    for (const id of cfg.enemy.veh) {
      const v = VEHI[id]; if (!v) continue;
      const i = k[v.type]++;
      if (v.type === "tank") tank(1, v, 160, -50 + i * 18);
      if (v.type === "jet") jet(1, v, 420, -60 + i * 25);
      if (v.type === "ship") ship(1, v, SEA + 160 + i * 32, 150 - i * 22);
    }
    for (let i = 0; i < 12 && B.allyPool > 0; i++) { B.allyPool--; soldier(0, MINX + rand(60, 110), rand(-60, 60), cfg.me.armyGun); }
    for (let i = 0; i < 25 && B.enemyPool > 0; i++) { B.enemyPool--; soldier(1, rand(120, 180), rand(-90, 90), cfg.enemy.armyGun); }
    $("#hName").textContent = cfg.me.name + "  vs  " + cfg.enemy.name;
    $("#center").textContent = "";
    $("#loading").classList.remove("on");
    $("#pause").classList.add("on");
    $("#pause").firstElementChild.textContent = "⚔️ 전투 시작!";
    addLog(`${cfg.enemy.name}의 대장과 군대가 몰려와요!`);
    updateCamera(1);
    B.last = performance.now();
    loop();
  }

  // ───────────── 조작 ─────────────
  function look(dx, dy) {
    const s = B.zoom && B.ctrl === B.hero ? 0.0024 / Math.max(1, B.gun.zoom * 0.6) : 0.0024;
    const c = B.ctrl;
    if (c.kind === "jet") { c.yaw -= dx * 0.003; c.pitch = clamp(c.pitch - dy * 0.003, -1.2, 1.2); c.roll = clamp(c.roll - dx * 0.02, -1, 1); return; }
    B.yaw -= dx * s; B.pitch = clamp(B.pitch - dy * s, -1.2, 0.9);
  }
  function onKey(e) {
    if (B.over) return;
    if (e.code === "KeyM") { toggleBigMap(true); return; }
    if (e.code === "Escape" && B.noLock) { pause(); return; }
    if (B.paused) return;
    if (e.code === "KeyR" && B.ctrl === B.hero) reload();
    if (e.code === "KeyQ") musou();
    if (e.code === "KeyN") launchNuke();
    if (e.code === "KeyT") delegate();
    if (e.code === "KeyE") toggleVehicle();
    if (e.code === "Digit1") board(null);
    if (e.code === "Digit2") board("tank");
    if (e.code === "Digit3") board("jet");
    if (e.code === "Digit4") board("ship");
  }
  function board(type) {
    if (!type) { if (B.ctrl !== B.hero) exitVehicle(); return; }
    const v = B.ents.find((e) => e.alive && e.team === 0 && e.kind === type && e !== B.ctrl);
    if (!v) { addLog(`데려온 ${VTYPE[type]}가 없어요`); return; }
    if (B.ctrl !== B.hero) exitVehicle();
    enter(v);
  }
  function enter(v) {
    B.ctrl = v; v.piloted = true; B.hero.g.visible = false; B.zoom = false; B.right = false;
    if (v.kind !== "jet") B.yaw = v.yaw;
    addLog(`${v.v.name}에 탔어요!`); SFX.play("click");
  }
  function exitVehicle() {
    const v = B.ctrl; if (v === B.hero) return;
    v.piloted = false; B.ctrl = B.hero; B.hero.g.visible = true;
    SFX.stopEngine();
    const p = v.g.position;
    let x = p.x, z = p.z;
    if (v.kind === "ship" || x > LANDX) x = LANDX - 4;
    x = clamp(x, MINX + 5, LANDX); z = clamp(z, MINZ, MAXZ);
    B.hero.g.position.set(x, groundH(x, z), z);
    if (v.kind === "jet") { B.yaw = v.yaw; B.pitch = -0.1; }
    addLog("걸어서 싸워요");
  }
  function toggleVehicle() {
    if (B.ctrl !== B.hero) { exitVehicle(); return; }
    const hp = B.hero.g.position;
    let best = null, bd = 18 * 18;
    for (const e of B.ents) if (e.alive && e.team === 0 && (e.kind === "tank" || e.kind === "ship" || e.kind === "jet")) { const d = e.g.position.distanceToSquared(hp); if (d < bd) { bd = d; best = e; } }
    if (best) enter(best); else addLog("가까이에 탈 것이 없어요 (2·3·4 키로 바로 탈 수 있어요)");
  }
  function reload() { if (B.reloadT > 0 || B.ammo === B.gun.mag) return; B.reloadT = B.gun.reload; SFX.play("reload"); }

  // ───────────── 조준 ─────────────
  function center(e, out) { return out.copy(e.g.position).setY(e.g.position.y + e.cy); }
  function segPoint(e, ref, out) {
    center(e, out);
    if (!e.len) return out;
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    const t = clamp((ref.x - out.x) * fx + (ref.z - out.z) * fz, -e.len, e.len);
    out.x += fx * t; out.z += fz * t;
    return out;
  }
  function rayBox(o, d, s) {
    let tmin = 0, tmax = 1e9;
    const ax = [[o.x, d.x, s.x0, s.x1], [o.y, d.y, -5, s.y1], [o.z, d.z, s.z0, s.z1]];
    for (let i = 0; i < 3; i++) {
      const [oo, dd, a, b] = ax[i];
      if (Math.abs(dd) < 1e-8) { if (oo < a || oo > b) return 1e9; continue; }
      let ta = (a - oo) / dd, tb = (b - oo) / dd; if (ta > tb) { const q = ta; ta = tb; tb = q; }
      tmin = Math.max(tmin, ta); tmax = Math.min(tmax, tb); if (tmin > tmax) return 1e9;
    }
    return tmin;
  }
  function rayGround(o, d, maxT) {
    let t = 0, step = 1;
    if (o.y < surfH(o.x, o.z)) return 0;
    while (t < maxT) {
      const nt = Math.min(maxT, t + step);
      const x = o.x + d.x * nt, y = o.y + d.y * nt, z = o.z + d.z * nt;
      if (y < surfH(x, z)) {
        let a = t, b = nt;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m < surfH(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return (a + b) / 2;
      }
      t = nt; step = 1 + t * 0.02;
      if (y > 60 && d.y > 0) break;
    }
    return 1e9;
  }
  function rayHit(o, d, maxT, team) {
    let best = null, bt = maxT;
    for (const e of B.ents) {
      if (!e.alive || e.team === team) continue;
      center(e, t1);
      const tp = Math.max(0, (t1.x - o.x) * d.x + (t1.y - o.y) * d.y + (t1.z - o.z) * d.z);
      t2.copy(d).multiplyScalar(tp).add(o);
      segPoint(e, t2, t1);
      const ox = t1.x - o.x, oy = t1.y - o.y, oz = t1.z - o.z;
      const tca = ox * d.x + oy * d.y + oz * d.z; if (tca < 0) continue;
      const d2 = ox * ox + oy * oy + oz * oz - tca * tca, r2 = e.r * e.r;
      if (d2 > r2) continue;
      const t = tca - Math.sqrt(r2 - d2);
      if (t < bt) { bt = t; best = e; }
    }
    let surface = null;
    for (const s of B.solids) { const t = rayBox(o, d, s); if (t < bt) { bt = t; best = null; surface = "wall"; } }
    const tg = rayGround(o, d, bt); if (tg < bt) { bt = tg; best = null; surface = o.x + d.x * tg > LANDX + 10 ? "water" : "dirt"; }
    return { e: best, t: bt, surface };
  }
  function aimRay(o, d) {
    const c = B.ctrl;
    if (c.kind === "jet") { o.copy(c.g.position); d.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)); return; }
    o.copy(B.cam.position); B.cam.getWorldDirection(d);
  }
  function aimPoint(maxT) {
    const o = new V3(), d = new V3(); aimRay(o, d);
    const h = rayHit(o, d, maxT, 0);
    return { p: o.clone().add(d.clone().multiplyScalar(Math.min(h.t, maxT))), e: h.e, o, d };
  }

  // ───────────── 피해 ─────────────
  function damage(t, dmg, type, src) {
    if (!t.alive) return;
    let f = 1;
    if (type === "bullet") f = { tank: 0.08, ship: 0.05, jet: 0.35, hq: 0.15 }[t.kind] || 1;
    if (t.kind === "hero") {
      f *= type === "bullet" ? 0.09 : 0.25; B.hurtT = 0;
      $("#dmg").style.opacity = 0.8; clearTimeout(damage.t); damage.t = setTimeout(() => B && ($("#dmg").style.opacity = 0), 140);
      if (src && src.g) hurtDir(src.g.position);
    }
    const amt = dmg * f;
    t.hp -= amt;
    if (src && t.team === 1 && isMine(src)) { flashHit(); if (amt >= 1) numPop(t, amt); }
    if (t.hp <= 0) kill(t, src);
  }
  const isMine = (src) => src === B.ctrl || src === B.hero || src === "me";
  function kill(t, src) {
    t.alive = false;
    if (t.kind === "sol" || t.kind === "hero" || t.kind === "boss") { t.dead = 6; t.fall = 0; t.fallDir = Math.random() < 0.5 ? -1 : 1; }
    else {
      explode(center(t, new V3()), t.kind === "hq" ? 24 : t.kind === "ship" ? 18 : 11, 0, t.team, null, true);
      if (t.kind === "jet") { t.crash = true; t.dead = 6; } else { t.wreck = 30; blacken(t.g); }
    }
    if (t.team === 1) {
      B.kills++;
      if (isMine(src)) { B.myKills++; B.musou = Math.min(100, B.musou + (t.kind === "sol" ? 4 : 20)); SFX.play("kill", 0.7); killMark(); }
      const by = isMine(src) ? "👑 " + B.cfg.me.name : src && src.v ? "🛡️ " + src.v.name : "🪖 아군";
      if (t.kind === "boss") { addLog("적 대장을 쓰러뜨렸어요! 💪"); feed(by, "적 대장"); }
      else if (t.kind !== "sol") { addLog(t.kind === "hq" ? "적 본부를 무너뜨렸어요!" : `적 ${VTYPE[t.kind]} ${t.v.name} 격파!`); feed(by, t.kind === "hq" ? "적 본부" : t.v.name); }
      else if (isMine(src)) feed(by, "적 병사");
    } else {
      if (t.kind === "sol") B.lost++;
      if (t.kind !== "sol" && t.kind !== "hero" && t.kind !== "hq") { addLog(`우리 ${VTYPE[t.kind]} ${t.v.name}이(가) 부서졌어요`); feed("💥 " + B.cfg.enemy.name, t.v.name, true); }
      if (t === B.ctrl && t !== B.hero) { exitVehicle(); addLog("탈출했어요!"); }
    }
    if (t === B.hero) end(false, "대장이 쓰러졌어요");
    else if (t === B.myHQ) end(false, "우리 본부가 무너졌어요");
    else if (t === B.enHQ) end(true, "적 본부를 무너뜨렸어요!");
  }
  function blacken(g) { g.traverse((o) => { if (o.isMesh && o.material !== M.glow && !Array.isArray(o.material)) o.material = M.burnt; }); }

  // ───────────── 효과 ─────────────
  function tracer(a, b, life) { if (B.tracers.length < 600) B.tracers.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, life: life || 0.05 }); }
  function flashLight(p, power, dur) {
    const L0 = B.lights.reduce((a, b) => (a.t < b.t ? a : b));
    L0.l.position.copy(p); L0.t = dur; L0.max = power; L0.dur = dur; L0.l.intensity = power;
  }
  function muzzleFX(p, d, big) {
    const f = B.fire, n = big ? 8 : 3;
    for (let i = 0; i < n; i++) { const s = Math.random(); f.emit({ x: p.x + d.x * s * 0.4, y: p.y + d.y * s * 0.4, z: p.z + d.z * s * 0.4, vx: d.x * 6, vy: d.y * 6, vz: d.z * 6, life: 0.05, size: (big ? 2.4 : 0.5) * (1 - s * 0.5), size1: 0.1, color: [1, 0.85, 0.5], a: 1 }); }
    if (big) for (let i = 0; i < 6; i++) B.parts.emit({ x: p.x, y: p.y, z: p.z, vx: d.x * 8 + rand(-1, 1), vy: d.y * 8 + rand(0, 1.5), vz: d.z * 8 + rand(-1, 1), drag: 2.5, life: 1.6, size: 1.5, size1: 5, color: [0.7, 0.68, 0.64], a: 0.5 });
  }
  function impact(p, kind) {
    if (kind === "water") { for (let i = 0; i < 5; i++) B.parts.emit({ x: p.x, y: 0.2, z: p.z, vx: rand(-1, 1), vy: rand(2, 5), vz: rand(-1, 1), grav: 9, life: 0.7, size: 0.5, size1: 1.2, color: [0.95, 0.97, 1], a: 0.8 }); return; }
    if (kind === "metal") { for (let i = 0; i < 5; i++) B.fire.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-5, 5), vy: rand(1, 6), vz: rand(-5, 5), grav: 15, life: 0.35, size: 0.25, color: [1, 0.8, 0.4], a: 1 }); return; }
    const c = kind === "wall" ? [0.75, 0.72, 0.66] : [0.55, 0.45, 0.32];
    for (let i = 0; i < 4; i++) B.parts.emit({ x: p.x, y: p.y + 0.1, z: p.z, vx: rand(-1.5, 1.5), vy: rand(1, 3), vz: rand(-1.5, 1.5), grav: 4, drag: 1.5, life: 0.8, size: 0.4, size1: 1.3, color: c, a: 0.75 });
  }
  function crater(p, s) {
    if (p.x > LANDX + 4) return;
    let c = B.craters.length >= 40 ? B.craters.shift() : null;
    if (!c) { c = new THREE.Mesh(GEO.circle, M.crater); c.rotation.x = -HALF; B.scene.add(c); }
    c.position.set(p.x, groundH(p.x, p.z) + 0.06, p.z); c.scale.setScalar(s); c.rotation.z = Math.random() * 6;
    B.craters.push(c);
  }
  function explode(p, size, dmg, team, src, visualOnly) {
    const cd = B.cam.position.distanceTo(p);
    const wet = p.x > LANDX + 8 && p.y < 3;
    const n = Math.min(40, 10 + size * 2);
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), u = rand(-0.2, 1), sp = rand(0.3, 1) * size * 1.4, q = Math.sqrt(1 - u * u);
      B.fire.emit({ x: p.x, y: p.y + 0.5, z: p.z, vx: Math.cos(a) * sp * q, vy: u * sp + 2, vz: Math.sin(a) * sp * q, drag: 3, life: rand(0.35, 0.8), size: size * 0.45, size1: size * 0.9, color: [1, 0.85, 0.45], color1: [0.85, 0.25, 0.05], a: 1, a1: 0 });
    }
    for (let i = 0; i < n * 0.6; i++) B.parts.emit({ x: p.x + rand(-1, 1) * size * 0.3, y: p.y + rand(0, 1) * size * 0.3, z: p.z + rand(-1, 1) * size * 0.3, vx: rand(-2, 2), vy: rand(2, 6), vz: rand(-2, 2), drag: 0.6, life: rand(2.5, 5), size: size * 0.5, size1: size * 1.8, color: wet ? [0.95, 0.97, 1] : [0.22, 0.2, 0.19], color1: wet ? [0.9, 0.93, 0.96] : [0.45, 0.43, 0.41], a: 0.7, a1: 0 });
    for (let i = 0; i < 12; i++) B.fire.emit({ x: p.x, y: p.y + 0.5, z: p.z, vx: rand(-14, 14), vy: rand(4, 18), vz: rand(-14, 14), grav: 20, life: rand(0.5, 1.2), size: 0.3, color: [1, 0.75, 0.35], a: 1 });
    if (wet) for (let i = 0; i < 20; i++) B.parts.emit({ x: p.x + rand(-2, 2), y: 0.5, z: p.z + rand(-2, 2), vx: rand(-2, 2), vy: (rand(8, 18) * size) / 10, vz: rand(-2, 2), grav: 14, life: 1.6, size: 1.5, size1: 3, color: [0.95, 0.98, 1], a: 0.85 });
    if (cd < 250) for (let i = 0; i < Math.min(8, size); i++) {
      let d = B.debris.length >= 50 ? B.debris.shift() : null;
      if (!d) { d = { m: new THREE.Mesh(GEO.box, M.debris) }; d.m.castShadow = true; B.scene.add(d.m); }
      d.m.visible = true; d.m.position.copy(p); d.m.scale.set(rand(0.2, 0.7), rand(0.2, 0.5), rand(0.2, 0.7));
      d.v = new V3(rand(-10, 10), rand(6, 18), rand(-10, 10)); d.spin = new V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)); d.life = 4;
      B.debris.push(d);
    }
    if (B.fx.length < 30) {
      const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -HALF; ring.position.copy(p).setY(surfH(p.x, p.z) + 0.3); B.scene.add(ring);
      B.fx.push({ m: ring, t: 0, dur: 0.45, size: size * 1.6, ring: true });
    }
    if (p.y - surfH(p.x, p.z) < 3) crater(p, size * 0.45);
    flashLight(t4.copy(p).setY(p.y + 2), size * 3, 0.25);
    SFX.play(size > 20 ? "bigboom" : "boom", clamp(1 - cd / 400, 0, 1) * (size > 8 ? 1 : 0.7));
    if (cd < 80) B.shake = Math.max(B.shake, (1 - cd / 80) * Math.min(1, size / 10));
    if (visualOnly || !dmg) return;
    for (const e of B.ents) {
      if (!e.alive || e.team === team) continue;
      if (e === B.hero && B.ctrl !== B.hero) continue;
      segPoint(e, p, t3);
      const d = t3.distanceTo(p) - e.r;
      if (d < size) damage(e, dmg * (1 - (Math.max(0, d) / size) * 0.6), "boom", src);
    }
  }
  const PMAT = {};
  function projMat(c) { return PMAT[c] || (PMAT[c] = new THREE.MeshBasicMaterial({ color: c })); }
  function shoot(from, to, opt) {
    const m = new THREE.Mesh(opt.model === "missile" ? GEO.cylLo : GEO.sphLo, projMat(opt.color || 0xffcc55));
    const s = opt.size || 0.35;
    if (opt.model === "missile") m.scale.set(s * 0.45, s * 5, s * 0.45); else m.scale.set(s, s, s);
    m.position.copy(from); B.scene.add(m);
    const vel = to.clone().sub(from).normalize().multiplyScalar(opt.speed || 120);
    if (opt.arc) {
      const dist = Math.hypot(to.x - from.x, to.z - from.z), T = Math.max(0.3, dist / (opt.speed || 120));
      vel.set((to.x - from.x) / T, (to.y - from.y) / T + 0.5 * 30 * T, (to.z - from.z) / T);
    }
    B.proj.push({ m, vel, grav: opt.arc ? 30 : opt.grav || 0, dmg: opt.dmg, splash: opt.splash || 5, team: opt.team, src: opt.src, life: opt.life || 6, homing: opt.homing || null, trail: opt.trail, missile: opt.model === "missile" });
  }

  // ───────────── 내 공격 ─────────────
  function heroMuzzle(out) {
    const gm = B.hero.m.gun; gm.updateWorldMatrix(true, false);
    return gm.localToWorld(out.set(0, 0.02, gm.userData.muzzleZ));
  }
  function fireSound(g) {
    if (g.silent) return SFX.play("silenced");
    const c = GUN[B.cfg.me.heroGun].cat;
    SFX.play(c === "pistol" ? "pistol" : c === "smg" ? "smg" : c === "sg" ? "shotgun" : c === "sr" || c === "dmr" ? "sniper" : c === "ln" ? "rocket" : "rifle", 0.9);
  }
  function heroFire(dt) {
    const g = B.gun;
    B.fireCd -= dt; B.glCd -= dt;
    if (B.reloadT > 0) { B.reloadT -= dt; if (B.reloadT <= 0) B.ammo = g.mag; return; }
    if (!B.mouse || B.fireCd > 0) return;
    if (B.ammo <= 0) { reload(); return; }
    B.fireCd = 60 / g.rpm; B.ammo--;
    const mz = heroMuzzle(new V3());
    const o = new V3(), d0 = new V3(); aimRay(o, d0);
    muzzleFX(mz, d0, false); if (!g.silent) flashLight(mz, 2.5, 0.05);
    fireSound(g);
    B.kick += Math.min(0.05, g.spread * 1.2 + (GUN[B.cfg.me.heroGun].cat === "sr" ? 0.04 : 0.004)) * (B.zoom ? 0.6 : 1);
    B.hero.m.gun.position.z = B.hero.m.gun.userData.rest - 0.06;
    if (g.explosive) {
      const a = aimPoint(g.range * 2);
      const homing = g.homing ? bestTarget(a.o, a.d, 0.5, 600, (e) => e.kind !== "sol") : null;
      shoot(mz, a.p, { speed: 90, dmg: g.dmg, splash: B.cfg.me.heroGun === "m32" ? 6 : 8, team: 0, src: "me", homing, size: 0.4, color: 0xe0e0e0, life: 7, trail: true, model: "missile" });
      muzzleFX(mz, d0, true);
    } else {
      const spread = g.spread * (B.zoom ? 0.45 : 1) * (keys.ShiftLeft ? 1.5 : 1);
      for (let i = 0; i < g.pellets; i++) {
        const d = d0.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
        const h = rayHit(o, d, g.range * 1.2, 0);
        const end = o.clone().add(d.multiplyScalar(h.t));
        if (h.e) { damage(h.e, g.dmg * (h.t > g.range ? 0.5 : 1) * 1.4, "bullet", "me"); impact(end, h.e.kind === "sol" || h.e.kind === "boss" ? "dirt" : "metal"); }
        else if (h.surface) impact(end, h.surface);
        if (i < 3) tracer(mz, end, 0.045);
      }
    }
    if (B.ammo <= 0) reload();
  }
  function grenade() {
    if (!B.gun.gl || B.glCd > 0 || B.ctrl !== B.hero) return;
    B.glCd = 1.4;
    const a = aimPoint(150);
    shoot(heroMuzzle(new V3()), a.p, { speed: 60, arc: true, dmg: 220, splash: 7, team: 0, src: "me", size: 0.22, color: 0x556b2f });
    SFX.play("pistol", 0.5);
  }
  function bestTarget(o, d, cone, maxD, filter) {
    let best = null, bs = -1;
    for (const e of B.ents) {
      if (!e.alive || e.team === 0 || (filter && !filter(e))) continue;
      center(e, t1).sub(o); const dist = t1.length(); if (dist > maxD) continue;
      const c = t1.dot(d) / dist; if (c < Math.cos(cone)) continue;
      if (c > bs) { bs = c; best = e; }
    }
    return best;
  }
  function vehicleFire(dt) {
    const v = B.ctrl;
    v.cd -= dt; v.mcd = (v.mcd || 0) - dt; v.bcd = (v.bcd || 0) - dt;
    if (v.kind === "tank" && B.mouse && v.cd <= 0) {
      v.cd = 1.6;
      const a = aimPoint(700);
      v.g.updateWorldMatrix(true, true);
      const from = v.m.barrel.localToWorld(new V3(0, 0, v.g.userData.barrelLen + 0.3));
      const dir = a.p.clone().sub(from).normalize();
      shoot(from, a.p, { speed: 170, dmg: v.dmg * 1.6, splash: 8, team: 0, src: v, size: 0.3, color: 0xffe0a0, trail: true });
      muzzleFX(from, dir, true); flashLight(from, 8, 0.12); SFX.play("cannon"); B.shake = Math.max(B.shake, 0.25);
      v.m.barrel.position.z = -0.6;
      for (let i = 0; i < 10; i++) B.parts.emit({ x: v.g.position.x + rand(-3, 3), y: v.g.position.y + 0.5, z: v.g.position.z + rand(-3, 3), vx: rand(-4, 4), vy: rand(0.5, 2), vz: rand(-4, 4), drag: 2, life: 1.5, size: 1.5, size1: 4, color: [0.7, 0.62, 0.5], a: 0.5 });
    }
    if (v.kind === "ship") {
      if (B.mouse && v.cd <= 0) {
        v.cd = 1.2; const a = aimPoint(900);
        const from = v.g.position.clone().add(new V3(Math.sin(v.yaw) * v.len * 0.7, 6, Math.cos(v.yaw) * v.len * 0.7));
        shoot(from, a.p, { speed: 200, dmg: v.dmg * 1.6, splash: 11, team: 0, src: v, size: 0.45, trail: true });
        muzzleFX(from, a.p.clone().sub(from).normalize(), true); SFX.play("cannon");
      }
      if (B.right && v.mcd <= 0) {
        v.mcd = 2.5; const a = aimPoint(900);
        const tgt = bestTarget(a.o, a.d, 0.6, 900);
        shoot(v.g.position.clone().setY(9), a.p, { speed: 110, dmg: v.dmg * 2, splash: 12, team: 0, src: v, homing: tgt, size: 0.5, color: 0xf0f0f0, life: 9, trail: true, model: "missile" });
        SFX.play("rocket");
      }
    }
    if (v.kind === "jet") {
      const o = new V3(), d = new V3(); aimRay(o, d);
      if (B.mouse && v.cd <= 0) {
        v.cd = 0.07;
        const dd = d.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.012)).normalize();
        const st = o.clone().add(d.clone().multiplyScalar(7));
        const h = rayHit(st, dd, 600, 0);
        const end = st.clone().add(dd.multiplyScalar(h.t));
        if (h.e) { damage(h.e, v.dmg * 0.35, h.e.kind === "jet" ? "boom" : "bullet", v); impact(end, "metal"); } else if (h.surface) impact(end, h.surface);
        tracer(st, end, 0.05); SFX.play("gun", 0.6);
      }
      if (B.right && v.mcd <= 0) {
        v.mcd = 0.9;
        const tgt = bestTarget(o, d, 0.35, 700);
        shoot(o.clone().add(d.clone().multiplyScalar(8)).add(new V3(0, -1.5, 0)), o.clone().add(d.clone().multiplyScalar(300)), { speed: 150, dmg: v.dmg * 2, splash: 9, team: 0, src: v, homing: tgt, size: 0.4, color: 0xf0f0f0, life: 6, trail: true, model: "missile" });
        SFX.play("rocket");
      }
      if (keys.Space && v.bcd <= 0) {
        v.bcd = 0.5;
        const m = new THREE.Mesh(GEO.sphLo, projMat(0x3a3a3a)); m.scale.set(0.5, 0.5, 1.3);
        m.position.copy(v.g.position); m.position.y -= 2; B.scene.add(m);
        B.proj.push({ m, vel: d.clone().multiplyScalar(v.spd * v.thr * 0.8), grav: 20, dmg: v.dmg * 2.5, splash: 15, team: 0, src: v, life: 12 });
      }
    }
  }
  function musou() {
    if (B.musou < 100) { addLog("무쌍 게이지가 아직 다 안 찼어요"); return; }
    B.musou = 0;
    const p = B.ctrl.g.position.clone(); p.y = Math.max(surfH(p.x, p.z) + 1, p.y);
    const r = B.ctrl.kind === "hero" ? 32 : 45;
    for (let k = 0; k < 2; k++) {
      const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: k ? 0xffffff : 0xffd24a, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -HALF; ring.position.copy(p).setY(surfH(p.x, p.z) + 0.5 + k); B.scene.add(ring);
      B.fx.push({ m: ring, t: -k * 0.12, dur: 0.8, size: r, ring: true });
    }
    for (let i = 0; i < 80; i++) { const a = (i / 80) * 6.28; B.fire.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * r * 1.4, vy: rand(1, 6), vz: Math.sin(a) * r * 1.4, drag: 1.2, life: 0.8, size: 2.5, size1: 0.5, color: [1, 0.9, 0.4], a: 1 }); }
    for (let i = 0; i < 30; i++) B.fire.emit({ x: p.x + rand(-1, 1), y: p.y, z: p.z + rand(-1, 1), vy: rand(10, 30), drag: 1, life: 1, size: 1.5, color: [1, 0.95, 0.6], a: 1 });
    flashLight(p, 20, 0.5);
    for (const e of B.ents) {
      if (!e.alive || e.team === 0) continue;
      const d = e.g.position.distanceTo(p);
      if (d < r + e.r) { damage(e, e.kind === "sol" ? 999 : 500, "boom", "me"); if (e.alive && e.kind === "sol") e.g.position.add(t1.copy(e.g.position).sub(p).setY(0).normalize().multiplyScalar(8)); }
    }
    addLog("무쌍 난무!! ⚡"); SFX.play("musou");
    B.shake = 0.8;
  }
  function launchNuke() {
    if (!B.nukes.length) { addLog("가져온 핵무기가 없어요"); return; }
    if (B.nukeT > 0) return;
    const id = B.nukes.shift(), n = NUKE[id];
    B.usedNukes.push(id);
    const a = aimPoint(1500);
    let p = a.p;
    if (!a.e && a.d.y >= -0.02) p = B.enHQ.g.position.clone();
    p.y = surfH(p.x, p.z);
    B.nukeT = 3; B.nukeAt = p; B.nukeKt = n.kt; B.nukeEt = !!n.et;
    addLog(`☢️ ${n.name} 발사! 3초 뒤에 떨어져요!`);
    $("#center").textContent = `☢️ ${n.name} 발사!`;
    SFX.play("alarm");
  }
  function nukeBlast() {
    const p = B.nukeAt, R0 = nukeRadius(B.nukeKt);
    $("#flash").style.transition = "none"; $("#flash").style.opacity = 1;
    setTimeout(() => { if (B) { $("#flash").style.transition = "opacity 3s"; $("#flash").style.opacity = 0; } }, 100);
    const fireball = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fireball.position.copy(p); B.scene.add(fireball);
    B.fx.push({ m: fireball, t: 0, dur: 2.6, size: R0, nuke: true });
    const stem = new THREE.Mesh(GEO.cyl, new THREE.MeshLambertMaterial({ color: GFX.lin(0x8a7a6a), transparent: true, emissive: GFX.lin(0x401800) }));
    stem.position.copy(p); B.scene.add(stem);
    const cap = new THREE.Mesh(GEO.sph, new THREE.MeshLambertMaterial({ color: GFX.lin(0xa08470), transparent: true, emissive: GFX.lin(0x662200) }));
    cap.position.copy(p); B.scene.add(cap);
    B.fx.push({ m: stem, t: 0, dur: 10, size: R0, stem: true, base: p.y }, { m: cap, t: 0, dur: 10, size: R0, cap: true, base: p.y });
    for (let i = 0; i < 400; i++) { const a = rand(0, 6.28), sp = rand(0.5, 1) * R0 * 0.9; B.parts.emit({ x: p.x, y: p.y + 2, z: p.z, vx: Math.cos(a) * sp, vy: rand(0, 4), vz: Math.sin(a) * sp, drag: 0.9, life: rand(4, 8), size: R0 * 0.12, size1: R0 * 0.25, color: [0.6, 0.52, 0.45], color1: [0.4, 0.38, 0.36], a: 0.6 }); }
    for (let i = 0; i < 200; i++) B.fire.emit({ x: p.x + rand(-5, 5), y: p.y + rand(0, R0 * 0.3), z: p.z + rand(-5, 5), vx: rand(-15, 15), vy: rand(5, 40), vz: rand(-15, 15), drag: 1, life: rand(1, 2.5), size: R0 * 0.1, size1: R0 * 0.2, color: [1, 0.8, 0.4], color1: [0.7, 0.2, 0.05], a: 1 });
    flashLight(t4.copy(p).setY(p.y + 30), 60, 2);
    let n = 0;
    for (const e of B.ents) {
      if (!e.alive || e.team === 0) continue;
      const d = Math.hypot(e.g.position.x - p.x, e.g.position.z - p.z);
      // 영원의 핵폭탄은 어디에 있든 모두 없애요
      if (B.nukeEt || d < R0 + e.r) { damage(e, 1e7, "boom", "me"); n++; }
    }
    const pool = Math.min(B.enemyPool, Math.round(B.enemyPool * (B.nukeEt ? 1 : Math.min(1, R0 / 250))));
    B.enemyPool -= pool; B.kills += pool;
    addLog(`☢️ 핵폭발! 적 ${n + pool}명/대를 없앴어요`);
    $("#center").textContent = "";
    B.shake = 2; SFX.play("bigboom", 1.2);
  }

  // ───────────── 인공지능 ─────────────
  function nearest(e, maxD, ok) {
    let best = null, bd = maxD * maxD;
    const p = e.g.position;
    for (const o of B.ents) {
      if (!o.alive || o.team === e.team || (ok && !ok(o))) continue;
      if (o === B.hero && B.ctrl !== B.hero) continue;
      const d = o.g.position.distanceToSquared(p);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  const groundT = (o) => o.kind !== "jet" && o.kind !== "ship";
  function moveTo(e, x, z, spd, dt) {
    const p = e.g.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.5) return 0;
    p.x += (dx / d) * spd * dt; p.z += (dz / d) * spd * dt;
    e.yaw += clamp(angDiff(e.yaw, Math.atan2(dx, dz)), -8 * dt, 8 * dt);
    return spd;
  }
  function pushOut(p, r) {
    for (const s of B.solids) {
      if (p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) continue;
      const dl = p.x - (s.x0 - r), dr = s.x1 + r - p.x, dn = p.z - (s.z0 - r), df = s.z1 + r - p.z, m = Math.min(dl, dr, dn, df);
      if (m === dl) p.x = s.x0 - r; else if (m === dr) p.x = s.x1 + r; else if (m === dn) p.z = s.z0 - r; else p.z = s.z1 + r;
    }
  }
  function animSoldier(e, moving, dt) {
    const m = e.m;
    e.walk += dt * (moving ? moving * 1.6 : 0);
    const run = moving > 12, amp = run ? 0.85 : 0.6;
    const sw = moving ? Math.sin(e.walk) * amp : 0, k = Math.min(1, dt * 12);
    m.legL.rotation.x += (-sw - m.legL.rotation.x) * k; m.legR.rotation.x += (sw - m.legR.rotation.x) * k;
    const kl = moving ? 0.1 + Math.max(0, Math.sin(e.walk + 1.3)) * (run ? 1.3 : 0.9) : 0.06, kr = moving ? 0.1 + Math.max(0, Math.sin(e.walk + 1.3 + Math.PI)) * (run ? 1.3 : 0.9) : 0.06;
    m.shinL.rotation.x += (kl - m.shinL.rotation.x) * k; m.shinR.rotation.x += (kr - m.shinR.rotation.x) * k;
    m.hips.position.y = 1.02 + (moving ? Math.abs(Math.cos(e.walk)) * (run ? 0.07 : 0.04) - 0.03 : Math.sin(B.time * 1.8 + e.lz) * 0.006);
    m.torso.rotation.y = moving ? Math.sin(e.walk) * 0.07 : 0;
    m.body.rotation.x = moving ? (run ? 0.14 : 0.05) : 0;
    m.head.rotation.x = -m.body.rotation.x * 0.8;
    m.gun.position.z += (m.gun.userData.rest - m.gun.position.z) * Math.min(1, dt * 14);
    if (e.g.userData.cape) e.g.userData.cape.rotation.x = 0.15 + (moving ? 0.35 + Math.sin(e.walk * 2) * 0.08 : Math.sin(B.time * 2) * 0.05);
  }
  function aiSoldier(e, dt) {
    e.rt -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) { e.rt = rand(0.5, 1); e.tgt = nearest(e, 130, groundT); }
    const p = e.g.position;
    const range = Math.min(e.gun.range, e.gun.explosive ? 120 : 100);
    let moving = 0;
    if (e.tgt) {
      const tp = e.tgt.g.position, d = Math.hypot(tp.x - p.x, tp.z - p.z);
      if (d > range * 0.7) moving = moveTo(e, tp.x, tp.z, e.spd, dt); else e.yaw += clamp(angDiff(e.yaw, Math.atan2(tp.x - p.x, tp.z - p.z)), -6 * dt, 6 * dt);
      e.cd -= dt;
      if (e.cd <= 0 && d < range) {
        const from = new V3(p.x + Math.sin(e.yaw) * 0.8, p.y + 1.5, p.z + Math.cos(e.yaw) * 0.8);
        const camD = from.distanceTo(B.cam.position);
        e.m.gun.position.z = e.m.gun.userData.rest - 0.12;
        if (e.gun.explosive) {
          e.cd = rand(3.5, 5);
          shoot(from, center(e.tgt, new V3()), { speed: 70, dmg: e.gun.dmg * 0.6, splash: 6, team: e.team, src: e, size: 0.35, color: 0xd0d0d0, trail: true, model: "missile" });
          SFX.play("rocket", clamp(1 - camD / 200, 0, 1) * 0.6);
        } else {
          e.cd = e.kind === "boss" ? rand(0.3, 0.6) : rand(1.0, 2.0);
          const chance = (0.15 + 0.45 * (1 - d / range)) * (e.tgt === B.hero ? 0.7 : 1);
          const tc = center(e.tgt, new V3());
          if (Math.random() < chance) { damage(e.tgt, e.gun.dmg * e.gun.pellets * (e.gun.pellets > 1 ? 0.5 : 1) * (e.kind === "boss" ? 2 : 1), "bullet", e); tracer(from, tc, 0.05); }
          else { tc.add(t3.set(rand(-3, 3), rand(-1, 2), rand(-3, 3))); tracer(from, tc, 0.05); if (camD < 120) impact(tc.setY(groundH(tc.x, tc.z)), "dirt"); }
          if (camD < 150) muzzleFX(from, t3.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), false);
          SFX.play("rifle", clamp(1 - camD / 220, 0, 1) * 0.35);
        }
      }
    } else {
      const hq = e.team ? B.myHQ : B.enHQ;
      if (hq.alive) moving = moveTo(e, hq.g.position.x, e.kind === "boss" ? 0 : e.lz * 0.5, e.spd, dt);
    }
    p.x = clamp(p.x, MINX + 2, LANDX); p.z = clamp(p.z, MINZ, MAXZ);
    pushOut(p, 0.6);
    p.y = groundH(p.x, p.z);
    e.g.rotation.y = e.yaw;
    animSoldier(e, moving, dt);
  }
  function tankDust(e, dt) {
    if (Math.random() < dt * 12) { const p = e.g.position, bx = -Math.sin(e.yaw) * 3, bz = -Math.cos(e.yaw) * 3; B.parts.emit({ x: p.x + bx + rand(-1.5, 1.5), y: p.y + 0.4, z: p.z + bz + rand(-1.5, 1.5), vx: rand(-1, 1), vy: rand(0.5, 1.5), vz: rand(-1, 1), drag: 1, life: 1.8, size: 1.2, size1: 3.5, color: [0.68, 0.6, 0.48], a: 0.45 }); }
  }
  function tiltToGround(e) {
    const p = e.g.position, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    const hf = groundH(p.x + fx * 2.5, p.z + fz * 2.5), hb = groundH(p.x - fx * 2.5, p.z - fz * 2.5);
    const hl = groundH(p.x + fz * 1.6, p.z - fx * 1.6), hr = groundH(p.x - fz * 1.6, p.z + fx * 1.6);
    e.g.rotation.set(Math.atan2(hb - hf, 5), e.yaw, Math.atan2(hl - hr, 3.2), "YXZ");
    p.y = (hf + hb) / 2;
  }
  function aiTank(e, dt) {
    e.rt -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) { e.rt = rand(0.8, 1.4); e.tgt = nearest(e, 200, groundT); }
    const p = e.g.position;
    let tx, tz, d = 1e9;
    if (e.tgt) { tx = e.tgt.g.position.x; tz = e.tgt.g.position.z; d = Math.hypot(tx - p.x, tz - p.z); }
    else { const hq = e.team ? B.myHQ : B.enHQ; tx = hq.g.position.x; tz = e.lz * 0.4; }
    const want = Math.atan2(tx - p.x, tz - p.z);
    e.yaw += clamp(angDiff(e.yaw, want), -1.2 * dt, 1.2 * dt);
    if (d > 70) { p.x += Math.sin(e.yaw) * e.spd * dt; p.z += Math.cos(e.yaw) * e.spd * dt; tankDust(e, dt); }
    e.ty += clamp(angDiff(e.ty, want - e.yaw), -1.5 * dt, 1.5 * dt);
    e.cd -= dt;
    if (e.tgt && d < 200 && e.cd <= 0 && Math.abs(angDiff(e.ty, want - e.yaw)) < 0.25) {
      e.cd = rand(3, 4.5);
      e.g.updateWorldMatrix(true, true);
      const from = e.m.barrel.localToWorld(new V3(0, 0, e.g.userData.barrelLen + 0.3));
      const to = center(e.tgt, new V3()).add(t3.set(rand(-3, 3), 0, rand(-3, 3)));
      shoot(from, to, { speed: 120, dmg: e.dmg, splash: 7, team: e.team, src: e, size: 0.3, color: 0xffe0a0, trail: true });
      muzzleFX(from, to.clone().sub(from).normalize(), true);
      e.m.barrel.position.z = -0.6;
      SFX.play("cannon", clamp(1 - from.distanceTo(B.cam.position) / 350, 0, 1) * 0.8);
    }
    p.x = clamp(p.x, MINX + 4, LANDX - 3); p.z = clamp(p.z, MINZ, MAXZ);
    pushOut(p, 2.5);
  }
  function aiJet(e, dt) {
    e.rt -= dt; e.mcd -= dt; e.cd -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) {
      e.rt = rand(2, 4);
      e.tgt = nearest(e, 450, (o) => o.kind === "jet") || (Math.random() < 0.8 ? nearest(e, 600, (o) => o.kind !== "jet") : null);
    }
    const p = e.g.position;
    const want = t4;
    if (e.evade > 0) { e.evade -= dt; want.set(e.team ? 250 : -120, 110, Math.sin(B.time * 0.3 + e.r) * 150); }
    else if (e.tgt) { want.copy(e.tgt.g.position); if (e.tgt.kind !== "jet") want.y += 28; }
    else want.set((e.team ? 150 : -60) + Math.cos(B.time * 0.25 + e.lz) * 160, 90, Math.sin(B.time * 0.25 + e.lz) * 140);
    if (p.x < MINX - 50 || p.x > MAXX || Math.abs(p.z) > MAXZ + 60) want.set(0, 100, 0);
    const dx = want.x - p.x, dy = want.y - p.y, dz = want.z - p.z, hd = Math.hypot(dx, dz);
    const wy = Math.atan2(dx, dz), wp = clamp(Math.atan2(dy, hd), -0.6, 0.6);
    const dyaw = clamp(angDiff(e.yaw, wy), -1.0 * dt, 1.0 * dt);
    e.yaw += dyaw; e.pitch += clamp(wp - e.pitch, -0.8 * dt, 0.8 * dt);
    e.roll += (clamp((-dyaw / dt) * 0.8, -1, 1) - e.roll) * Math.min(1, dt * 3);
    flyJet(e, dt);
    if (e.tgt && !e.evade) {
      center(e.tgt, t1).sub(p); const dist = t1.length();
      const fwd = t2.set(Math.sin(e.yaw) * Math.cos(e.pitch), Math.sin(e.pitch), Math.cos(e.yaw) * Math.cos(e.pitch));
      const ang = t1.dot(fwd) / dist;
      if (dist < 260 && ang > 0.9) {
        if (e.mcd <= 0) { e.mcd = rand(2.5, 4); shoot(p.clone(), center(e.tgt, new V3()), { speed: 130, dmg: e.dmg * 1.6, splash: 8, team: e.team, src: e, homing: e.tgt, size: 0.4, color: 0xf0f0f0, life: 6, trail: true, model: "missile" }); SFX.play("rocket", clamp(1 - p.distanceTo(B.cam.position) / 300, 0, 1) * 0.5); }
        if (e.cd <= 0) { e.cd = 0.3; const tc = center(e.tgt, new V3()); if (Math.random() < 0.45) damage(e.tgt, e.dmg * 0.25, e.tgt.kind === "jet" ? "boom" : "bullet", e); tracer(p.clone(), tc.add(t3.set(rand(-2, 2), rand(-2, 2), rand(-2, 2))), 0.05); }
      }
      if (e.tgt.kind !== "jet" && dist < 45) e.evade = 2.5;
    }
  }
  function flyJet(e, dt) {
    const p = e.g.position, sp = e.spd * (e.thr || 1);
    p.x += Math.sin(e.yaw) * Math.cos(e.pitch) * sp * dt;
    p.y += Math.sin(e.pitch) * sp * dt;
    p.z += Math.cos(e.yaw) * Math.cos(e.pitch) * sp * dt;
    const floor = surfH(p.x, p.z) + 9;
    if (p.y < floor) { p.y = floor; if (e.pitch < 0) e.pitch *= 0.5; }
    if (p.y > 260) p.y = 260;
    e.g.rotation.set(-e.pitch, e.yaw, e.roll);
    const gl = e.g.userData.glows, thr = e.thr || 1;
    if (gl) for (const m of gl) m.scale.set(0.36 * (0.7 + thr * 0.4), 1.6 * thr * (0.8 + Math.random() * 0.4), 0.36 * (0.7 + thr * 0.4));
    if (e.g.userData.prop) e.g.userData.prop.rotation.z += dt * 40;
    if (Math.random() < dt * 30 && p.distanceToSquared(B.cam.position) < 250 * 250) {
      const bx = -Math.sin(e.yaw) * Math.cos(e.pitch) * 6, by = -Math.sin(e.pitch) * 6, bz = -Math.cos(e.yaw) * Math.cos(e.pitch) * 6;
      if (gl && gl.length) B.fire.emit({ x: p.x + bx, y: p.y + by, z: p.z + bz, life: 0.12, size: 1.2 * thr, size1: 0.2, color: [1, 0.6, 0.25], a: 0.9 });
      if (p.y > 60 || thr > 1.3) B.parts.emit({ x: p.x + bx * 1.3, y: p.y + by * 1.3, z: p.z + bz * 1.3, life: 2.5, size: 0.8, size1: 3.5, color: [1, 1, 1], a: 0.45 });
    }
  }
  function shipFx(e, dt) {
    const p = e.g.position;
    if (e.m.radar) e.m.radar.rotation.y += dt * 2;
    e.m.flag.userData.wave(B.time);
    if (Math.random() < dt * 14 && p.distanceToSquared(B.cam.position) < 400 * 400) {
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), side = Math.random() < 0.5 ? -1 : 1, k = rand(-1, 1);
      B.parts.emit({ x: p.x + fx * e.len * k + fz * side * 4, y: 0.3, z: p.z + fz * e.len * k - fx * side * 4, vx: fz * side * 1.5, vz: -fx * side * 1.5, life: 3, size: 2, size1: 6, color: [0.97, 0.98, 1], a: 0.55 });
      B.parts.emit({ x: p.x - fx * e.len * 1.1, y: 0.3, z: p.z - fz * e.len * 1.1, life: 4, size: 3, size1: 8, color: [0.97, 0.98, 1], a: 0.5 });
    }
  }
  function aiShip(e, dt) {
    const p = e.g.position;
    p.z += e.dir * e.spd * dt;
    if (p.z > 190) e.dir = -1; if (p.z < -190) e.dir = 1;
    e.yaw += clamp(angDiff(e.yaw, e.dir > 0 ? 0 : Math.PI), -0.4 * dt, 0.4 * dt);
    e.rt -= dt; e.cd -= dt; e.mcd = (e.mcd || 0) - dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) { e.rt = rand(1.5, 2.5); e.tgt = nearest(e, 480, (o) => o.kind !== "jet"); }
    if (e.tgt) for (const t of e.m.turrets) t.rotation.y += clamp(angDiff(t.rotation.y, Math.atan2(e.tgt.g.position.x - p.x, e.tgt.g.position.z - p.z) - e.yaw), -dt, dt);
    if (e.tgt && e.cd <= 0) {
      e.cd = rand(3.5, 5);
      const to = center(e.tgt, new V3()).add(t3.set(rand(-6, 6), 0, rand(-6, 6)));
      const from = p.clone().add(new V3(Math.sin(e.yaw) * e.len * 0.6, 6, Math.cos(e.yaw) * e.len * 0.6));
      shoot(from, to, { speed: 150, dmg: e.dmg, splash: 9, team: e.team, src: e, size: 0.45, trail: true });
      muzzleFX(from, to.clone().sub(from).normalize(), true);
      SFX.play("cannon", clamp(1 - from.distanceTo(B.cam.position) / 500, 0, 1) * 0.7);
    }
    if (e.mcd <= 0) {
      e.mcd = 1.2;
      const j = nearest(e, 220, (o) => o.kind === "jet");
      if (j) { tracer(p.clone().setY(8), center(j, new V3()), 0.08); if (Math.random() < 0.3) damage(j, 40, "boom", e); }
    }
  }
  function aiBoth(e, dt) {
    if (e.kind === "sol" || e.kind === "boss") aiSoldier(e, dt);
    else if (e.kind === "tank") aiTank(e, dt);
    else if (e.kind === "jet") aiJet(e, dt);
    else if (e.kind === "ship") aiShip(e, dt);
    if (e.kind === "tank") { tiltToGround(e); e.tur.rotation.y = e.ty || 0; }
    if (e.kind === "ship") { e.g.rotation.set(Math.sin(B.time * 0.8 + e.r) * 0.012, e.yaw, Math.sin(B.time * 0.6 + e.r) * 0.02, "YXZ"); e.g.position.y = e.sub ? -0.9 + Math.sin(B.time) * 0.15 : Math.sin(B.time + e.r) * 0.2; }
  }
  function vehicleFxAll(e, dt) {
    if (e.kind === "tank") e.m.barrel.position.z += (0 - e.m.barrel.position.z) * Math.min(1, dt * 5);
    if (e.kind === "ship") shipFx(e, dt);
    if (e.kind === "hq") { e.m.flag.userData.wave(B.time); e.m.dish.rotation.y += dt; }
    const hpk = e.hp / e.maxhp;
    if (e.kind !== "jet" && hpk < 0.55 && Math.random() < dt * (hpk < 0.25 ? 14 : 6)) {
      const p = e.g.position, up = e.kind === "hq" ? 13 : e.cy + 1.5;
      B.parts.emit({ x: p.x + rand(-1, 1), y: p.y + up, z: p.z + rand(-1, 1), vx: rand(-0.5, 0.5), vy: rand(2, 4), vz: rand(-0.5, 0.5), life: 3.5, size: 1.5, size1: 6, color: [0.15, 0.14, 0.13], a: 0.6 });
      if (hpk < 0.25) B.fire.emit({ x: p.x + rand(-1, 1), y: p.y + up - 0.5, z: p.z + rand(-1, 1), vy: rand(1, 3), life: 0.5, size: 1.4, size1: 0.3, color: [1, 0.55, 0.15], a: 0.9 });
    }
    if (e.kind === "jet" && hpk < 0.5 && Math.random() < dt * 20) { const p = e.g.position; B.parts.emit({ x: p.x, y: p.y, z: p.z, life: 2, size: 1, size1: 4, color: [0.2, 0.2, 0.2], a: 0.6 }); }
  }

  // ───────────── 내가 조종 ─────────────
  function controlHero(dt) {
    const e = B.hero, p = e.g.position;
    const f = t1.set(Math.sin(B.yaw), 0, Math.cos(B.yaw)), r = t2.set(-Math.cos(B.yaw), 0, Math.sin(B.yaw));
    let mx = 0, mz = 0;
    if (keys.KeyW) { mx += f.x; mz += f.z; } if (keys.KeyS) { mx -= f.x; mz -= f.z; }
    if (keys.KeyD) { mx += r.x; mz += r.z; } if (keys.KeyA) { mx -= r.x; mz -= r.z; }
    const l = Math.hypot(mx, mz);
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const spd = sprint ? 17 : 10;
    if (l) { p.x += (mx / l) * spd * dt; p.z += (mz / l) * spd * dt; }
    p.x = clamp(p.x, MINX + 2, LANDX); p.z = clamp(p.z, MINZ, MAXZ);
    pushOut(p, 0.8);
    const gh = groundH(p.x, p.z);
    e.vy = (e.vy || 0) - 30 * dt; e.jy = (e.jy || 0) + e.vy * dt;
    if (e.jy <= 0) { e.jy = 0; e.vy = 0; if (keys.Space) e.vy = 11; }
    p.y = gh + e.jy;
    e.g.rotation.y = B.yaw;
    e.m.torso.rotation.x = -B.pitch * 0.5;
    animSoldier(e, l ? spd : 0, dt);
    B.zoom = B.right;
    if (keys.KeyG) grenade();
    heroFire(dt);
    B.hurtT += dt;
    if (B.hurtT > 3) e.hp = Math.min(e.maxhp, e.hp + 12 * dt);
    if (l && !e.jy && Math.random() < dt * (sprint ? 8 : 3)) B.parts.emit({ x: p.x, y: p.y + 0.1, z: p.z, vy: 0.5, life: 0.8, size: 0.4, size1: 1.2, color: [0.6, 0.53, 0.42], a: 0.35 });
  }
  function controlVehicle(dt) {
    const v = B.ctrl, p = v.g.position;
    if (v.kind === "tank") {
      const sp = v.spd * 1.5;
      if (keys.KeyA) v.yaw += 1.3 * dt; if (keys.KeyD) v.yaw -= 1.3 * dt;
      const fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 0.6 : 0);
      p.x += Math.sin(v.yaw) * sp * fw * dt; p.z += Math.cos(v.yaw) * sp * fw * dt;
      p.x = clamp(p.x, MINX + 4, LANDX - 3); p.z = clamp(p.z, MINZ, MAXZ);
      pushOut(p, 2.5);
      tiltToGround(v);
      v.tur.rotation.y = B.yaw - v.yaw;
      v.m.barrel.parent.rotation.x = clamp(-B.pitch * 0.8, -0.35, 0.15);
      if (fw) tankDust(v, dt);
      B.zoom = B.right;
      SFX.engine("tank", 0.4 + Math.abs(fw) * 0.6);
    } else if (v.kind === "ship") {
      if (keys.KeyA) v.yaw += 0.5 * dt; if (keys.KeyD) v.yaw -= 0.5 * dt;
      const fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 0.5 : 0);
      p.x += Math.sin(v.yaw) * v.spd * 2 * fw * dt; p.z += Math.cos(v.yaw) * v.spd * 2 * fw * dt;
      p.x = clamp(p.x, SEA + 22, MAXX); p.z = clamp(p.z, MINZ - 40, MAXZ + 40);
      v.g.rotation.set(0, v.yaw, Math.sin(B.time * 0.6) * 0.02, "YXZ"); v.g.position.y = v.sub ? -0.9 : Math.sin(B.time) * 0.2;
      for (const t of v.m.turrets) t.rotation.y = B.yaw - v.yaw;
      SFX.engine("tank", 0.3 + Math.abs(fw) * 0.4);
    } else if (v.kind === "jet") {
      if (keys.KeyW) v.thr = Math.min(1.7, v.thr + dt * 0.6);
      if (keys.KeyS) v.thr = Math.max(0.45, v.thr - dt * 0.6);
      if (keys.KeyA) { v.yaw += 1.1 * dt; v.roll = Math.min(1, v.roll + dt * 2); }
      if (keys.KeyD) { v.yaw -= 1.1 * dt; v.roll = Math.max(-1, v.roll - dt * 2); }
      v.roll *= 1 - Math.min(1, dt * 2);
      flyJet(v, dt);
      const p2 = v.g.position;
      if (p2.x < MINX - 150 || p2.x > MAXX + 150 || Math.abs(p2.z) > MAXZ + 150) { v.yaw += angDiff(v.yaw, Math.atan2(-p2.x, -p2.z)) * dt * 2; if (!B.warnT || B.time - B.warnT > 3) { B.warnT = B.time; addLog("전장 밖이에요! 돌아가요"); } }
      SFX.engine("jet", 0.4 + v.thr * 0.4);
    }
    vehicleFire(dt);
  }
  function updateCamera(dt) {
    const c = B.ctrl, cam = B.cam;
    const fov = B.zoom ? (c === B.hero ? 70 / B.gun.zoom : 35) : c === B.hero && (keys.ShiftLeft || keys.ShiftRight) && keys.KeyW ? 76 : 70;
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
    B.kick *= Math.max(0, 1 - dt * 10);
    const pitch = clamp(B.pitch + B.kick, -1.2, 0.95);
    const want = new V3(), look = new V3();
    let rate;
    if (c.kind === "jet") {
      const f = t1.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
      const s = c.v.note === "폭격기" ? 2 : 1;
      want.copy(c.g.position).addScaledVector(f, -22 * s).add(t2.set(0, 6 * s, 0));
      look.copy(c.g.position).addScaledVector(f, 40);
      rate = 10;
    } else {
      const f = t1.set(Math.sin(B.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(B.yaw) * Math.cos(pitch));
      const base = t2.copy(c.g.position);
      let dist, up, side = 0;
      if (c === B.hero) { dist = B.zoom ? 1.7 : 5.4; up = B.zoom ? 2.62 : 2.75; side = 0; base.y -= (c.jy || 0) * 0.5; }
      else if (c.kind === "tank") { dist = 16; up = 6; }
      else { dist = c.len > 20 ? 75 : 52; up = 16; }
      base.y += up;
      const rx = -Math.cos(B.yaw), rz = Math.sin(B.yaw);
      want.copy(base).addScaledVector(f, -dist); want.x += rx * side; want.z += rz * side;
      if (c.kind !== "ship") {
        const dir = want.clone().sub(base), dl = dir.length(); dir.divideScalar(dl);
        let best = dl; for (const s of B.solids) { const t = rayBox(base, dir, s); if (t < best) best = Math.max(0.6, t - 0.4); }
        want.copy(base).addScaledVector(dir, best);
      }
      want.y = Math.max(want.y, surfH(want.x, want.z) + 0.7);
      look.copy(base).addScaledVector(f, 60); look.x += rx * side; look.z += rz * side;
      rate = c === B.hero ? 25 : 8;
    }
    if (dt >= 1) B.camPos.copy(want); else B.camPos.lerp(want, Math.min(1, dt * rate));
    cam.position.copy(B.camPos);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    if (B.shake > 0) { cam.position.x += rand(-1, 1) * B.shake * 0.6; cam.position.y += rand(-1, 1) * B.shake * 0.6; B.shake = Math.max(0, B.shake - dt * 1.6); }
    const fp = c.g.position;
    B.sun.position.set(fp.x - 60, fp.y + 140, fp.z + 50); B.sun.target.position.set(fp.x, fp.y, fp.z);
  }

  // ───────────── 한 프레임 ─────────────
  function loop() {
    if (!B) return;
    B.raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - B.last) / 1000); B.last = now;
    if (!B.paused || B.over) step(dt);
    updateCamera(dt);
    B.parts.update(dt, B.cam, innerHeight); B.fire.update(dt, B.cam, innerHeight);
    R.render(B.scene, B.cam);
    overlays(dt);
  }
  function step(dt) {
    B.time += dt;
    if (!B.over) {
      if (B.ctrl === B.hero) controlHero(dt);
      else { controlVehicle(dt); const cp = B.ctrl.g.position, hx = clamp(cp.x, MINX, LANDX); B.hero.g.position.set(hx, groundH(hx, cp.z), cp.z); }
      B.musou = Math.min(100, B.musou + dt * 1.2);
    }
    for (const e of B.ents) {
      if (!e.alive) { deadAnim(e, dt); continue; }
      if (e.kind !== "sol" && e.kind !== "boss" && e.kind !== "hero") vehicleFxAll(e, dt);
      if (e === B.ctrl || e === B.hero || e.kind === "hq") continue;
      aiBoth(e, dt);
    }
    B.spawnT -= dt;
    if (B.spawnT <= 0 && !B.over) {
      B.spawnT = 1;
      let a = 0, n = 0;
      for (const e of B.ents) if (e.alive && e.kind === "sol") e.team ? n++ : a++;
      for (let i = 0; a + i < ALLY_CAP && B.allyPool > 0 && i < 4; i++) { B.allyPool--; soldier(0, MINX + rand(50, 90), rand(-80, 80), B.cfg.me.armyGun); }
      for (let i = 0; n + i < ENEMY_CAP && B.enemyPool > 0 && i < 5; i++) { B.enemyPool--; soldier(1, rand(170, 222), rand(-120, 120), B.cfg.enemy.armyGun); }
      B.ents = B.ents.filter((e) => { if (!e.alive && e.gone) { B.scene.remove(e.g); return false; } return true; });
      const enemyLeft = B.enemyPool + B.ents.filter((e) => e.alive && e.team === 1 && e.kind !== "hq").length;
      if (enemyLeft === 0 && !B.over) end(true, "적군을 모두 물리쳤어요!");
    }
    if (B.nukeT > 0) { B.nukeT -= dt; if (B.nukeT <= 0) nukeBlast(); else $("#center").textContent = `☢️ 핵폭발까지 ${Math.ceil(B.nukeT)}초`; }
    for (let i = B.proj.length - 1; i >= 0; i--) {
      const q = B.proj[i];
      q.life -= dt;
      if (q.homing && q.homing.alive) {
        const want = center(q.homing, t1).sub(q.m.position).normalize().multiplyScalar(q.vel.length());
        q.vel.lerp(want, Math.min(1, dt * 3));
      }
      q.vel.y -= q.grav * dt;
      const prev = t2.copy(q.m.position);
      q.m.position.addScaledVector(q.vel, dt);
      if (q.missile) q.m.quaternion.setFromUnitVectors(t3.set(0, 1, 0), t4.copy(q.vel).normalize());
      if (q.trail) {
        if (q.missile) { B.parts.emit({ x: prev.x, y: prev.y, z: prev.z, vx: rand(-0.4, 0.4), vy: rand(-0.2, 0.6), vz: rand(-0.4, 0.4), life: 1.6, size: 0.6, size1: 2.6, color: [0.85, 0.85, 0.85], a: 0.55 }); B.fire.emit({ x: prev.x, y: prev.y, z: prev.z, life: 0.08, size: 0.9, color: [1, 0.7, 0.3], a: 1 }); }
        else tracer(prev, q.m.position, 0.12);
      }
      const qp = q.m.position;
      let hit = qp.y <= surfH(qp.x, qp.z) || q.life <= 0;
      if (!hit) for (const s of B.solids) { if (qp.x > s.x0 && qp.x < s.x1 && qp.z > s.z0 && qp.z < s.z1 && qp.y < s.y1) { hit = true; break; } }
      if (!hit) for (const e of B.ents) {
        if (!e.alive || e.team === q.team) continue;
        if (e === B.hero && B.ctrl !== B.hero) continue;
        segPoint(e, qp, t3);
        if (t3.distanceToSquared(qp) < (e.r + 0.6) ** 2) { hit = true; break; }
      }
      if (hit) {
        if (q.life > 0 || q.homing) explode(qp.clone(), q.splash, q.dmg, q.team, q.src);
        B.scene.remove(q.m); B.proj.splice(i, 1);
      }
    }
    for (const d of B.debris) {
      if (d.life <= 0) continue;
      d.life -= dt; d.v.y -= 25 * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt;
      const gy = surfH(d.m.position.x, d.m.position.z);
      if (d.m.position.y < gy) { d.m.position.y = gy; d.v.multiplyScalar(0.35); d.v.y = Math.abs(d.v.y); d.spin.multiplyScalar(0.5); }
      if (d.life <= 0) d.m.visible = false;
    }
    for (let i = B.fx.length - 1; i >= 0; i--) {
      const f = B.fx[i]; f.t += dt; if (f.t < 0) continue; const k = f.t / f.dur;
      if (f.ring) { f.m.scale.setScalar(1 + k * f.size); f.m.material.opacity = 0.8 * (1 - k); }
      else if (f.nuke) { f.m.scale.setScalar(Math.min(1, k * 2.5) * f.size); f.m.material.opacity = 1 - k; }
      else if (f.stem) { const h = Math.min(1, k * 2) * f.size * 1.6; f.m.scale.set(f.size * 0.12, h, f.size * 0.12); f.m.position.y = f.base + h / 2; f.m.material.opacity = Math.min(1, (1 - k) * 2); }
      else if (f.cap) { const h = Math.min(1, k * 2) * f.size * 1.6; const s = f.size * (0.25 + Math.min(1, k * 2) * 0.35); f.m.scale.set(s, s * 0.6, s); f.m.position.y = f.base + h; f.m.rotation.y += dt * 0.3; f.m.material.opacity = Math.min(1, (1 - k) * 2); }
      if (k >= 1) { B.scene.remove(f.m); f.m.material.dispose(); B.fx.splice(i, 1); }
    }
    for (const l of B.lights) { if (l.t > 0) { l.t -= dt; l.l.intensity = Math.max(0, l.max * (l.t / l.dur)); } else l.l.intensity = 0; }
    for (const c of B.clouds) { c.position.x += dt * 4; if (c.position.x > 1000) c.position.x = -800; }
    B.water.material.normalMap.offset.set(B.time * 0.012, B.time * 0.007);
    let n = 0;
    for (let i = B.tracers.length - 1; i >= 0; i--) {
      const t = B.tracers[i]; t.life -= dt;
      if (t.life <= 0) { B.tracers.splice(i, 1); continue; }
      if (n < 600) { const o = n * 6; B.trPos[o] = t.ax; B.trPos[o + 1] = t.ay; B.trPos[o + 2] = t.az; B.trPos[o + 3] = t.bx; B.trPos[o + 4] = t.by; B.trPos[o + 5] = t.bz; n++; }
    }
    B.trGeo.setDrawRange(0, n * 2); B.trGeo.attributes.position.needsUpdate = true;
    B.hudT -= dt;
    if (B.hudT <= 0) { B.hudT = 0.1; hud(); }
  }
  function deadAnim(e, dt) {
    if (e.gone) return;
    if (e.kind === "sol" || e.kind === "hero" || e.kind === "boss") {
      if (e.fall < 1) { e.fall = Math.min(1, e.fall + dt * 3); e.m.body.rotation.x = -e.fall * HALF * e.fallDir; e.m.body.position.y = e.fall * 0.25; }
      e.dead -= dt;
      if (e.dead < 1.5) e.g.position.y -= dt * 0.6;
      if (e.dead <= 0) { e.g.visible = false; e.gone = true; }
    } else if (e.crash) {
      const p = e.g.position;
      e.pitch = Math.max(-1.2, e.pitch - dt * 0.8); e.roll += dt * 3; flyJet(e, dt);
      B.parts.emit({ x: p.x, y: p.y, z: p.z, life: 3, size: 2, size1: 7, color: [0.15, 0.15, 0.15], a: 0.7 });
      B.fire.emit({ x: p.x, y: p.y, z: p.z, life: 0.4, size: 2.5, size1: 0.5, color: [1, 0.55, 0.15], a: 1 });
      e.dead -= dt;
      if (p.y <= surfH(p.x, p.z) + 9.5 || e.dead <= 0) { explode(p.clone(), 12, 0, e.team, null, true); e.g.visible = false; e.gone = true; e.crash = false; }
    } else if (e.wreck > 0) {
      e.wreck -= dt;
      if (Math.random() < dt * 6) { const p = e.g.position, up = e.kind === "hq" ? 12 : e.cy + 1; B.parts.emit({ x: p.x + rand(-1, 1), y: p.y + up, z: p.z + rand(-1, 1), vy: rand(2, 4), life: 4, size: 2, size1: 7, color: [0.12, 0.11, 0.1], a: 0.55 }); if (e.wreck > 15) B.fire.emit({ x: p.x + rand(-1, 1), y: p.y + up - 0.5, z: p.z + rand(-1, 1), vy: 2, life: 0.5, size: 1.6, size1: 0.3, color: [1, 0.5, 0.12], a: 0.9 }); }
      if (e.kind === "ship") { e.g.position.y -= dt * 0.25; e.g.rotation.z += dt * 0.01; }
      if (e.wreck <= 0) { e.g.visible = false; e.gone = true; }
    } else { e.g.visible = false; e.gone = true; }
  }

  // ───────────── 화면 표시 ─────────────
  function addLog(t) { if (!B) return; B.log.push({ t, at: B.time }); if (B.log.length > 6) B.log.shift(); }
  function flashHit() { const h = $("#hit"); h.style.opacity = 1; clearTimeout(flashHit.t); flashHit.t = setTimeout(() => (h.style.opacity = 0), 90); SFX.play("hit", 0.6); }
  function killMark() { const k = $("#killx"); k.classList.remove("on"); void k.offsetWidth; k.classList.add("on"); }
  function feed(by, what, bad) {
    const d = document.createElement("div"); d.className = bad ? "bad" : "";
    d.innerHTML = `${esc(by)} <span>▸</span> ${esc(what)}`;
    const kf = $("#kfeed"); kf.prepend(d); while (kf.children.length > 6) kf.lastChild.remove();
    setTimeout(() => d.remove(), 6000);
  }
  function hurtDir(from) {
    const p = B.hero.g.position, a = Math.atan2(from.x - p.x, from.z - p.z) - B.yaw;
    const el = $("#hurt"); el.style.transform = `translate(-50%,-50%) rotate(${-a}rad)`; el.style.opacity = 1;
    clearTimeout(hurtDir.t); hurtDir.t = setTimeout(() => (el.style.opacity = 0), 600);
  }
  function numPop(t, amt) {
    if (B.nums.length > 25) return;
    const d = document.createElement("div"); d.className = "num" + (amt >= t.maxhp * 0.5 ? " big" : ""); d.textContent = Math.round(amt);
    $("#nums").appendChild(d);
    B.nums.push({ d, p: center(t, new V3()).add(new V3(rand(-0.5, 0.5), t.r, rand(-0.5, 0.5))), t: 0 });
  }
  const barPool = [];
  function overlays(dt) {
    for (let i = B.nums.length - 1; i >= 0; i--) {
      const n = B.nums[i]; n.t += dt || 0.016;
      t1.copy(n.p); t1.y += n.t * 2; t1.project(B.cam);
      if (n.t > 0.8 || t1.z > 1) { n.d.remove(); B.nums.splice(i, 1); continue; }
      n.d.style.transform = `translate(-50%,-50%) translate(${((t1.x + 1) / 2) * innerWidth}px,${((1 - t1.y) / 2) * innerHeight}px)`;
      n.d.style.opacity = String(1 - n.t / 0.8);
    }
    let k = 0;
    for (const e of B.ents) {
      if (!e.alive || e === B.ctrl || e === B.hero || e.kind === "sol") continue;
      const d = e.g.position.distanceTo(B.cam.position); if (d > (e.kind === "hq" ? 700 : 320)) continue;
      t1.copy(e.g.position); t1.y += e.cy + e.r + (e.kind === "hq" ? 14 : 2.5); t1.project(B.cam);
      if (t1.z > 1 || Math.abs(t1.x) > 1 || Math.abs(t1.y) > 1) continue;
      let b = barPool[k]; if (!b) { b = document.createElement("div"); b.innerHTML = "<span></span><i><b></b></i>"; $("#bars").appendChild(b); barPool[k] = b; }
      b.style.display = ""; b.className = "vbar " + (e.team ? "en" : "al");
      b.style.transform = `translate(-50%,-100%) translate(${((t1.x + 1) / 2) * innerWidth}px,${((1 - t1.y) / 2) * innerHeight}px)`;
      b.firstChild.textContent = e.kind === "boss" ? "적 대장" : e.kind === "hq" ? (e.team ? "적 본부" : "우리 본부") : e.v.name;
      b.lastChild.firstChild.style.width = Math.max(0, (e.hp / e.maxhp) * 100) + "%";
      k++;
    }
    for (let i = k; i < barPool.length; i++) barPool[i].style.display = "none";
  }
  function hud() {
    const c = B.ctrl;
    $("#hHp").style.width = Math.max(0, (B.hero.hp / B.hero.maxhp) * 100) + "%";
    $("#hMu").style.width = B.musou + "%";
    $("#muReady").style.display = B.musou >= 100 ? "block" : "none";
    $("#lowhp").style.opacity = B.hero.hp < B.hero.maxhp * 0.3 ? String(0.5 + Math.sin(B.time * 6) * 0.3) : "0";
    let ea = 0, aa = 0, ev = 0, av = 0;
    for (const e of B.ents) if (e.alive) { if (e.kind === "sol" || e.kind === "boss") e.team ? ea++ : aa++; else if (e.kind !== "hq" && e.kind !== "hero") e.team ? ev++ : av++; }
    $("#hScore").textContent = `쓰러뜨린 적 ${B.kills}`;
    $("#hEnemy").textContent = `적: 병사 ${ea + B.enemyPool}명 · 차량 ${ev}대 · 본부 ${Math.max(0, Math.ceil((B.enHQ.hp / B.enHQ.maxhp) * 100))}%`;
    $("#hAlly").textContent = `우리: 병사 ${aa + B.allyPool}명 · 차량 ${av}대 · 본부 ${Math.max(0, Math.ceil((B.myHQ.hp / B.myHQ.maxhp) * 100))}%`;
    const att = Object.values(B.cfg.me.eq || {}).map((a) => ATT[a] && ATT[a].name).filter(Boolean);
    if (c === B.hero) {
      $("#hAmmo").innerHTML = B.reloadT > 0 ? `<span style="font-size:18px">재장전 중...</span>` : `${B.ammo}<small> / ${B.gun.mag}</small>`;
      $("#hGun").textContent = GUN[B.cfg.me.heroGun].name + (B.gun.gl ? " · 유탄(G)" : "");
      $("#hAtt").textContent = att.join(" · ");
      $("#hVeh").innerHTML = "🚶 걸어서 싸우는 중";
    } else {
      $("#hAmmo").innerHTML = `<span style="font-size:20px">${esc(c.v.name)}</span>`;
      $("#hGun").textContent = c.kind === "jet" ? `속도 ${Math.round(c.spd * c.thr * 3.6)}km/h · 고도 ${Math.round(c.g.position.y)}m` : c.cd > 0 ? `장전 중... ${c.cd.toFixed(1)}초` : "발사 준비!";
      $("#hAtt").textContent = "";
      $("#hVeh").innerHTML = `${VTYPE[c.kind]} 체력 <div class="hb" style="width:200px"><i style="width:${Math.max(0, (c.hp / c.maxhp) * 100)}%"></i></div>`;
    }
    $("#hNuke").textContent = B.nukes.length ? `☢️ 핵무기 ${B.nukes.length}개 (N)` : "";
    $("#log").innerHTML = B.log.filter((l) => B.time - l.at < 6).map((l) => esc(l.t)).join("<br>");
    const help = {
      hero: "WASD 이동 · 마우스 조준 · 왼쪽 클릭 쏘기 · 오른쪽 클릭 조준경 · R 재장전 · Space 점프 · Shift 달리기 · G 유탄 · Q 무쌍 · N 핵 · E/2/3/4 차량 · M 지도 · T 군대에 맡기기 · Esc 멈춤",
      tank: "W/S 앞뒤 · A/D 회전 · 마우스 포탑 · 왼쪽 클릭 주포 · 오른쪽 클릭 확대 · Q 무쌍 · M 지도 · E/1 내리기",
      jet: "마우스 기수 · W/S 속도 · A/D 방향 · 왼쪽 클릭 기관포 · 오른쪽 클릭 미사일 · Space 폭탄 · M 지도 · E/1 내리기",
      ship: "W/S 앞뒤 · A/D 방향 · 마우스 함포 방향 · 왼쪽 클릭 함포 · 오른쪽 클릭 미사일 · M 지도 · E/1 내리기",
    };
    $("#help").textContent = help[c === B.hero ? "hero" : c.kind];
    const scoped = c === B.hero && B.zoom && B.gun.zoom >= 4;
    $("#scope").style.display = scoped ? "block" : "none";
    $("#reddot").style.display = c === B.hero && B.zoom && !scoped ? "block" : "none";
    $("#cross").style.display = c === B.hero && B.zoom ? "none" : "block";
    $("#cross").style.transform = `scale(${1 + Math.min(2, B.kick * 25 + (c === B.hero ? B.gun.spread * 15 : 0))})`;
    compass();
    minimap();
    if (B.bigMap) bigMap();
  }
  function heading() { const c = B.ctrl; return c.kind === "jet" ? c.yaw : B.yaw; }
  function compass() {
    const cv = $("#compass"), g = cv.getContext("2d"), w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const deg = ((Math.atan2(Math.sin(heading()), -Math.cos(heading())) * 180) / Math.PI + 360) % 360;
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, 0, w, h);
    g.font = "bold 12px sans-serif"; g.textAlign = "center";
    const names = { 0: "북", 45: "북동", 90: "동(적)", 135: "남동", 180: "남", 225: "남서", 270: "서(우리)", 315: "북서" };
    const base = Math.floor(deg / 5) * 5;
    for (let d = base - 95; d <= base + 95; d += 5) {
      const x = w / 2 + (d - deg) * (w / 180), dd = ((d % 360) + 360) % 360;
      g.fillStyle = "#fff"; g.fillRect(x, h - (dd % 15 ? 5 : 9), 1, dd % 15 ? 5 : 9);
      if (dd % 45 === 0) { g.fillStyle = dd === 90 ? "#ff6b6b" : dd === 270 ? "#7cc8ff" : "#fff"; g.fillText(names[dd], x, 13); }
    }
    g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(w / 2 - 5, h); g.lineTo(w / 2 + 5, h); g.lineTo(w / 2, h - 6); g.fill();
  }
  function minimap() {
    const cv = $("#mini"), g = cv.getContext("2d"), S0 = cv.width, R0 = S0 / 2;
    const cp = B.ctrl.g.position, range = B.ctrl.kind === "jet" ? 420 : B.ctrl.kind === "ship" ? 380 : 200, sc = R0 / range;
    const th = heading() - Math.PI;
    g.save(); g.clearRect(0, 0, S0, S0);
    g.beginPath(); g.arc(R0, R0, R0 - 1, 0, 7); g.clip();
    g.fillStyle = "#1d5f95"; g.fillRect(0, 0, S0, S0);
    g.translate(R0, R0); g.rotate(th);
    g.drawImage(B.mapImg, (MINX - cp.x) * sc, (MINZ - cp.z) * sc, (MAXX - MINX) * sc, (MAXZ - MINZ) * sc);
    for (const e of B.ents) {
      if (!e.alive || e === B.ctrl || (e === B.hero && B.ctrl !== B.hero)) continue;
      const x = (e.g.position.x - cp.x) * sc, y = (e.g.position.z - cp.z) * sc;
      if (x * x + y * y > R0 * R0 * 1.1) continue;
      g.fillStyle = e.team ? "#ff4d4d" : "#5cc8ff";
      if (e.kind === "sol") { g.fillRect(x - 1.5, y - 1.5, 3, 3); continue; }
      if (e.kind === "hq") { g.fillRect(x - 6, y - 6, 12, 12); g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.strokeRect(x - 6, y - 6, 12, 12); continue; }
      g.save(); g.translate(x, y); g.rotate(Math.PI - e.yaw);
      const s = e.kind === "ship" ? 7 : 5.5;
      g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.7, s * 0.8); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fill();
      if (e.kind === "boss") { g.strokeStyle = "#ffd23f"; g.lineWidth = 2; g.stroke(); }
      g.restore();
    }
    g.fillStyle = "#fff";
    for (const q of B.proj) { const x = (q.m.position.x - cp.x) * sc, y = (q.m.position.z - cp.z) * sc; g.fillRect(x - 1, y - 1, 2, 2); }
    if (B.nukeT > 0) { g.strokeStyle = "#ffef5a"; g.lineWidth = 2; g.beginPath(); g.arc((B.nukeAt.x - cp.x) * sc, (B.nukeAt.z - cp.z) * sc, nukeRadius(B.nukeKt) * sc, 0, 7); g.stroke(); }
    g.restore();
    g.fillStyle = "rgba(255,255,255,0.13)"; g.beginPath(); g.moveTo(R0, R0); g.arc(R0, R0, R0, -HALF - 0.6, -HALF + 0.6); g.closePath(); g.fill();
    g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(R0, R0 - 8); g.lineTo(R0 + 6, R0 + 6); g.lineTo(R0, R0 + 3); g.lineTo(R0 - 6, R0 + 6); g.closePath(); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 2; g.beginPath(); g.arc(R0, R0, R0 - 1, 0, 7); g.stroke();
    const nx = R0 + Math.sin(th) * (R0 - 11), ny = R0 - Math.cos(th) * (R0 - 11);
    g.fillStyle = "#ff6b6b"; g.font = "bold 12px sans-serif"; g.textAlign = "center"; g.fillText("N", nx, ny + 4);
  }
  function toggleBigMap(on) {
    if (!B) return;
    B.bigMap = on; $("#bigmap").classList.toggle("on", on);
    if (on) bigMap();
  }
  function bigMap() {
    const cv = $("#bmCanvas"), g = cv.getContext("2d"), w = cv.width, h = cv.height;
    const sx = w / (MAXX - MINX), sz = h / (MAXZ - MINZ);
    g.drawImage(B.mapImg, 0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;
    for (let x = 0; x < w; x += w / 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += h / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.textAlign = "center";
    for (const e of B.ents) {
      if (!e.alive || (e === B.hero && B.ctrl !== B.hero)) continue;
      const x = (e.g.position.x - MINX) * sx, y = (e.g.position.z - MINZ) * sz;
      g.fillStyle = e.team ? "#ff4d4d" : "#5cc8ff";
      if (e.kind === "sol") { g.fillRect(x - 2, y - 2, 4, 4); continue; }
      if (e.kind === "hq") { g.fillRect(x - 9, y - 9, 18, 18); g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x - 9, y - 9, 18, 18); g.fillStyle = "#fff"; g.font = "bold 12px sans-serif"; g.fillText(e.team ? "적 본부" : "우리 본부", x, y - 13); continue; }
      g.save(); g.translate(x, y); g.rotate(Math.PI - e.yaw); const s = e.kind === "ship" ? 9 : 7;
      g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.7, s * 0.8); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fill(); g.restore();
      g.fillStyle = "#fff"; g.font = "10px sans-serif"; g.fillText(e.kind === "boss" ? "적 대장" : e.v ? e.v.name : "", x, y + 16);
    }
    const cp = B.ctrl.g.position;
    g.fillStyle = "#ffd23f"; g.beginPath(); g.arc((cp.x - MINX) * sx, (cp.z - MINZ) * sz, 6, 0, 7); g.fill(); g.strokeStyle = "#000"; g.lineWidth = 1; g.stroke();
    g.fillStyle = "#fff"; g.font = "bold 12px sans-serif"; g.fillText("나", (cp.x - MINX) * sx, (cp.z - MINZ) * sz - 10);
    const wc = $("#bmWorld"); if (typeof drawWorldInset === "function") drawWorldInset(wc.getContext("2d"), wc.width, wc.height);
    $("#bmNews").innerHTML = (typeof NEWS !== "undefined" ? NEWS.slice(0, 7) : []).map((n) => `<div>${n.icon} ${esc(n.text)} <i>${ago(n.at)}</i></div>`).join("");
  }
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 10 ? "방금" : s < 60 ? s + "초 전" : Math.floor(s / 60) + "분 전"; };

  // ───────────── 군대에 맡기기 / 끝 ─────────────
  function delegate() {
    if (B.over) return;
    const alive = (team, kinds) => B.ents.filter((e) => e.alive && e.team === team && kinds.includes(e.kind));
    const me = { soldiers: alive(0, ["sol"]).length + B.allyPool, armyGun: B.cfg.me.armyGun, heroGun: B.cfg.me.heroGun, veh: alive(0, ["tank", "jet", "ship"]).map((e) => e.v.id), nukes: B.nukes.slice() };
    const en = { soldiers: alive(1, ["sol"]).length + B.enemyPool, armyGun: B.cfg.enemy.armyGun, heroGun: B.boss.alive ? B.cfg.enemy.heroGun : B.cfg.enemy.armyGun, veh: alive(1, ["tank", "jet", "ship"]).map((e) => e.v.id) };
    en.soldiers = Math.round(en.soldiers * (0.4 + (0.6 * B.enHQ.hp) / B.enHQ.maxhp));
    const r = autoResolve(me, en);
    B.usedNukes.push(...B.nukes); B.nukes = [];
    B.kills += r.kills; B.lost += r.lostSoldiers;
    addLog("남은 전투를 군대에게 맡겼어요!");
    end(r.won, r.won ? "군대가 이겼어요!" : "군대가 졌어요...");
  }
  function end(won, why) {
    if (B.over) return;
    B.over = true; B.mouse = false;
    SFX.stopEngine(); SFX.play(won ? "win" : "lose");
    toggleBigMap(false);
    $("#pause").classList.remove("on");
    $("#center").innerHTML = `${won ? "🏆 승리!" : "😢 패배..."}<div style="font-size:18px;margin-top:6px">${esc(why)}</div>`;
    if (document.pointerLockElement) document.exitPointerLock();
    const res = { won, time: Math.round(B.time), kills: B.kills, lostSoldiers: Math.min(B.cfg.me.soldiers, B.lost), usedNukes: B.usedNukes.slice() };
    const me = B;
    setTimeout(() => {
      if (B !== me) return;
      cancelAnimationFrame(B.raf);
      const cb = B.onEnd;
      const keep = new Set([...Object.values(M), ...Object.values(PMAT)]);
      B.scene.traverse((o) => { if (o.material && !Array.isArray(o.material) && !keep.has(o.material)) o.material.dispose(); });
      B.parts.dispose(); B.fire.dispose();
      B.extra.forEach((x) => x.dispose && x.dispose());
      barPool.forEach((b) => (b.style.display = "none"));
      $("#nums").innerHTML = ""; $("#kfeed").innerHTML = "";
      B = null;
      for (const k in keys) keys[k] = false;
      $("#center").textContent = "";
      cb(res);
    }, 2800);
  }

  // 시험용: 화면이 숨겨져 있어도 시간을 흘려 보낼 수 있게
  function simulate(sec, dt) {
    dt = dt || 1 / 30;
    for (let t = 0; t < sec && B && !B.over; t += dt) { step(dt); updateCamera(dt); B.parts.update(dt, B.cam, innerHeight); B.fire.update(dt, B.cam, innerHeight); }
    if (B) { R.render(B.scene, B.cam); overlays(dt); }
  }
  return { start, simulate, get state() { return B; }, get active() { return !!B; } };
})();
