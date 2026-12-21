// 나라 전쟁 - 3D 무쌍 전투 (three.js r128)
// 나 혼자 수많은 적을 쓰러뜨리는 전투. 걸어서 싸우거나 탱크·전투기·군함에 직접 타서 조종할 수 있어요.
"use strict";
const Battle = (() => {
  const SEA = 240, MINX = -260, MAXX = 620, MINZ = -230, MAXZ = 230;
  const ALLY_CAP = 30, ENEMY_CAP = 60;
  const V3 = THREE.Vector3;
  let R = null, GEO = null, M = null, B = null;
  const keys = {};
  const t1 = new V3(), t2 = new V3(), t3 = new V3();
  const $ = (s) => document.querySelector(s);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  // ───────────── 준비 ─────────────
  function init() {
    if (R) return;
    R = new THREE.WebGLRenderer({ antialias: true });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    R.setSize(innerWidth, innerHeight);
    $("#battle").prepend(R.domElement);
    GEO = { box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 12, 8), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), cone: new THREE.ConeGeometry(1, 1, 10), ring: new THREE.RingGeometry(0.9, 1, 48) };
    const L = (c) => new THREE.MeshLambertMaterial({ color: c });
    M = { dark: L(0x2b2f33), skin: L(0xe0b58a), metal: L(0x3a3f45), gold: L(0xffd23f), track: L(0x1d1f22), wood: L(0x6b4a2b), leaf: L(0x2f6b34), rock: L(0x77706a),
      wall: L(0xb8b0a0), roof: L(0x8a4b3a), glass: L(0x8fb3c9), deck: L(0x6f7378), sub: L(0x22262b), snow: L(0xf0f4f8), sand: L(0xd9c48f) };
    addEventListener("resize", () => { R.setSize(innerWidth, innerHeight); if (B) { B.cam.aspect = innerWidth / innerHeight; B.cam.updateProjectionMatrix(); } });
    addEventListener("keydown", (e) => { if (!B) return; keys[e.code] = true; onKey(e); if (["Space", "Tab"].includes(e.code)) e.preventDefault(); });
    addEventListener("keyup", (e) => { keys[e.code] = false; });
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
    if (!B.noLock) { try { const p = R.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { B.noLock = true; }); } catch (e) { B.noLock = true; } }
  }
  function pause() { if (!B || B.over) return; $("#pause").firstElementChild.textContent = "잠깐 멈춤"; B.paused = true; B.mouse = false; $("#pause").classList.add("on"); }

  const box = (mat, w, h, d, x, y, z, p) => { const m = new THREE.Mesh(GEO.box, mat); m.scale.set(w, h, d); m.position.set(x, y, z); p.add(m); return m; };
  const sph = (mat, r, x, y, z, p) => { const m = new THREE.Mesh(GEO.sph, mat); m.scale.set(r, r, r); m.position.set(x, y, z); p.add(m); return m; };
  const cyl = (mat, r, h, x, y, z, p) => { const m = new THREE.Mesh(GEO.cyl, mat); m.scale.set(r, h, r); m.position.set(x, y, z); p.add(m); return m; };
  const cone = (mat, r, h, x, y, z, p) => { const m = new THREE.Mesh(GEO.cone, mat); m.scale.set(r, h, r); m.position.set(x, y, z); p.add(m); return m; };

  // ───────────── 유닛 만들기 ─────────────
  function addEnt(e) { e.alive = true; e.cd = e.cd || rand(0.5, 2); e.rt = 0; e.tgt = null; B.ents.push(e); B.scene.add(e.g); return e; }
  function soldier(team, x, z, gunId, kind) {
    const g = new THREE.Group();
    const tm = B.teamMat[team];
    box(M.dark, 0.8, 0.9, 0.5, 0, 0.45, 0, g);
    box(tm, 0.95, 1.3, 0.6, 0, 1.55, 0, g);
    sph(M.skin, 0.32, 0, 2.45, 0, g);
    box(tm, 0.72, 0.28, 0.72, 0, 2.72, 0, g);
    const ln = GUN[gunId].cat === "ln";
    box(M.metal, ln ? 0.3 : 0.14, ln ? 0.3 : 0.16, ln ? 1.6 : 1.0, 0.38, ln ? 2.0 : 1.6, 0.5, g);
    const e = { kind: "sol", team, g, hp: 30, maxhp: 30, r: 0.9, cy: 1.3, len: 0, gunId, gun: gunStats(gunId, {}), spd: rand(5, 6.5), lz: rand(-150, 150), yaw: team ? -Math.PI / 2 : Math.PI / 2 };
    if (kind === "hero" || kind === "boss") {
      g.scale.setScalar(1.3);
      cone(M.gold, 0.4, 0.5, 0, 3.05, 0, g);
      e.kind = kind; e.r = 1.2; e.cy = 1.7;
      e.hp = e.maxhp = kind === "hero" ? 900 : 300 + B.cfg.enemy.lvl * 60;
    }
    g.position.set(x, 0, z);
    return addEnt(e);
  }
  function tank(team, v, x, z) {
    const g = new THREE.Group(), tm = B.teamMat[team];
    box(M.track, 0.9, 1.1, 6.4, -1.8, 0.55, 0, g); box(M.track, 0.9, 1.1, 6.4, 1.8, 0.55, 0, g);
    box(tm, 3.4, 1.1, 6, 0, 1.3, 0, g);
    const tur = new THREE.Group(); tur.position.set(0, 2.2, -0.3); g.add(tur);
    box(tm, 2.4, 0.9, 2.8, 0, 0, 0, tur);
    const bar = cyl(M.metal, 0.16, 4.2, 0, 0.05, 3.2, tur); bar.rotation.x = Math.PI / 2;
    g.position.set(x, 0, z);
    const yaw = team ? -Math.PI / 2 : Math.PI / 2; g.rotation.y = yaw;
    return addEnt({ kind: "tank", team, g, v, tur, hp: v.hp, maxhp: v.hp, r: 3.4, cy: 1.4, len: 2, dmg: v.dmg, spd: 6 + v.spd * 0.5, yaw, ty: 0, lz: rand(-120, 120) });
  }
  function jet(team, v, x, z) {
    const g = new THREE.Group(), tm = B.teamMat[team];
    const big = v.note === "폭격기", s = big ? 2.2 : 1;
    const body = new THREE.Group(); body.scale.setScalar(s); g.add(body);
    const f = cyl(tm, 0.6, 9, 0, 0, 0, body); f.rotation.x = Math.PI / 2;
    const n = cone(M.metal, 0.6, 2, 0, 0, 5.5, body); n.rotation.x = Math.PI / 2;
    box(tm, big ? 14 : 8.5, 0.16, 2.6, 0, 0, -0.5, body);
    box(tm, 0.16, 2, 1.6, 0, 1, -3.8, body);
    box(tm, 3.4, 0.12, 1.1, 0, 0.1, -3.9, body);
    box(M.glass, 0.5, 0.4, 1.4, 0, 0.55, 2.4, body);
    g.rotation.order = "YXZ";
    const yaw = team ? -Math.PI / 2 : Math.PI / 2;
    g.position.set(x, rand(70, 100), z);
    return addEnt({ kind: "jet", team, g, body, v, hp: v.hp, maxhp: v.hp, r: big ? 9 : 5, cy: 0, len: big ? 6 : 3, dmg: v.dmg, spd: 45 + v.spd * 0.6, yaw, pitch: 0, roll: 0, mcd: rand(1, 3), thr: 1, lz: rand(0, 6) });
  }
  function ship(team, v, x, z) {
    const g = new THREE.Group(), tm = B.teamMat[team];
    const carrier = v.note === "항공모함", sub = v.note === "잠수함";
    let L = 40, len = 17;
    if (carrier) {
      L = 62; len = 28;
      box(M.deck, 14, 3, L, 0, 1, 0, g); box(M.dark, 15, 0.4, L + 2, 0, 2.7, 0, g);
      box(tm, 3, 7, 9, 5.5, 6, -4, g);
    } else if (sub) {
      L = 34; len = 14;
      const h = cyl(M.sub, 2.2, L, 0, 0.6, 0, g); h.rotation.x = Math.PI / 2;
      box(tm, 1.6, 3.2, 5, 0, 3, 3, g);
    } else {
      box(M.deck, 8, 3, L, 0, 1, 0, g);
      const b = cone(M.deck, 4, 6, 0, 1, L / 2 + 2.5, g); b.rotation.x = Math.PI / 2; b.scale.set(4, 6, 1.5);
      box(tm, 4.5, 5, 9, 0, 5, -4, g); box(M.metal, 0.6, 6, 0.6, 0, 9, -4, g);
      const tur = new THREE.Group(); tur.position.set(0, 3.3, 11); g.add(tur);
      box(M.metal, 2.6, 1.4, 3, 0, 0, 0, tur);
      const bb = cyl(M.metal, 0.22, 4, 0, 0.1, 2.8, tur); bb.rotation.x = Math.PI / 2;
    }
    g.position.set(x, 0, z);
    return addEnt({ kind: "ship", team, g, v, hp: v.hp, maxhp: v.hp, r: carrier ? 8 : 5.5, cy: 2, len, dmg: v.dmg, spd: 4 + v.spd * 0.45, yaw: 0, dir: Math.random() < 0.5 ? 1 : -1, sub });
  }
  function hq(team, x) {
    const g = new THREE.Group(), tm = B.teamMat[team];
    box(M.wall, 18, 10, 18, 0, 5, 0, g); box(tm, 19, 1.5, 19, 0, 10.5, 0, g);
    box(M.metal, 0.4, 14, 0.4, 0, 18, 0, g); box(tm, 5, 3, 0.2, 2.6, 23, 0, g);
    g.position.set(x, 0, 0);
    const hp = team ? 2500 + B.cfg.enemy.lvl * 700 : 5000;
    return addEnt({ kind: "hq", team, g, hp, maxhp: hp, r: 11, cy: 5, len: 0 });
  }

  // ───────────── 전장 만들기 ─────────────
  function buildWorld() {
    const sc = B.scene;
    sc.background = new THREE.Color(0x9ec9ef);
    sc.fog = new THREE.Fog(0x9ec9ef, 250, 1100);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x556644, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.75); sun.position.set(-200, 400, 150); sc.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SEA - MINX + 600, 1600), new THREE.MeshLambertMaterial({ color: 0x5f8f45 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set((MINX - 600 + SEA) / 2, 0, 0); sc.add(ground);
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(14, 1600), M.sand); beach.rotation.x = -Math.PI / 2; beach.position.set(SEA - 4, 0.02, 0); sc.add(beach);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1600), new THREE.MeshLambertMaterial({ color: 0x1f6aa5 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(SEA + 700, 0.05, 0); sc.add(sea);
    B.extra.push(ground.geometry, ground.material, sea.geometry, sea.material, beach.geometry);
    const deco = new THREE.Group(); sc.add(deco);
    for (let i = 0; i < 26; i++) { // 건물
      const x = rand(-110, 200), z = rand(-210, 210); if (Math.abs(z) < 25) continue;
      const w = rand(6, 14), h = rand(5, 16), d = rand(6, 14);
      box(M.wall, w, h, d, x, h / 2, z, deco); box(M.roof, w + 0.6, 0.8, d + 0.6, x, h + 0.4, z, deco);
    }
    for (let i = 0; i < 110; i++) { // 나무
      const x = rand(MINX, SEA - 15), z = rand(MINZ, MAXZ); if (Math.abs(z) < 20 && Math.abs(x) < 220) continue;
      cyl(M.wood, 0.35, 2, x, 1, z, deco); cone(M.leaf, rand(1.6, 2.6), rand(4, 6), x, 4.5, z, deco);
    }
    for (let i = 0; i < 14; i++) { // 먼 산
      const x = MINX - rand(120, 300), z = rand(-700, 700), h = rand(80, 180);
      cone(M.rock, rand(80, 140), h, x, h / 2, z, deco); cone(M.snow, 30, 30, x, h - 12, z, deco);
    }
    for (let i = 0; i < 8; i++) { const z = (i % 2 ? 1 : -1) * rand(240, 600), x = rand(MINX, SEA - 20), h = rand(40, 90); cone(M.rock, rand(40, 80), h, x, h / 2, z, deco); }
    // 총알 자국 선
    const tg = new THREE.BufferGeometry();
    B.trPos = new Float32Array(600 * 6);
    tg.setAttribute("position", new THREE.BufferAttribute(B.trPos, 3));
    B.trGeo = tg;
    B.trLines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9 }));
    B.trLines.frustumCulled = false;
    sc.add(B.trLines);
    B.extra.push(tg, B.trLines.material);
  }

  // ───────────── 시작 ─────────────
  function start(cfg, onEnd) {
    init();
    const enemyColor = new THREE.Color(cfg.enemy.color).getHex();
    B = {
      cfg, onEnd, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.3, 3000),
      ents: [], proj: [], fx: [], tracers: [], extra: [], log: [],
      teamMat: [new THREE.MeshLambertMaterial({ color: new THREE.Color(cfg.me.color) }), new THREE.MeshLambertMaterial({ color: enemyColor, emissive: 0x000000 })],
      yaw: Math.PI / 2, pitch: -0.05, time: 0, kills: 0, myKills: 0, lost: 0, musou: 30,
      allyPool: Math.max(0, cfg.me.soldiers), enemyPool: Math.max(0, cfg.enemy.soldiers), spawnT: 0, hudT: 0,
      nukes: cfg.me.nukes.slice(), usedNukes: [], nukeT: 0, paused: true, over: false, locked: false, noLock: false,
      ammo: 0, reloadT: 0, fireCd: 0, glCd: 0, hurtT: 0, shake: 0, zoom: false,
    };
    B.extra.push(...B.teamMat);
    buildWorld();
    B.gun = gunStats(cfg.me.heroGun, cfg.me.eq);
    B.ammo = B.gun.mag;
    if (B.gun.thermal) B.teamMat[1].emissive = new THREE.Color(0x772222);
    B.myHQ = hq(0, MINX + 40);
    B.enHQ = hq(1, 205);
    B.hero = soldier(0, MINX + 75, 0, cfg.me.heroGun, "hero");
    B.ctrl = B.hero;
    B.boss = soldier(1, 190, rand(-20, 20), cfg.enemy.heroGun, "boss");
    // 차량
    let k = { tank: 0, jet: 0, ship: 0 };
    for (const id of cfg.me.veh) {
      const v = VEHI[id]; if (!v) continue;
      const i = k[v.type]++;
      if (v.type === "tank") tank(0, v, MINX + 90, -40 + i * 16);
      if (v.type === "jet") jet(0, v, MINX + 20, -60 + i * 25);
      if (v.type === "ship") ship(0, v, SEA + 40 + i * 28, -150 + i * 20);
    }
    k = { tank: 0, jet: 0, ship: 0 };
    for (const id of cfg.enemy.veh) {
      const v = VEHI[id]; if (!v) continue;
      const i = k[v.type]++;
      if (v.type === "tank") tank(1, v, 160, -50 + i * 18);
      if (v.type === "jet") jet(1, v, 420, -60 + i * 25);
      if (v.type === "ship") ship(1, v, SEA + 150 + i * 30, 150 - i * 20);
    }
    for (let i = 0; i < 12 && B.allyPool > 0; i++) { B.allyPool--; soldier(0, MINX + rand(60, 110), rand(-60, 60), cfg.me.armyGun); }
    for (let i = 0; i < 25 && B.enemyPool > 0; i++) { B.enemyPool--; soldier(1, rand(120, 200), rand(-90, 90), cfg.enemy.armyGun); }
    $("#hName").textContent = cfg.me.name + "  vs  " + cfg.enemy.name;
    $("#center").textContent = "";
    $("#pause").classList.add("on");
    $("#pause").firstElementChild.textContent = "⚔️ 전투 시작!";
    addLog(`${cfg.enemy.name}의 대장과 군대가 몰려와요!`);
    B.last = performance.now();
    loop();
  }

  // ───────────── 조작 ─────────────
  function look(dx, dy) {
    const s = B.zoom ? 0.0012 : 0.0024;
    const c = B.ctrl;
    if (c.kind === "jet") { c.yaw -= dx * 0.003; c.pitch = clamp(c.pitch - dy * 0.003, -1.2, 1.2); c.roll = clamp(c.roll - dx * 0.02, -1, 1); return; }
    B.yaw -= dx * s; B.pitch = clamp(B.pitch - dy * s, -1.2, 0.9);
  }
  function onKey(e) {
    if (B.over) return;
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
    B.ctrl = v; v.piloted = true; B.hero.g.visible = false; B.zoom = false;
    if (v.kind !== "jet") B.yaw = v.yaw;
    addLog(`${v.v.name}에 탔어요!`);
  }
  function exitVehicle() {
    const v = B.ctrl; if (v === B.hero) return;
    v.piloted = false; B.ctrl = B.hero; B.hero.g.visible = true;
    const p = v.g.position;
    let x = p.x, z = p.z;
    if (v.kind === "ship" || x > SEA - 8) x = SEA - 12;
    B.hero.g.position.set(clamp(x, MINX + 5, SEA - 8), 0, clamp(z, MINZ, MAXZ));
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
  function reload() { if (B.reloadT > 0 || B.ammo === B.gun.mag) return; B.reloadT = B.gun.reload; }

  // ───────────── 조준 ─────────────
  function center(e, out) { return out.copy(e.g.position).setY(e.g.position.y + e.cy); }
  function segPoint(e, ref, out) { // 길쭉한 유닛(배·탱크)은 가장 가까운 점
    center(e, out);
    if (!e.len) return out;
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    const t = clamp((ref.x - out.x) * fx + (ref.z - out.z) * fz, -e.len, e.len);
    out.x += fx * t; out.z += fz * t;
    return out;
  }
  // 광선에 처음 닿는 적을 찾아요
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
    let ground = false;
    if (d.y < 0) { const tg = -o.y / d.y; if (tg < bt) { bt = tg; best = null; ground = true; } }
    return { e: best, t: bt, ground };
  }
  function aimRay(o, d) {
    const c = B.ctrl;
    if (c.kind === "jet") { o.copy(c.g.position); d.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)); return; }
    o.copy(B.cam.position); B.cam.getWorldDirection(d);
  }
  function aimPoint(maxT) {
    const o = new V3(), d = new V3(); aimRay(o, d);
    const team = 0;
    const h = rayHit(o, d, maxT, team);
    return { p: o.clone().add(d.clone().multiplyScalar(h.t)), e: h.e, o, d };
  }

  // ───────────── 피해 ─────────────
  function damage(t, dmg, type, src) {
    if (!t.alive) return;
    let f = 1;
    if (type === "bullet") f = { tank: 0.08, ship: 0.05, jet: 0.35, hq: 0.15 }[t.kind] || 1;
    if (t.kind === "hero") { f *= type === "bullet" ? 0.09 : 0.25; B.hurtT = 0; $("#dmg").style.opacity = 0.8; setTimeout(() => B && ($("#dmg").style.opacity = 0), 120); }
    t.hp -= dmg * f;
    if (src && src.team === 0 && t.team === 1 && isMine(src)) flashHit();
    if (t.hp <= 0) kill(t, src);
  }
  const isMine = (src) => src === B.ctrl || src === B.hero || src === "me";
  function kill(t, src) {
    t.alive = false;
    if (t.kind === "sol" || t.kind === "hero" || t.kind === "boss") { t.g.rotation.z = Math.PI / 2; t.g.position.y = 0.4; t.dead = 3; }
    else { boom(center(t, new V3()), t.kind === "hq" ? 25 : t.kind === "ship" ? 18 : 10, 0, t.team, null, true); t.g.visible = false; }
    if (t.team === 1) {
      B.kills++;
      if (isMine(src)) { B.myKills++; B.musou = Math.min(100, B.musou + (t.kind === "sol" ? 4 : 20)); }
      if (t.kind === "boss") addLog("적 대장을 쓰러뜨렸어요! 💪");
      if (t.kind !== "sol" && t.kind !== "boss") addLog(t.kind === "hq" ? "적 본부를 무너뜨렸어요!" : `적 ${VTYPE[t.kind]} ${t.v.name} 격파!`);
    } else {
      if (t.kind === "sol") B.lost++;
      if (t.kind !== "sol" && t.kind !== "hero" && t.kind !== "hq") addLog(`우리 ${VTYPE[t.kind]} ${t.v.name}이(가) 부서졌어요`);
      if (t === B.ctrl && t !== B.hero) { exitVehicle(); addLog("탈출했어요!"); }
    }
    if (t === B.hero) end(false, "대장이 쓰러졌어요");
    else if (t === B.myHQ) end(false, "우리 본부가 무너졌어요");
    else if (t === B.enHQ) end(true, "적 본부를 무너뜨렸어요!");
  }
  function flashHit() { const h = $("#hit"); h.style.opacity = 1; clearTimeout(flashHit.t); flashHit.t = setTimeout(() => (h.style.opacity = 0), 90); }

  // ───────────── 총알 · 포탄 · 폭발 ─────────────
  function tracer(a, b, life) { if (B.tracers.length < 600) B.tracers.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, life: life || 0.06 }); }
  const PMAT = {};
  function projMat(c) { return PMAT[c] || (PMAT[c] = new THREE.MeshBasicMaterial({ color: c })); }
  function shoot(from, to, opt) {
    const m = new THREE.Mesh(GEO.sph, projMat(opt.color || 0xffcc55));
    const s = opt.size || 0.35; m.scale.set(s, s, s);
    m.position.copy(from); B.scene.add(m);
    const vel = to.clone().sub(from).normalize().multiplyScalar(opt.speed || 120);
    if (opt.arc) { // 포물선: 목표에 떨어지도록 위로 쏨
      const dist = Math.hypot(to.x - from.x, to.z - from.z), T = dist / (opt.speed || 120);
      vel.set((to.x - from.x) / T, (to.y - from.y) / T + 0.5 * 30 * T, (to.z - from.z) / T);
    }
    B.proj.push({ m, vel, grav: opt.arc ? 30 : opt.grav || 0, dmg: opt.dmg, splash: opt.splash || 5, team: opt.team, src: opt.src, life: opt.life || 6, homing: opt.homing || null, trail: opt.trail });
  }
  function boom(p, size, dmg, team, src, visualOnly) {
    if (B.fx.length < 60) {
      const m = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.9 }));
      m.position.copy(p); m.scale.setScalar(0.5); B.scene.add(m);
      B.fx.push({ m, t: 0, dur: 0.6, size });
    }
    if (visualOnly || !dmg) return;
    const rad = size;
    for (const e of B.ents) {
      if (!e.alive || e.team === team) continue;
      if (e === B.hero && B.ctrl !== B.hero) continue;
      segPoint(e, p, t3);
      const d = t3.distanceTo(p) - e.r;
      if (d < rad) damage(e, dmg * (1 - Math.max(0, d) / rad * 0.6), "boom", src);
    }
    const cd = B.cam.position.distanceTo(p);
    if (cd < 60) B.shake = Math.max(B.shake, (1 - cd / 60) * 0.6);
  }

  // ───────────── 내 공격 ─────────────
  function muzzle(out) {
    const h = B.hero.g.position;
    return out.set(h.x - Math.cos(B.yaw) * 0.5, 2.1, h.z + Math.sin(B.yaw) * 0.5).add(t3.set(Math.sin(B.yaw), 0, Math.cos(B.yaw)).multiplyScalar(1.2));
  }
  function heroFire(dt) {
    const g = B.gun;
    B.fireCd -= dt; B.glCd -= dt;
    if (B.reloadT > 0) { B.reloadT -= dt; if (B.reloadT <= 0) B.ammo = g.mag; return; }
    if (!B.mouse || B.fireCd > 0) return;
    if (B.ammo <= 0) { reload(); return; }
    B.fireCd = 60 / g.rpm; B.ammo--;
    const mz = muzzle(new V3());
    if (g.explosive) {
      const a = aimPoint(g.range * 2);
      let homing = null;
      if (g.homing) homing = bestTarget(a.o, a.d, 0.5, 600, (e) => e.kind !== "sol");
      shoot(mz, a.p, { speed: 90, dmg: g.dmg, splash: GUN[B.cfg.me.heroGun].id === "m32" ? 6 : 8, team: 0, src: "me", homing, size: 0.4, color: 0xff8844, life: 7 });
    } else {
      const o = new V3(), d0 = new V3(); aimRay(o, d0);
      const spread = g.spread * (B.zoom ? 0.45 : 1) * (keys.ShiftLeft ? 1.5 : 1);
      for (let i = 0; i < g.pellets; i++) {
        const d = d0.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
        const h = rayHit(o, d, g.range * 1.2, 0);
        const end = o.clone().add(d.multiplyScalar(h.t));
        if (h.e) {
          const fall = h.t > g.range ? 0.5 : 1;
          damage(h.e, g.dmg * fall * 1.4, "bullet", "me");
        }
        tracer(mz, end, 0.05);
      }
    }
    if (B.ammo <= 0) reload();
  }
  function grenade() {
    if (!B.gun.gl || B.glCd > 0 || B.ctrl !== B.hero) return;
    B.glCd = 1.4;
    const a = aimPoint(150);
    shoot(muzzle(new V3()), a.p, { speed: 60, arc: true, dmg: 220, splash: 7, team: 0, src: "me", size: 0.3, color: 0x88ff66 });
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
      const from = v.tur.localToWorld(new V3(0, 0.05, 5.4));
      shoot(from, a.p, { speed: 160, dmg: v.dmg * 1.6, splash: 8, team: 0, src: v, size: 0.4 });
    }
    if (v.kind === "ship") {
      if (B.mouse && v.cd <= 0) { v.cd = 1.2; const a = aimPoint(900); shoot(v.g.position.clone().setY(5), a.p, { speed: 200, dmg: v.dmg * 1.6, splash: 11, team: 0, src: v, size: 0.6 }); }
      if (B.right && v.mcd <= 0) {
        v.mcd = 2.5; const a = aimPoint(900);
        const tgt = bestTarget(a.o, a.d, 0.6, 900);
        shoot(v.g.position.clone().setY(8), a.p, { speed: 110, dmg: v.dmg * 2, splash: 12, team: 0, src: v, homing: tgt, size: 0.5, color: 0xffffff, life: 9 });
      }
    }
    if (v.kind === "jet") {
      const o = new V3(), d = new V3(); aimRay(o, d);
      if (B.mouse && v.cd <= 0) {
        v.cd = 0.07;
        const dd = d.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.012)).normalize();
        const h = rayHit(o.clone().add(d.clone().multiplyScalar(6)), dd, 500, 0);
        if (h.e) damage(h.e, v.dmg * 0.35, h.e.kind === "jet" ? "boom" : "bullet", v);
        tracer(o.clone().add(d.clone().multiplyScalar(6)), o.clone().add(dd.multiplyScalar(h.t + 6)), 0.05);
      }
      if (B.right && v.mcd <= 0) {
        v.mcd = 0.9;
        const tgt = bestTarget(o, d, 0.35, 700);
        shoot(o.clone().add(d.clone().multiplyScalar(8)), o.clone().add(d.clone().multiplyScalar(300)), { speed: 150, dmg: v.dmg * 2, splash: 9, team: 0, src: v, homing: tgt, size: 0.4, color: 0xffffff, life: 6 });
      }
      if (keys.Space && v.bcd <= 0) {
        v.bcd = 0.5;
        const b = { m: new THREE.Mesh(GEO.sph, projMat(0x333333)), vel: d.clone().multiplyScalar(v.spd * v.thr * 0.8), grav: 20, dmg: v.dmg * 2.5, splash: 15, team: 0, src: v, life: 12 };
        b.m.scale.set(0.6, 0.6, 1.4); b.m.position.copy(v.g.position).y -= 2; B.scene.add(b.m); B.proj.push(b);
      }
    }
  }
  function musou() {
    if (B.musou < 100) { addLog("무쌍 게이지가 아직 다 안 찼어요"); return; }
    B.musou = 0;
    const p = B.ctrl.g.position.clone(); p.y = Math.max(1, p.y);
    const r = B.ctrl.kind === "hero" ? 32 : 45;
    const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(p).setY(1); B.scene.add(ring);
    B.fx.push({ m: ring, t: 0, dur: 0.8, size: r, ring: true });
    for (const e of B.ents) {
      if (!e.alive || e.team === 0) continue;
      const d = e.g.position.distanceTo(p);
      if (d < r + e.r) { damage(e, e.kind === "sol" ? 999 : 500, "boom", "me"); if (e.alive && e.kind === "sol") e.g.position.add(t1.copy(e.g.position).sub(p).setY(0).normalize().multiplyScalar(8)); }
    }
    addLog("무쌍 난무!! ⚡");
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
    p.y = 0;
    B.nukeT = 3; B.nukeAt = p; B.nukeKt = n.kt;
    addLog(`☢️ ${n.name} 발사! 3초 뒤에 떨어져요!`);
    $("#center").textContent = `☢️ ${n.name} 발사!`;
  }
  function nukeBlast() {
    const p = B.nukeAt, R0 = nukeRadius(B.nukeKt);
    $("#flash").style.transition = "none"; $("#flash").style.opacity = 1;
    setTimeout(() => { if (B) { $("#flash").style.transition = "opacity 2.5s"; $("#flash").style.opacity = 0; } }, 80);
    const fire = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true }));
    fire.position.copy(p); B.scene.add(fire);
    B.fx.push({ m: fire, t: 0, dur: 2.2, size: R0, nuke: true });
    const stem = new THREE.Mesh(GEO.cyl, new THREE.MeshLambertMaterial({ color: 0x8a7a6a, transparent: true }));
    stem.position.copy(p); B.scene.add(stem);
    const cap = new THREE.Mesh(GEO.sph, new THREE.MeshLambertMaterial({ color: 0xa08470, transparent: true, emissive: 0x552200 }));
    cap.position.copy(p); B.scene.add(cap);
    B.fx.push({ m: stem, t: 0, dur: 8, size: R0, stem: true }, { m: cap, t: 0, dur: 8, size: R0, cap: true });
    let n = 0;
    for (const e of B.ents) {
      if (!e.alive || e.team === 0) continue;
      const d = Math.hypot(e.g.position.x - p.x, e.g.position.z - p.z);
      if (d < R0 + e.r) { damage(e, 1e7, "boom", "me"); n++; }
    }
    // 핵 반경 안의 남은 적 지원병도 사라짐
    const pool = Math.min(B.enemyPool, Math.round(B.enemyPool * Math.min(1, R0 / 250)));
    B.enemyPool -= pool; B.kills += pool;
    addLog(`☢️ 핵폭발! 적 ${n + pool}명/대를 없앴어요`);
    $("#center").textContent = "";
    B.shake = 1.5;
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
    if (d < 0.5) return;
    p.x += (dx / d) * spd * dt; p.z += (dz / d) * spd * dt;
    e.yaw = Math.atan2(dx, dz);
  }
  function aiSoldier(e, dt) {
    e.rt -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) { e.rt = rand(0.5, 1); e.tgt = nearest(e, 130, groundT); }
    const p = e.g.position;
    const range = Math.min(e.gun.range, e.gun.explosive ? 120 : 100);
    if (e.tgt) {
      const tp = e.tgt.g.position, d = Math.hypot(tp.x - p.x, tp.z - p.z);
      if (d > range * 0.7) moveTo(e, tp.x, tp.z, e.spd, dt); else e.yaw = Math.atan2(tp.x - p.x, tp.z - p.z);
      e.cd -= dt;
      if (e.cd <= 0 && d < range) {
        const from = t2.set(p.x, 1.7 * (e.kind === "sol" ? 1 : 1.3), p.z);
        if (e.gun.explosive) {
          e.cd = rand(3.5, 5);
          shoot(from.clone(), center(e.tgt, new V3()), { speed: 70, dmg: e.gun.dmg * 0.6, splash: 6, team: e.team, src: e, size: 0.35, color: 0xff8844 });
        } else {
          e.cd = e.kind === "boss" ? rand(0.3, 0.6) : rand(1.0, 2.0);
          const chance = (0.15 + 0.45 * (1 - d / range)) * (e.tgt === B.hero ? 0.7 : 1);
          const tc = center(e.tgt, new V3());
          if (Math.random() < chance) { damage(e.tgt, e.gun.dmg * e.gun.pellets * (e.gun.pellets > 1 ? 0.5 : 1) * (e.kind === "boss" ? 2 : 1), "bullet", e); tracer(from, tc, 0.05); }
          else tracer(from, tc.add(t3.set(rand(-3, 3), rand(-1, 2), rand(-3, 3))), 0.05);
        }
      }
    } else {
      const hq = e.team ? B.myHQ : B.enHQ;
      if (hq.alive) moveTo(e, hq.g.position.x, e.kind === "boss" ? 0 : e.lz * 0.5, e.spd, dt);
    }
    p.x = clamp(p.x, MINX + 2, SEA - 6); p.z = clamp(p.z, MINZ, MAXZ);
    e.g.rotation.y = e.yaw;
    // 걷는 모습
    e.g.position.y = Math.abs(Math.sin(B.time * 9 + e.lz)) * 0.12;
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
    if (d > 70) { p.x += Math.sin(e.yaw) * e.spd * dt; p.z += Math.cos(e.yaw) * e.spd * dt; }
    e.ty = want - e.yaw;
    e.cd -= dt;
    if (e.tgt && d < 200 && e.cd <= 0) {
      e.cd = rand(3, 4.5);
      const from = e.tur.localToWorld(new V3(0, 0.05, 5.4));
      const to = center(e.tgt, new V3()).add(t3.set(rand(-3, 3), 0, rand(-3, 3)));
      shoot(from, to, { speed: 110, dmg: e.dmg, splash: 7, team: e.team, src: e, size: 0.4 });
    }
    p.x = clamp(p.x, MINX + 4, SEA - 8); p.z = clamp(p.z, MINZ, MAXZ);
  }
  function aiJet(e, dt) {
    e.rt -= dt; e.mcd -= dt; e.cd -= dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) {
      e.rt = rand(2, 4);
      e.tgt = nearest(e, 450, (o) => o.kind === "jet") || (Math.random() < 0.8 ? nearest(e, 600, (o) => o.kind !== "jet") : null);
    }
    const p = e.g.position;
    let want = new V3();
    if (e.evade > 0) { e.evade -= dt; want.set(e.team ? 250 : -120, 110, Math.sin(B.time * 0.3 + e.r) * 150); }
    else if (e.tgt) { want.copy(e.tgt.g.position); if (e.tgt.kind !== "jet") want.y += 28; }
    else want.set((e.team ? 150 : -60) + Math.cos(B.time * 0.25 + e.lz) * 160, 90, Math.sin(B.time * 0.25 + e.r) * 140);
    if (p.x < MINX - 50 || p.x > MAXX || Math.abs(p.z) > MAXZ + 60) want.set(0, 100, 0);
    const dx = want.x - p.x, dy = want.y - p.y, dz = want.z - p.z, hd = Math.hypot(dx, dz);
    const wy = Math.atan2(dx, dz), wp = clamp(Math.atan2(dy, hd), -0.6, 0.6);
    const dyaw = clamp(angDiff(e.yaw, wy), -1.0 * dt, 1.0 * dt);
    e.yaw += dyaw; e.pitch += clamp(wp - e.pitch, -0.8 * dt, 0.8 * dt);
    e.roll += (clamp(-dyaw / dt * 0.8, -1, 1) - e.roll) * Math.min(1, dt * 3);
    flyJet(e, dt);
    if (e.tgt && !e.evade) {
      center(e.tgt, t1).sub(p); const dist = t1.length();
      const fwd = t2.set(Math.sin(e.yaw) * Math.cos(e.pitch), Math.sin(e.pitch), Math.cos(e.yaw) * Math.cos(e.pitch));
      const ang = t1.dot(fwd) / dist;
      if (dist < 260 && ang > 0.9) {
        if (e.mcd <= 0) { e.mcd = rand(2.5, 4); shoot(p.clone(), center(e.tgt, new V3()), { speed: 130, dmg: e.dmg * 1.6, splash: 8, team: e.team, src: e, homing: e.tgt, size: 0.4, color: 0xffffff, life: 6 }); }
        if (e.cd <= 0) { e.cd = 0.3; const tc = center(e.tgt, new V3()); if (Math.random() < 0.45) damage(e.tgt, e.dmg * 0.25, e.tgt.kind === "jet" ? "boom" : "bullet", e); tracer(p.clone(), tc.add(t3.set(rand(-2, 2), rand(-2, 2), rand(-2, 2))), 0.05); }
      }
      if (e.tgt.kind !== "jet" && dist < 45) { e.evade = 2.5; }
    }
  }
  function flyJet(e, dt) {
    const p = e.g.position, sp = e.spd * (e.thr || 1);
    p.x += Math.sin(e.yaw) * Math.cos(e.pitch) * sp * dt;
    p.y += Math.sin(e.pitch) * sp * dt;
    p.z += Math.cos(e.yaw) * Math.cos(e.pitch) * sp * dt;
    if (p.y < 10) { p.y = 10; if (e.pitch < 0) e.pitch *= 0.5; }
    if (p.y > 260) p.y = 260;
    e.g.rotation.set(-e.pitch, e.yaw, e.roll);
  }
  function aiShip(e, dt) {
    const p = e.g.position;
    p.z += e.dir * e.spd * dt;
    if (p.z > 190) e.dir = -1; if (p.z < -190) e.dir = 1;
    e.yaw += clamp(angDiff(e.yaw, e.dir > 0 ? 0 : Math.PI), -0.4 * dt, 0.4 * dt);
    e.rt -= dt; e.cd -= dt; e.mcd = (e.mcd || 0) - dt;
    if (e.rt <= 0 || (e.tgt && !e.tgt.alive)) { e.rt = rand(1.5, 2.5); e.tgt = nearest(e, 480, (o) => o.kind !== "jet"); }
    if (e.tgt && e.cd <= 0) {
      e.cd = rand(3.5, 5);
      const to = center(e.tgt, new V3()).add(t3.set(rand(-6, 6), 0, rand(-6, 6)));
      shoot(p.clone().setY(5), to, { speed: 150, dmg: e.dmg, splash: 9, team: e.team, src: e, size: 0.55 });
    }
    if (e.mcd <= 0) { // 대공포
      e.mcd = 1.2;
      const j = nearest(e, 220, (o) => o.kind === "jet");
      if (j) { tracer(p.clone().setY(8), center(j, new V3()), 0.08); if (Math.random() < 0.3) damage(j, 40, "boom", e); }
    }
  }
  function aiBoth(e, dt) { // 사람이 조종 안 하는 유닛
    if (e.kind === "sol" || e.kind === "boss") aiSoldier(e, dt);
    else if (e.kind === "tank") aiTank(e, dt);
    else if (e.kind === "jet") aiJet(e, dt);
    else if (e.kind === "ship") aiShip(e, dt);
    if (e.kind === "tank") { e.g.rotation.y = e.yaw; e.tur.rotation.y = e.ty || 0; }
    if (e.kind === "ship") { e.g.rotation.y = e.yaw; e.g.position.y = e.sub ? -0.5 + Math.sin(B.time) * 0.2 : Math.sin(B.time + e.r) * 0.25; }
  }

  // ───────────── 내가 조종 ─────────────
  function controlHero(dt) {
    const e = B.hero, p = e.g.position;
    const f = t1.set(Math.sin(B.yaw), 0, Math.cos(B.yaw)), r = t2.set(-Math.cos(B.yaw), 0, Math.sin(B.yaw));
    let mx = 0, mz = 0;
    if (keys.KeyW) { mx += f.x; mz += f.z; } if (keys.KeyS) { mx -= f.x; mz -= f.z; }
    if (keys.KeyD) { mx += r.x; mz += r.z; } if (keys.KeyA) { mx -= r.x; mz -= r.z; }
    const l = Math.hypot(mx, mz);
    const spd = keys.ShiftLeft || keys.ShiftRight ? 17 : 10;
    if (l) { p.x += (mx / l) * spd * dt; p.z += (mz / l) * spd * dt; }
    e.vy = (e.vy || 0) - 30 * dt; e.jy = (e.jy || 0) + e.vy * dt;
    if (e.jy <= 0) { e.jy = 0; e.vy = 0; if (keys.Space) e.vy = 11; }
    p.x = clamp(p.x, MINX + 2, SEA - 6); p.z = clamp(p.z, MINZ, MAXZ);
    p.y = e.jy + (l && !e.jy ? Math.abs(Math.sin(B.time * 12)) * 0.15 : 0);
    e.g.rotation.y = B.yaw;
    B.zoom = B.right;
    if (keys.KeyG) grenade();
    heroFire(dt);
    // 회복
    B.hurtT += dt;
    if (B.hurtT > 3) e.hp = Math.min(e.maxhp, e.hp + 12 * dt);
  }
  function controlVehicle(dt) {
    const v = B.ctrl, p = v.g.position;
    if (v.kind === "tank") {
      const sp = v.spd * 1.5;
      if (keys.KeyA) v.yaw += 1.3 * dt; if (keys.KeyD) v.yaw -= 1.3 * dt;
      const fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 0.6 : 0);
      p.x += Math.sin(v.yaw) * sp * fw * dt; p.z += Math.cos(v.yaw) * sp * fw * dt;
      p.x = clamp(p.x, MINX + 4, SEA - 8); p.z = clamp(p.z, MINZ, MAXZ);
      v.g.rotation.y = v.yaw; v.tur.rotation.y = B.yaw - v.yaw;
      B.zoom = B.right;
    } else if (v.kind === "ship") {
      if (keys.KeyA) v.yaw += 0.5 * dt; if (keys.KeyD) v.yaw -= 0.5 * dt;
      const fw = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 0.5 : 0);
      p.x += Math.sin(v.yaw) * v.spd * 2 * fw * dt; p.z += Math.cos(v.yaw) * v.spd * 2 * fw * dt;
      p.x = clamp(p.x, SEA + 20, MAXX); p.z = clamp(p.z, MINZ - 40, MAXZ + 40);
      v.g.rotation.y = v.yaw; v.g.position.y = v.sub ? -0.5 : Math.sin(B.time) * 0.25;
    } else if (v.kind === "jet") {
      if (keys.KeyW) v.thr = Math.min(1.7, v.thr + dt * 0.6);
      if (keys.KeyS) v.thr = Math.max(0.45, v.thr - dt * 0.6);
      if (keys.KeyA) { v.yaw += 1.1 * dt; v.roll = Math.min(1, v.roll + dt * 2); }
      if (keys.KeyD) { v.yaw -= 1.1 * dt; v.roll = Math.max(-1, v.roll - dt * 2); }
      v.roll *= 1 - Math.min(1, dt * 2);
      flyJet(v, dt);
      const p2 = v.g.position;
      if (p2.x < MINX - 150 || p2.x > MAXX + 150 || Math.abs(p2.z) > MAXZ + 150) { v.yaw += angDiff(v.yaw, Math.atan2(-p2.x, -p2.z)) * dt * 2; if (!B.warnT || B.time - B.warnT > 3) { B.warnT = B.time; addLog("전장 밖이에요! 돌아가요"); } }
    }
    vehicleFire(dt);
  }
  function updateCamera(dt) {
    const c = B.ctrl, cam = B.cam;
    const fov = B.zoom ? (c === B.hero ? 70 / B.gun.zoom : 35) : 70;
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
    if (c.kind === "jet") {
      const f = t1.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
      const s = c.v.note === "폭격기" ? 2 : 1;
      cam.position.copy(c.g.position).addScaledVector(f, -22 * s).add(t2.set(0, 6 * s, 0));
      cam.up.set(0, 1, 0);
      cam.lookAt(t3.copy(c.g.position).addScaledVector(f, 40));
    } else {
      const f = t1.set(Math.sin(B.yaw) * Math.cos(B.pitch), Math.sin(B.pitch), Math.cos(B.yaw) * Math.cos(B.pitch));
      const base = t2.copy(c.g.position);
      let dist, up, side = 0;
      if (c === B.hero) { dist = B.zoom ? 3 : 8.5; up = 3.4; side = 2.2; }
      else if (c.kind === "tank") { dist = 16; up = 6; }
      else { dist = c.len > 20 ? 70 : 48; up = 14; }
      base.y += up;
      const rx = -Math.cos(B.yaw), rz = Math.sin(B.yaw);
      cam.position.copy(base).addScaledVector(f, -dist); cam.position.x += rx * side; cam.position.z += rz * side;
      if (cam.position.y < 0.6) cam.position.y = 0.6;
      cam.lookAt(t3.copy(base).addScaledVector(f, 50).add(t1.set(rx * side, 0, rz * side)));
    }
    if (B.shake > 0) { cam.position.x += rand(-1, 1) * B.shake; cam.position.y += rand(-1, 1) * B.shake; B.shake = Math.max(0, B.shake - dt * 1.5); }
  }

  // ───────────── 한 프레임 ─────────────
  function loop() {
    if (!B) return;
    B.raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - B.last) / 1000); B.last = now;
    if (!B.paused || B.over) step(B.paused && B.over ? dt * 0.3 : dt);
    updateCamera(dt);
    R.render(B.scene, B.cam);
  }
  function step(dt) {
    B.time += dt;
    if (!B.over) {
      if (B.ctrl === B.hero) controlHero(dt); else { controlVehicle(dt); B.hero.g.position.copy(B.ctrl.g.position); B.hero.g.position.y = 0; }
      B.musou = Math.min(100, B.musou + dt * 1.2);
    }
    for (const e of B.ents) {
      if (!e.alive) { if (e.dead > 0) { e.dead -= dt; if (e.dead <= 0) e.g.visible = false; } continue; }
      if (e === B.ctrl || e === B.hero || e.kind === "hq") continue;
      aiBoth(e, dt);
    }
    // 지원군
    B.spawnT -= dt;
    if (B.spawnT <= 0 && !B.over) {
      B.spawnT = 1;
      let a = 0, n = 0;
      for (const e of B.ents) if (e.alive && e.kind === "sol") e.team ? n++ : a++;
      for (let i = 0; a + i < ALLY_CAP && B.allyPool > 0 && i < 4; i++) { B.allyPool--; soldier(0, MINX + rand(50, 90), rand(-80, 80), B.cfg.me.armyGun); }
      for (let i = 0; n + i < ENEMY_CAP && B.enemyPool > 0 && i < 5; i++) { B.enemyPool--; soldier(1, rand(170, 225), rand(-120, 120), B.cfg.enemy.armyGun); }
      // 죽은 유닛 정리
      if (B.ents.length > 260) B.ents = B.ents.filter((e) => { if (!e.alive && !e.g.visible) { B.scene.remove(e.g); return false; } return true; });
      // 이겼나?
      const enemyLeft = B.enemyPool + B.ents.filter((e) => e.alive && e.team === 1 && e.kind !== "hq").length;
      if (enemyLeft === 0 && !B.over) end(true, "적군을 모두 물리쳤어요!");
    }
    // 핵
    if (B.nukeT > 0) { B.nukeT -= dt; if (B.nukeT <= 0) nukeBlast(); else $("#center").textContent = `☢️ 핵폭발까지 ${Math.ceil(B.nukeT)}초`; }
    // 포탄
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
      if (q.trail) tracer(prev, q.m.position, 0.2);
      let hit = q.m.position.y <= (q.m.position.x > SEA ? 0.05 : 0) || q.life <= 0;
      if (!hit) for (const e of B.ents) {
        if (!e.alive || e.team === q.team) continue;
        if (e === B.hero && B.ctrl !== B.hero) continue;
        segPoint(e, q.m.position, t3);
        if (t3.distanceToSquared(q.m.position) < (e.r + 0.6) ** 2) { hit = true; break; }
      }
      if (hit) {
        if (q.life > 0 || q.homing) boom(q.m.position.clone(), q.splash, q.dmg, q.team, q.src);
        B.scene.remove(q.m); B.proj.splice(i, 1);
      }
    }
    // 폭발 효과
    for (let i = B.fx.length - 1; i >= 0; i--) {
      const f = B.fx[i]; f.t += dt; const k = f.t / f.dur;
      if (f.ring) { f.m.scale.setScalar(1 + k * f.size); f.m.material.opacity = 1 - k; }
      else if (f.nuke) { f.m.scale.setScalar(Math.min(1, k * 2.5) * f.size); f.m.material.opacity = 1 - k; }
      else if (f.stem) { const h = Math.min(1, k * 2) * f.size * 1.6; f.m.scale.set(f.size * 0.12, h, f.size * 0.12); f.m.position.y = h / 2; f.m.material.opacity = Math.min(1, (1 - k) * 2); }
      else if (f.cap) { const h = Math.min(1, k * 2) * f.size * 1.6; const s = f.size * (0.25 + Math.min(1, k * 2) * 0.35); f.m.scale.set(s, s * 0.6, s); f.m.position.y = h; f.m.material.opacity = Math.min(1, (1 - k) * 2); }
      else { f.m.scale.setScalar(0.5 + k * f.size); f.m.material.opacity = 0.9 * (1 - k); }
      if (k >= 1) { B.scene.remove(f.m); f.m.material.dispose(); B.fx.splice(i, 1); }
    }
    // 총알 선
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

  // ───────────── 화면 표시 ─────────────
  function addLog(t) { if (!B) return; B.log.push({ t, at: B.time }); if (B.log.length > 6) B.log.shift(); }
  function hud() {
    const c = B.ctrl;
    $("#hHp").style.width = Math.max(0, (B.hero.hp / B.hero.maxhp) * 100) + "%";
    $("#hMu").style.width = B.musou + "%";
    let ea = 0, aa = 0, ev = 0, av = 0;
    for (const e of B.ents) if (e.alive) { if (e.kind === "sol" || e.kind === "boss") e.team ? ea++ : aa++; else if (e.kind !== "hq" && e.kind !== "hero") e.team ? ev++ : av++; }
    $("#hScore").textContent = `쓰러뜨린 적 ${B.kills}`;
    $("#hEnemy").textContent = `적: 병사 ${ea + B.enemyPool}명 · 차량 ${ev}대 · 본부 ${Math.max(0, Math.ceil((B.enHQ.hp / B.enHQ.maxhp) * 100))}%`;
    $("#hAlly").textContent = `우리: 병사 ${aa + B.allyPool}명 · 차량 ${av}대 · 본부 ${Math.max(0, Math.ceil((B.myHQ.hp / B.myHQ.maxhp) * 100))}%`;
    if (c === B.hero) {
      $("#hAmmo").textContent = B.reloadT > 0 ? "재장전 중..." : `${B.ammo} / ${B.gun.mag}`;
      $("#hGun").textContent = GUN[B.cfg.me.heroGun].name + (B.gun.gl ? " · 유탄(G)" : "");
      $("#hVeh").innerHTML = "🚶 걸어서 싸우는 중";
    } else {
      $("#hAmmo").textContent = `${c.v.name}`;
      $("#hGun").textContent = c.kind === "jet" ? `속도 ${Math.round(c.spd * c.thr * 3.6)}km/h · 높이 ${Math.round(c.g.position.y)}m` : c.cd > 0 ? "장전 중..." : "발사 준비!";
      $("#hVeh").innerHTML = `${VTYPE[c.kind]} 체력 <div class="hb" style="width:200px"><i style="width:${Math.max(0, (c.hp / c.maxhp) * 100)}%"></i></div>`;
    }
    $("#hNuke").textContent = B.nukes.length ? `☢️ 핵무기 ${B.nukes.length}개 (N)` : "";
    $("#log").innerHTML = B.log.filter((l) => B.time - l.at < 6).map((l) => esc(l.t)).join("<br>");
    const help = {
      hero: "WASD 이동 · 마우스 조준 · 왼쪽 클릭 쏘기 · 오른쪽 클릭 확대 · R 재장전 · Space 점프 · Shift 달리기 · G 유탄 · Q 무쌍 · N 핵 · E/2/3/4 차량 타기 · T 군대에 맡기기 · Esc 멈춤",
      tank: "W/S 앞뒤 · A/D 회전 · 마우스 포탑 · 왼쪽 클릭 주포 · 오른쪽 클릭 확대 · Q 무쌍 · E/1 내리기",
      jet: "마우스 기수 · W/S 속도 · A/D 방향 · 왼쪽 클릭 기관포 · 오른쪽 클릭 미사일 · Space 폭탄 · E/1 내리기",
      ship: "W/S 앞뒤 · A/D 방향 · 왼쪽 클릭 함포 · 오른쪽 클릭 미사일 · E/1 내리기",
    };
    $("#help").textContent = help[c === B.hero ? "hero" : c.kind];
    $("#scope").style.display = c === B.hero && B.zoom && B.gun.zoom >= 4 ? "block" : "none";
    // 작은 지도
    const g = $("#mini").getContext("2d"), W = 170, H = 130;
    g.clearRect(0, 0, W, H);
    const mx = (x) => ((x - MINX) / (MAXX - MINX)) * W, mz = (z) => ((z - MINZ) / (MAXZ - MINZ)) * H;
    g.fillStyle = "#1f6aa588"; g.fillRect(mx(SEA), 0, W - mx(SEA), H);
    for (const e of B.ents) {
      if (!e.alive) continue;
      const big = e.kind !== "sol";
      g.fillStyle = e.team ? "#ff5050" : "#60c0ff";
      const s = e.kind === "hq" ? 6 : big ? 3.5 : 2;
      g.fillRect(mx(e.g.position.x) - s / 2, mz(e.g.position.z) - s / 2, s, s);
    }
    g.fillStyle = "#ffd23f"; const cp = B.ctrl.g.position; g.beginPath(); g.arc(mx(cp.x), mz(cp.z), 4, 0, 7); g.fill();
  }

  // ───────────── 군대에 맡기기 / 끝 ─────────────
  function delegate() {
    if (B.over) return;
    const alive = (team, kinds) => B.ents.filter((e) => e.alive && e.team === team && kinds.includes(e.kind));
    const me = { soldiers: alive(0, ["sol"]).length + B.allyPool, armyGun: B.cfg.me.armyGun, heroGun: B.cfg.me.heroGun, veh: alive(0, ["tank", "jet", "ship"]).map((e) => e.v.id), nukes: B.nukes.slice() };
    const en = { soldiers: alive(1, ["sol"]).length + B.enemyPool, armyGun: B.cfg.enemy.armyGun, heroGun: B.boss.alive ? B.cfg.enemy.heroGun : B.cfg.enemy.armyGun, veh: alive(1, ["tank", "jet", "ship"]).map((e) => e.v.id) };
    // 본부가 많이 부서졌으면 유리
    en.soldiers = Math.round(en.soldiers * (0.4 + 0.6 * B.enHQ.hp / B.enHQ.maxhp));
    const r = autoResolve(me, en);
    B.usedNukes.push(...B.nukes); B.nukes = [];
    B.kills += r.kills; B.lost += r.lostSoldiers;
    addLog("남은 전투를 군대에게 맡겼어요!");
    end(r.won, r.won ? "군대가 이겼어요!" : "군대가 졌어요...");
  }
  function end(won, why) {
    if (B.over) return;
    B.over = true; B.mouse = false;
    $("#pause").classList.remove("on");
    $("#center").innerHTML = `${won ? "🏆 승리!" : "😢 패배..."}<div style="font-size:18px;margin-top:6px">${esc(why)}</div>`;
    if (document.pointerLockElement) document.exitPointerLock();
    const res = { won, time: Math.round(B.time), kills: B.kills, lostSoldiers: Math.min(B.cfg.me.soldiers, B.lost), usedNukes: B.usedNukes.slice() };
    setTimeout(() => {
      cancelAnimationFrame(B.raf);
      const cb = B.onEnd;
      B.scene.traverse((o) => { if (o.material && o.material !== B.trLines.material && !Object.values(M).includes(o.material) && !Object.values(PMAT).includes(o.material)) o.material.dispose(); });
      B.extra.forEach((x) => x.dispose && x.dispose());
      B = null;
      for (const k in keys) keys[k] = false;
      $("#center").textContent = "";
      cb(res);
    }, 2600);
  }

  // 시험용: 화면이 숨겨져 있어도 시간을 흘려 보낼 수 있게
  function simulate(sec, dt) { dt = dt || 1 / 30; for (let t = 0; t < sec && B && !B.over; t += dt) { step(dt); updateCamera(dt); } if (B) R.render(B.scene, B.cam); }
  return { start, simulate, get state() { return B; } };
})();
