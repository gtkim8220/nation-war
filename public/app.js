// 나라 전쟁 - 본부(나라 관리, 상점, 세계 지도, 결투, 온라인)
"use strict";
const $ = (s) => document.querySelector(s);
const won = (n) => Math.round(n).toLocaleString("ko-KR") + "원";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SAVE_KEY = "nation-war-save-v1";
const START_MONEY = 10000, WIN_MONEY = 15000, TAX_PER_REGION = 50, TAX_EVERY = 30000;
const SOLDIER_PRICE = 300, MAX_SOLDIERS = 500;
const MAX_DEPLOY = { tank: 6, jet: 6, ship: 4 };
const COLORS = ["#2e7dff", "#00c2a8", "#ff4fa3", "#ffd400", "#b04ce0", "#f2f2f2", "#00e676", "#ff5722"];

let S = null; // 저장되는 나라 상태
let pickedColor = COLORS[0];

// ───────────────────────── 저장 ─────────────────────────
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} netDirty = true; }
function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
// 나라 이름이 대한민국이면 시오의 축복 (나라마다 한 번만)
const BLESS_NAME = "대한민국", BLESS_MONEY = 5000000 * 10000; // 5,000,000만 원
function bless() {
  if (S.blessed || S.name.normalize("NFC").replace(/\s/g, "") !== BLESS_NAME) return false;
  S.blessed = true; S.money += BLESS_MONEY; save(); return true;
}
function blessModal() {
  SFX.play("win"); addNews("✨", `${S.name}이(가) 시오의 축복을 받았어요!`); refresh();
  modal(`<h2>✨ 시오의 축복 ✨</h2><div class="s" style="font-size:16px;line-height:1.8">${esc(S.name)}에 시오의 축복이 내렸어요!<br><b class="money" style="font-size:22px">+5,000,000만 원</b><br>(${won(BLESS_MONEY)})</div><div class="btns"><button class="main" id="mBless">고마워요!</button></div>`);
  $("#mBless").onclick = () => { closeModal(); refresh(); };
}
function newState(name, color) {
  return {
    v: 1, stage: STAGE_NO, name, color, money: START_MONEY, soldiers: 20, wins: 0, losses: 0,
    guns: { glock17: { att: [], eq: {} }, ak47: { att: [], eq: {} } }, heroGun: "glock17", armyGun: "ak47",
    veh: {}, nukes: {}, owner: MAP.regions.map((r) => r.home),
    nations: stageNations(STAGE_NO),
    vassals: [], vassalOf: "", lastTax: Date.now(),
  };
}

// ───────────────────────── 세계 지도 만들기 (단계마다 정해진 모양) ─────────────────────────
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function makeMap(stage) {
  const { conts, seed } = stageDef(stage);
  const W = 960, H = 560, CS = 4, GW = W / CS, GH = H / CS;
  const field = (x, y) => { let v = -1; for (const [cx, cy, rx, ry] of conts) v = Math.max(v, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2); return v + 0.13 * Math.sin(x * 0.045) * Math.cos(y * 0.055); };
  const land = (x, y) => field(x, y) > 0;
  const r = rng(seed);
  const seeds = [];
  for (let i = 0; i < 8000 && seeds.length < 48; i++) {
    const x = 20 + r() * (W - 40), y = 20 + r() * (H - 40);
    if (!land(x, y)) continue;
    if (seeds.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < 56 * 56)) continue;
    seeds.push({ x, y });
  }
  // 9개 나라 수도: 서로 멀리 떨어지게
  const caps = [seeds[0]];
  while (caps.length < 9) {
    let best = null, bd = -1;
    for (const s of seeds) { const d = Math.min(...caps.map((c) => (c.x - s.x) ** 2 + (c.y - s.y) ** 2)); if (d > bd) { bd = d; best = s; } }
    caps.push(best);
  }
  // 플레이어(0번)는 가장 왼쪽 위 수도
  caps.sort((a, b) => (a.x + a.y * 0.3) - (b.x + b.y * 0.3));
  const regions = seeds.map((s, i) => {
    let home = 0, bd = 1e12;
    caps.forEach((c, k) => { const d = (c.x - s.x) ** 2 + (c.y - s.y) ** 2; if (d < bd) { bd = d; home = k; } });
    return { x: s.x, y: s.y, home, capital: caps.includes(s), cx: 0, cy: 0, n: 0 };
  });
  const cell = new Int16Array(GW * GH).fill(-1);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const x = gx * CS + CS / 2, y = gy * CS + CS / 2;
    if (!land(x, y)) continue;
    let bi = 0, bd = 1e12;
    for (let i = 0; i < seeds.length; i++) { const d = (seeds[i].x - x) ** 2 + (seeds[i].y - y) ** 2; if (d < bd) { bd = d; bi = i; } }
    cell[gy * GW + gx] = bi;
    const R = regions[bi]; R.cx += x; R.cy += y; R.n++;
  }
  regions.forEach((R) => { if (R.n) { R.cx /= R.n; R.cy /= R.n; } else { R.cx = R.x; R.cy = R.y; } });
  // 이웃한 땅 (바다 건너 가까운 곳도 이웃으로)
  const adj = regions.map(() => new Set());
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const c = cell[gy * GW + gx]; if (c < 0) continue;
    const r = gx + 1 < GW ? cell[gy * GW + gx + 1] : -1, d = gy + 1 < GH ? cell[(gy + 1) * GW + gx] : -1;
    if (r >= 0 && r !== c) { adj[c].add(r); adj[r].add(c); }
    if (d >= 0 && d !== c) { adj[c].add(d); adj[d].add(c); }
  }
  regions.forEach((A, i) => regions.forEach((B, j) => { if (i !== j && (A.x - B.x) ** 2 + (A.y - B.y) ** 2 < 130 * 130 && adj[i].size < 3) { adj[i].add(j); adj[j].add(i); } }));
  return { W, H, CS, GW, GH, cell, regions, field, adj: adj.map((s) => [...s]) };
}
const MAP = makeMap(STAGE_NO);

const natColor = (i) => (i === 0 ? S.color : S.nations[i - 1].color);
const natName = (i) => (i === 0 ? S.name : S.nations[i - 1].name);
const regionsOf = (i) => S.owner.filter((o) => o === i).length;
let selNation = -1;

// 2D 지도 그림 (작은 지도, 전투 중 세계 상황에 써요)
const MAP2D = document.createElement("canvas"); MAP2D.width = 960; MAP2D.height = 560;
function labelRegion(k) {
  let sx = 0, sy = 0, n = 0;
  S.owner.forEach((o, i) => { if (o === k) { sx += MAP.regions[i].cx; sy += MAP.regions[i].cy; n++; } });
  if (!n) return -1;
  let bi = -1, bd = 1e12;
  S.owner.forEach((o, i) => { if (o === k) { const d = (MAP.regions[i].cx - sx / n) ** 2 + (MAP.regions[i].cy - sy / n) ** 2; if (d < bd) { bd = d; bi = i; } } });
  return bi;
}
function drawMap2D() {
  const g = MAP2D.getContext("2d");
  const { W, H, CS, GW, GH, cell, regions } = MAP;
  g.fillStyle = "#1a4a70"; g.fillRect(0, 0, W, H);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const c = cell[gy * GW + gx]; if (c < 0) continue;
    const o = S.owner[c];
    g.fillStyle = natColor(o); g.globalAlpha = selNation === o ? 1 : 0.85;
    g.fillRect(gx * CS, gy * CS, CS, CS);
  }
  g.globalAlpha = 1;
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const c = cell[gy * GW + gx]; if (c < 0) continue;
    const right = gx + 1 < GW ? cell[gy * GW + gx + 1] : -1, down = gy + 1 < GH ? cell[(gy + 1) * GW + gx] : -1;
    for (const [n, dx] of [[right, 1], [down, 0]]) {
      if (n === c) continue;
      const nat = n >= 0 && S.owner[n] !== S.owner[c];
      g.fillStyle = n < 0 ? "#0b2236" : nat ? "#ffffffd0" : "#00000030";
      if (dx) g.fillRect(gx * CS + CS - 1, gy * CS, nat ? 3 : 2, CS); else g.fillRect(gx * CS, gy * CS + CS - 1, CS, nat ? 3 : 2);
    }
  }
  regions.forEach((R) => { if (R.capital) { g.fillStyle = "#fff"; g.font = "bold 28px sans-serif"; g.textAlign = "center"; g.fillText("★", R.x, R.y + 9); } });
}
function drawMap() {
  drawMap2D();
  if (curTab === "map" && $("#hq").classList.contains("on")) { WorldMap.init($("#world3d")); WorldMap.select(selNation); WorldMap.refresh(); WorldMap.setVisible(true); }
}
WorldMap.onPick((k) => { selNation = k; drawMap2D(); renderNations(); });

// 전투 중 큰 지도 옆에 보이는 세계 상황
function drawWorldInset(g, w, h) {
  g.drawImage(MAP2D, 0, 0, w, h);
  const sx = w / MAP.W, sy = h / MAP.H, now = Date.now();
  for (let k = 0; k <= S.nations.length; k++) {
    const r = labelRegion(k); if (r < 0) continue;
    const R0 = MAP.regions[r];
    g.font = "bold 10px sans-serif"; g.textAlign = "center"; g.lineWidth = 3; g.strokeStyle = "#000c";
    g.strokeText(natName(k), R0.cx * sx, R0.cy * sy); g.fillStyle = k === 0 ? "#ffe9a8" : "#fff"; g.fillText(natName(k), R0.cx * sx, R0.cy * sy);
  }
  for (const a of LIVE.armies) {
    const k = Math.min(1, Math.max(0, (now - a.start) / a.dur));
    g.strokeStyle = a.color; g.setLineDash([3, 3]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(a.from.x * sx, a.from.y * sy); g.lineTo(a.to.x * sx, a.to.y * sy); g.stroke(); g.setLineDash([]);
    g.fillStyle = a.color; g.strokeStyle = "#fff"; g.beginPath(); g.arc((a.from.x + (a.to.x - a.from.x) * k) * sx, (a.from.y + (a.to.y - a.from.y) * k) * sy, 4, 0, 7); g.fill(); g.stroke();
  }
  for (const b of LIVE.battles) {
    g.strokeStyle = (now / 300) % 2 < 1 ? "#ff3b30" : "#ffd23f"; g.lineWidth = 2.5; g.beginPath(); g.arc(b.x * sx, b.y * sy, b.mine ? 10 : 7, 0, 7); g.stroke();
  }
}

// ───────────────────────── 단계 ─────────────────────────
// 한 번이라도 이긴 나라, 또는 땅이 하나도 없는 나라는 끝난 나라예요
const nationDone = (i) => S.nations[i - 1].beaten > 0 || regionsOf(i) === 0;
const stageDone = () => S.nations.filter((n, k) => nationDone(k + 1)).length;
const stageCleared = () => stageDone() === S.nations.length;
function stageStrip() {
  const first = Math.max(1, STAGE_NO - 3);
  return `<div class="stages">${[0, 1, 2, 3, 4].map((k) => { const n = first + k; return `<span class="${n < STAGE_NO ? "done" : n === STAGE_NO ? "now" : ""}" title="${stageDef(n).name}">${n < STAGE_NO ? "✅" : n === STAGE_NO ? stageDef(n).icon : "🔒"} ${n}단계</span>`; }).join("")}</div>`;
}
function stageClearModal() {
  const d = stageDef(STAGE_NO + 1);
  S.clearShown = true; save(); SFX.play("win"); addNews("🎉", `${S.name}이(가) ${STAGE_NO}단계를 깼어요!`);
  modal(`<h2>🎉 ${STAGE_NO}단계 클리어!</h2><div class="s" style="font-size:16px;line-height:1.8">${esc(STAGE.name)}의 모든 나라를 이겼어요!<br><br>
      <b>${d.icon} ${STAGE_NO + 1}단계: ${d.name}</b>이(가) 열렸어요.<br>• 새로운 세계 지도에서 더 강한 나라 8개와 싸워요.<br>• 돈, 병사, 총, 차량, 핵무기는 그대로 가져가요.<br>• 영토는 새 세계의 처음 땅에서 다시 시작해요.</div>
    <div class="btns"><button id="mStay">여기 더 있기</button><button class="main" id="mNext">${STAGE_NO + 1}단계로 가기 ▶</button></div>`);
  $("#mStay").onclick = () => { closeModal(); refresh(); };
  $("#mNext").onclick = nextStage;
}
function nextStage() {
  if (inBattle || !stageCleared()) return;
  const n = STAGE_NO + 1;
  S.stage = n; S.owner = makeMap(n).regions.map((r) => r.home); S.nations = stageNations(n); S.clearShown = false; S.lastTax = Date.now();
  save();
  // 새 지도로 다시 열고 바로 이어서 해요
  try { sessionStorage.setItem("nw-next", "1"); } catch (e) {}
  S = null; location.reload();
}
// 창이 떠 있거나 싸우는 중이면 기다렸다가 알려 줘요
function checkStage() {
  if (S.clearShown || inBattle || modalOpen || !$("#hq").classList.contains("on") || !stageCleared()) return;
  stageClearModal();
}

// ───────────────────────── 실시간 세계 상황 ─────────────────────────
const LIVE = { armies: [], battles: [], floats: [] };
const NEWS = [];
let liveId = 1;
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 10 ? "방금" : s < 60 ? s + "초 전" : Math.floor(s / 60) + "분 전"; };
function addNews(icon, text) {
  NEWS.unshift({ icon, text, at: Date.now() }); if (NEWS.length > 30) NEWS.pop();
  renderNews();
}
function renderNews() {
  const el = $("#news"); if (!el) return;
  el.innerHTML = `<h4>실시간 상황</h4>` + (NEWS.length ? NEWS.slice(0, 8).map((n) => `<div>${n.icon} ${esc(n.text)} <i>${ago(n.at)}</i></div>`).join("") : `<div class="muted">아직 조용해요...</div>`);
}
function floatText(r, text) {
  const R0 = MAP.regions[r]; if (!R0) return;
  const f = { id: liveId++, x: R0.cx, y: R0.cy, text, start: Date.now() };
  LIVE.floats.push(f); setTimeout(() => dropLive(LIVE.floats, f), 2300);
}
const regPt = (r) => ({ x: MAP.regions[r].cx, y: MAP.regions[r].cy });
function marchArmy(fromR, toR, color, label, dur) {
  const a = { id: liveId++, from: regPt(fromR), to: regPt(toR), color, label, start: Date.now(), dur };
  LIVE.armies.push(a); return a;
}
function dropLive(list, o) { const i = list.indexOf(o); if (i >= 0) list.splice(i, 1); }
// 나라 k의 땅 중에서 r에 가장 가까운 곳
function nearestOwned(k, r) {
  let bi = -1, bd = 1e12;
  S.owner.forEach((o, i) => { if (o === k) { const d = (MAP.regions[i].cx - MAP.regions[r].cx) ** 2 + (MAP.regions[i].cy - MAP.regions[r].cy) ** 2; if (d < bd) { bd = d; bi = i; } } });
  return bi;
}
// 나라 a와 b가 가장 가까이 맞닿은 곳: [a의 땅, b의 땅]
function frontline(a, b) {
  let best = null, bd = 1e12;
  S.owner.forEach((o, i) => {
    if (o !== b) return;
    const j = nearestOwned(a, i); if (j < 0) return;
    const d = (MAP.regions[i].cx - MAP.regions[j].cx) ** 2 + (MAP.regions[i].cy - MAP.regions[j].cy) ** 2;
    if (d < bd) { bd = d; best = [j, i]; }
  });
  return best;
}
// AI 나라끼리 전쟁 (18~32초마다, 동시에 2개까지)
let aiWars = 0;
function aiWar() {
  if (!S || aiWars >= 2) return;
  const alive = S.nations.map((n, k) => k + 1).filter((i) => regionsOf(i) > 0);
  if (alive.length < 2) return;
  const a = alive[Math.floor(Math.random() * alive.length)];
  // 이웃한 다른 AI 나라 땅 (내 땅은 결투로만 공격해요)
  const targets = [];
  S.owner.forEach((o, i) => { if (o === a) MAP.adj[i].forEach((j) => { const b = S.owner[j]; if (b !== a && b !== 0) targets.push([i, j]); }); });
  let pair = targets.length ? targets[Math.floor(Math.random() * targets.length)] : null;
  if (!pair) { const others = alive.filter((i) => i !== a); pair = frontline(a, others[Math.floor(Math.random() * others.length)]); }
  if (!pair) return;
  const [fromR, toR] = pair, b = S.owner[toR];
  const A = S.nations[a - 1], Bn = S.nations[b - 1];
  aiWars++;
  const army = marchArmy(fromR, toR, A.color, A.name, 8000);
  addNews("🪖", `${A.name} 군대가 ${Bn.name}(으)로 진군해요`);
  setTimeout(() => {
    dropLive(LIVE.armies, army);
    if (S.owner[toR] !== b || regionsOf(a) === 0) { aiWars--; return; } // 가는 동안 나라가 망했거나 땅 주인이 바뀌었어요
    const R0 = MAP.regions[toR];
    const bt = { id: liveId++, x: R0.cx, y: R0.cy, label: `${A.name} vs ${Bn.name}`, mine: false };
    LIVE.battles.push(bt);
    addNews("⚔️", `${A.name}와(과) ${Bn.name}의 전투가 시작됐어요!`);
    setTimeout(() => {
      dropLive(LIVE.battles, bt); aiWars--;
      if (S.owner[toR] !== b || regionsOf(a) === 0) return;
      const pw = (i) => { const n = S.nations[i - 1]; return n.lvl + n.beaten * 0.7 + regionsOf(i) * 0.15; };
      const pa = pw(a) * 1.1, pb = pw(b) * (R0.capital ? 1.3 : 1);
      if (Math.random() < pa / (pa + pb)) {
        S.owner[toR] = a;
        addNews("🏴", `${A.name}이(가) ${Bn.name}의 ${R0.capital ? "수도를" : "땅을"} 빼앗았어요!`);
        floatText(toR, `🏴 ${A.name} 점령!`);
        if (regionsOf(b) === 0) { Bn.alive = false; Bn.conqueredBy = a; addNews("💀", `${Bn.name}이(가) ${A.name}에게 멸망했어요!`); }
      } else {
        addNews("🛡️", `${Bn.name}이(가) ${A.name}의 공격을 막아냈어요`);
        floatText(toR, "🛡️ 방어 성공!");
      }
      save();
      if (curTab === "map" && !inBattle) { drawMap(); renderNations(); }
    }, 7000);
  }, 8000);
}

// ───────────────────────── 전력 계산 ─────────────────────────
function myPower() {
  let p = S.soldiers * gunPower(S.armyGun) + gunPower(S.heroGun) * 15;
  for (const id in S.veh) p += vehPower(VEHI[id]) * S.veh[id];
  return Math.round(p);
}
function armyPower(a) {
  let p = a.soldiers * gunPower(a.armyGun) + gunPower(a.heroGun) * 15;
  for (const id of a.veh) p += vehPower(VEHI[id]);
  return Math.round(p);
}
function pickVehicles(type, count, eff) {
  const list = VEH.filter((v) => v.type === type);
  const out = [];
  for (let i = 0; i < count; i++) {
    const center = Math.min(list.length - 1, Math.floor((eff / 10) * list.length));
    const j = Math.max(0, Math.min(list.length - 1, center + Math.floor((Math.random() - 0.6) * 6)));
    out.push(list[j].id);
  }
  return out;
}
const AI_GUNS = [["makarov", "mosin", "sks", "mp40", "ppsh"], ["ak47", "akm", "uzi", "garand", "type56"], ["akm", "m16a4", "g3", "fal", "ak74m"],
  ["m4a1", "ak74m", "scarl", "g36", "famas"], ["hk416", "ak12", "scarh", "aug", "tavor"], ["hk416", "ak12", "scarh", "m249", "negev", "mk14"]];
const AI_HERO = [["tt33", "m1911"], ["mp5", "uzi"], ["akm", "m16a4"], ["m4a1", "ak74m"], ["scarh", "m249"], ["m82", "pkm"]];
function aiArmy(i) {
  const n = S.nations[i - 1];
  const eff = n.lvl + n.beaten * 0.7 + S.wins * 0.12;
  const tier = Math.min(5, Math.floor(eff / 1.5));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const veh = [
    ...pickVehicles("tank", Math.max(0, Math.min(6, Math.floor(eff - 1))), eff),
    ...pickVehicles("jet", Math.max(0, Math.min(5, Math.floor((eff - 2) / 1.3))), eff),
    ...pickVehicles("ship", Math.max(0, Math.min(4, Math.floor((eff - 3) / 1.5))), eff),
  ];
  return { idx: i, name: n.name, color: n.color, lvl: eff, soldiers: Math.round(20 + eff * 18), armyGun: pick(AI_GUNS[tier]), heroGun: pick(AI_HERO[tier]), veh };
}
function armyText(a) {
  const cnt = {};
  a.veh.forEach((id) => (cnt[id] = (cnt[id] || 0) + 1));
  const v = Object.entries(cnt).map(([id, c]) => `${VTYPE[VEHI[id].type]} ${VEHI[id].name}${c > 1 ? " ×" + c : ""}`).join(", ");
  return `병사 <b>${a.soldiers}</b>명 (무기: ${GUN[a.armyGun] ? GUN[a.armyGun].name : "?"}) · 대장 무기: ${GUN[a.heroGun] ? GUN[a.heroGun].name : "?"}<br>차량: ${v || "없음"}<br>전력 <b>${armyPower(a).toLocaleString()}</b>`;
}

// ───────────────────────── 화면 그리기 ─────────────────────────
function renderBar() {
  $("#bar").innerHTML = `<span class="nm"><span class="flag" style="background:${S.color}"></span>${esc(S.name)}</span>
    ${S.blessed ? `<span class="tag" style="background:#5a4512;color:#ffe08a">✨ 시오의 축복</span>` : ""}
    ${S.vassalOf ? `<span class="tag">${esc(S.vassalOf)}의 속국</span>` : ""}
    <span class="st">돈 <b class="money">${won(S.money)}</b></span>
    <span class="st">병사 <b>${S.soldiers}</b>명</span>
    <span class="st">영토 <b>${regionsOf(0)}</b>칸</span>
    <span class="st">${STAGE.icon} <b>${STAGE_NO}단계</b> ${STAGE.name}</span>
    <span class="st">전력 <b>${myPower().toLocaleString()}</b></span>
    <span class="st">승리 <b>${S.wins}</b> · 패배 <b>${S.losses}</b></span>
    <span class="st" id="netSt"></span>`;
  renderNetStatus();
}
function renderNations() {
  const el = $("#nations");
  let h = `<div class="card"><h4>${STAGE.icon} ${STAGE_NO}단계: ${STAGE.name}</h4>${stageStrip()}<div class="s">이긴 나라 <b>${stageDone()}</b> / ${S.nations.length}</div><div class="bar2"><i style="width:${(stageDone() / S.nations.length) * 100}%"></i></div>
    ${stageCleared() ? `<button class="main" id="nextStageBtn" style="width:100%;margin-top:8px">${STAGE_NO + 1}단계로 가기 ▶</button>` : `<div class="muted" style="margin-top:6px">모든 나라를 한 번씩 이기면 ${STAGE_NO + 1}단계가 열려요.</div>`}</div>
    <div class="card"><h4>내 나라: ${esc(S.name)}</h4><div class="s">영토 ${regionsOf(0)}칸 · 전력 ${myPower().toLocaleString()}${S.vassals.length ? `<br>속국: ${S.vassals.map(esc).join(", ")}` : ""}</div>
    <div class="muted">다른 나라를 이기면 <span class="money">15,000원</span>을 받고, 그 나라를 그대로 두거나 내 영토로 만들 수 있어요.</div></div><div id="news"></div>`;
  S.nations.forEach((n, k) => {
    const i = k + 1, rc = regionsOf(i);
    const friend = n.friendUntil > Date.now();
    const status = n.doomed ? `<span class="tag" style="background:#5a1f1f;color:#ffb3b3">♾️ 핵폭탄에 멸망</span>` : n.conqueredBy && rc === 0 ? `<span class="tag" style="background:#5a1f1f;color:#ffb3b3">${esc(natName(n.conqueredBy))}에게 멸망</span>` : !n.alive || rc === 0 ? `<span class="tag g">내 영토가 됨</span>` : friend ? `<span class="tag">휴전 중</span>` : "";
    h += `<div class="card nat ${selNation === i ? "sel" : ""}" data-fx="${i}" style="cursor:pointer"><span class="dot" style="background:${n.color}"></span>
      <div class="info"><b>${esc(n.name)}</b> ${n.beaten > 0 && rc > 0 ? `<span class="tag g">✅ 이김</span>` : ""}${status}<br><span class="muted">강함 ${"★".repeat(Math.min(10, Math.round(n.lvl + n.beaten * 0.7)))} · 영토 ${rc}칸</span></div>
      ${n.alive && rc > 0 ? `<button data-ch="${i}">결투 신청</button>${Object.keys(S.nukes).length ? `<button data-nk="${i}" title="핵무기로 공격">☢️</button>` : ""}` : ""}</div>`;
  });
  el.innerHTML = h;
  if ($("#nextStageBtn")) $("#nextStageBtn").onclick = stageClearModal;
  renderNews();
  el.querySelectorAll("[data-fx]").forEach((c) => (c.onclick = (e) => { if (e.target.tagName === "BUTTON") return; selNation = +c.dataset.fx; drawMap(); renderNations(); WorldMap.focusNation(selNation); }));
  el.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => challengeAI(+b.dataset.ch)));
  el.querySelectorAll("[data-nk]").forEach((b) => (b.onclick = () => nukeNation(+b.dataset.nk)));
}

let gunCat = "pistol", vehType = "tank";
function gunCard(g) {
  const own = S.guns[g.id];
  const s = gunStats(g.id, own ? own.eq : {});
  const eqNames = own ? Object.values(own.eq).map((a) => ATT[a].name).join(", ") : "";
  const tags = (S.heroGun === g.id ? `<span class="tag g">내 무기</span>` : "") + (S.armyGun === g.id ? `<span class="tag g">군대 무기</span>` : "");
  return `<div class="card ${own ? "own" : ""} ${g.et ? "et" : ""}"><h4>${g.et ? "♾️ " : ""}${esc(g.name)} ${tags}</h4>
    <div class="c">${g.country} · ${CAT[g.cat]} · ${g.cal}</div>
    <div class="s">위력 ${Math.round(s.dmg)}${s.pellets > 1 ? "×" + s.pellets : ""} · 연사 ${g.rpm}/분 · 탄창 ${s.mag}발 · 사거리 ${Math.round(s.range)}${s.explosive ? " · 💥폭발" : ""}${s.homing ? " · 🎯유도" : ""}${s.silent ? " · 소음" : ""}${eqNames ? `<br>부착: ${esc(eqNames)}` : ""}</div>
    ${own ? `<button data-att="${g.id}">부착품</button> <button data-hero="${g.id}" ${S.heroGun === g.id ? "disabled" : ""}>내 무기로</button> <button data-army="${g.id}" ${S.armyGun === g.id ? "disabled" : ""}>군대 무기로</button>`
      : `<button class="main" data-buy="${g.id}" ${S.money < g.price ? "disabled" : ""}>사기 ${g.price ? won(g.price) : "무료"}</button>`}</div>`;
}
function renderGuns() {
  const el = $("#tab-guns");
  const cats = Object.keys(CAT);
  el.innerHTML = `<div class="chips">${cats.map((c) => `<button data-c="${c}" class="${c === gunCat ? "on" : ""}">${CAT[c]} (${GUNS.filter((g) => g.cat === c).length})</button>`).join("")}</div>
    <div class="muted" style="margin-bottom:8px">총은 모두 ${GUNS.length}종류예요. 산 총은 <b>내 무기</b>나 <b>군대 무기</b>로 정할 수 있어요. 부착품은 그 총에 맞는 것만 보여요.</div>
    <div class="grid">${GUNS.filter((g) => g.cat === gunCat).map(gunCard).join("")}</div>`;
  el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { gunCat = b.dataset.c; renderGuns(); }));
  el.querySelectorAll("[data-buy]").forEach((b) => (b.onclick = () => buyGun(b.dataset.buy)));
  el.querySelectorAll("[data-att]").forEach((b) => (b.onclick = () => openAttach(b.dataset.att)));
  el.querySelectorAll("[data-hero]").forEach((b) => (b.onclick = () => { S.heroGun = b.dataset.hero; save(); refresh(); toast(`내 무기: ${GUN[S.heroGun].name}`); }));
  el.querySelectorAll("[data-army]").forEach((b) => (b.onclick = () => { S.armyGun = b.dataset.army; save(); refresh(); toast(`군대 무기: ${GUN[S.armyGun].name}`); }));
}
function buyGun(id) {
  const g = GUN[id]; if (S.guns[id] || S.money < g.price) return;
  S.money -= g.price; S.guns[id] = { att: [], eq: {} }; save(); refresh(); toast(`${g.name} 샀어요!`);
}
function openAttach(gid) {
  const g = GUN[gid], own = S.guns[gid];
  const ok = ATTS.filter((a) => a.fits(g)), bad = ATTS.filter((a) => !a.fits(g));
  let h = `<h2>${esc(g.name)} 부착품</h2><div class="muted">${g.country} · ${CAT[g.cat]} · ${g.cal}. 이 총에 맞는 부착품 ${ok.length}개만 살 수 있어요. 칸마다 하나씩 달 수 있어요.</div>`;
  for (const slot in SLOTS) {
    const list = ok.filter((a) => a.slot === slot);
    h += `<h3>${SLOTS[slot]}</h3>`;
    if (!list.length) { h += `<div class="muted">이 총에는 ${SLOTS[slot]} 부착품이 맞지 않아요.</div>`; continue; }
    h += `<div class="grid">` + list.map((a) => {
      const has = own.att.includes(a.id), on = own.eq[slot] === a.id;
      return `<div class="card ${on ? "own" : ""}"><h4>${a.name}</h4><div class="s">${modText(a.mod)}</div>
        ${!has ? `<button class="main" data-ab="${a.id}" ${S.money < a.price ? "disabled" : ""}>사기 ${won(a.price)}</button>`
          : on ? `<button data-ao="${a.id}">빼기</button>` : `<button class="good" data-ae="${a.id}">달기</button>`}</div>`;
    }).join("") + `</div>`;
  }
  h += `<details style="margin-top:12px"><summary class="muted">이 총에 안 맞는 부착품 ${bad.length}개 보기</summary><div class="muted" style="margin-top:6px;line-height:1.7">${bad.map((a) => `${a.name} — <i>${a.why}</i>`).join("<br>")}</div></details>`;
  h += `<div class="btns"><button class="main" id="mClose">닫기</button></div>`;
  modal(h);
  $("#mClose").onclick = () => { closeModal(); refresh(); };
  document.querySelectorAll("[data-ab]").forEach((b) => (b.onclick = () => { const a = ATT[b.dataset.ab]; if (S.money < a.price) return; S.money -= a.price; own.att.push(a.id); own.eq[a.slot] = a.id; save(); renderBar(); openAttach(gid); }));
  document.querySelectorAll("[data-ae]").forEach((b) => (b.onclick = () => { const a = ATT[b.dataset.ae]; own.eq[a.slot] = a.id; save(); openAttach(gid); }));
  document.querySelectorAll("[data-ao]").forEach((b) => (b.onclick = () => { const a = ATT[b.dataset.ao]; delete own.eq[a.slot]; save(); openAttach(gid); }));
}
function modText(m) {
  const t = [];
  if (m.spread) t.push(`정확도 +${Math.round((1 - m.spread) * 100)}%`);
  if (m.zoom) t.push(`${m.zoom}배 확대`);
  if (m.range) t.push(`사거리 +${Math.round((m.range - 1) * 100)}%`);
  if (m.mag) t.push(`탄창 ×${m.mag}`);
  if (m.reload) t.push(m.reload < 1 ? `재장전 ${Math.round((1 - m.reload) * 100)}% 빠름` : `재장전 ${Math.round((m.reload - 1) * 100)}% 느림`);
  if (m.dmg) t.push(m.dmg < 1 ? `위력 ${Math.round((1 - m.dmg) * 100)}% 낮음` : `위력 +${Math.round((m.dmg - 1) * 100)}%`);
  if (m.silent) t.push("소리가 작아짐");
  if (m.gl) t.push("유탄 발사 (G키)");
  if (m.thermal) t.push("적이 빛나 보임");
  return t.join(" · ");
}
function renderVeh() {
  const el = $("#tab-veh");
  el.innerHTML = `<div class="chips">${Object.keys(VTYPE).map((t) => `<button data-t="${t}" class="${t === vehType ? "on" : ""}">${VTYPE[t]} (${VEH.filter((v) => v.type === t).length})</button>`).join("")}</div>
    <div class="muted" style="margin-bottom:8px">돈으로 직접 사야 전투에 데려갈 수 있어요. 같은 것을 여러 대 살 수 있어요. 전투에서 부서져도 다음 전투 전에 고쳐져요.</div>
    <div class="grid">${VEH.filter((v) => v.type === vehType).map((v) => `<div class="card ${S.veh[v.id] ? "own" : ""} ${v.et ? "et" : ""}"><h4>${v.et ? "♾️ " : ""}${esc(v.name)} ${S.veh[v.id] ? `<span class="tag g">${S.veh[v.id]}대 있음</span>` : ""}</h4>
      <div class="c">${v.country}${v.note ? " · " + v.note : ""}</div><div class="s">체력 ${v.hp} · 위력 ${v.dmg} · 속도 ${v.spd}</div>
      <button class="main" data-vb="${v.id}" ${S.money < v.price ? "disabled" : ""}>사기 ${won(v.price)}</button></div>`).join("")}</div>`;
  el.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { vehType = b.dataset.t; renderVeh(); }));
  el.querySelectorAll("[data-vb]").forEach((b) => (b.onclick = () => {
    const v = VEHI[b.dataset.vb]; if (S.money < v.price) return;
    S.money -= v.price; S.veh[v.id] = (S.veh[v.id] || 0) + 1; save(); refresh(); toast(`${v.name} 샀어요!`);
  }));
}
function renderNuke() {
  const el = $("#tab-nuke");
  el.innerHTML = `<div class="muted" style="margin-bottom:8px">핵무기는 한 번 쓰면 없어져요. 전투 중에 <b>N</b> 키로 쏘거나, 세계 지도에서 ☢️ 버튼으로 나라를 바로 공격할 수 있어요. 폭발 반경이 클수록 더 많은 적을 없애요.</div>
    <div class="grid">${NUKES.map((n) => `<div class="card ${S.nukes[n.id] ? "own" : ""} ${n.et ? "et" : ""}"><h4>${n.et ? "♾️" : "☢️"} ${esc(n.name)} ${S.nukes[n.id] ? `<span class="tag g">${S.nukes[n.id]}개 있음</span>` : ""}</h4>
      <div class="c">${n.country}</div><div class="s">폭발력 ${n.et ? "???" : n.kt >= 1000 ? n.kt / 1000 + "메가톤" : n.kt + "킬로톤"} · 반경 ${n.et ? "???<br><b style=\"color:#ffd86b\">쓰면 내 나라만 남고 모든 나라가 망해요!</b>" : nukeRadius(n.kt) + "m"}</div>
      <button class="main" data-nb="${n.id}" ${S.money < n.price ? "disabled" : ""}>사기 ${won(n.price)}</button></div>`).join("")}</div>`;
  el.querySelectorAll("[data-nb]").forEach((b) => (b.onclick = () => {
    const n = NUKE[b.dataset.nb]; if (S.money < n.price) return;
    S.money -= n.price; S.nukes[n.id] = (S.nukes[n.id] || 0) + 1; save(); refresh(); toast(`${n.name} 만들었어요!`);
  }));
}
function renderArmy() {
  const el = $("#tab-army");
  const owned = Object.keys(S.guns);
  el.innerHTML = `<div class="row"><div class="card" style="flex:1 1 300px"><h4>🪖 병사</h4><div class="s">지금 병사 <b>${S.soldiers}</b>명 (최대 ${MAX_SOLDIERS}명). 한 명에 ${won(SOLDIER_PRICE)}.</div>
      ${[1, 10, 50].map((n) => `<button data-r="${n}" ${S.money < n * SOLDIER_PRICE || S.soldiers + n > MAX_SOLDIERS ? "disabled" : ""}>+${n}명 (${won(n * SOLDIER_PRICE)})</button>`).join(" ")}
      <div class="muted" style="margin-top:8px">전투에서 쓰러진 병사는 다시 모집해야 해요.</div></div>
    <div class="card" style="flex:1 1 300px"><h4>군대 무기</h4><div class="s">병사들이 들고 싸우는 총이에요. 무기고에서 산 총만 고를 수 있어요.</div>
      <select id="armySel" style="font:inherit;padding:6px;border-radius:6px;background:#0c1117;color:#fff;border:1px solid #2f4356">${owned.map((id) => `<option value="${id}" ${S.armyGun === id ? "selected" : ""}>${GUN[id].name} (${CAT[GUN[id].cat]})</option>`).join("")}</select></div>
    <div class="card" style="flex:1 1 300px"><h4>내 무기 (대장)</h4><div class="s">${esc(GUN[S.heroGun].name)}<br>바꾸려면 무기고에서 "내 무기로"를 누르세요.</div></div></div>
    <h3>가지고 있는 차량</h3><div class="s">${Object.keys(S.veh).length ? Object.entries(S.veh).map(([id, c]) => `${VTYPE[VEHI[id].type]} ${esc(VEHI[id].name)} ×${c}`).join("<br>") : "아직 없어요. 탱크·전투기·군함 탭에서 사세요."}</div>
    <h3>가지고 있는 핵무기</h3><div class="s">${Object.keys(S.nukes).length ? Object.entries(S.nukes).map(([id, c]) => `☢️ ${esc(NUKE[id].name)} ×${c}`).join("<br>") : "없어요."}</div>`;
  el.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => {
    const n = +b.dataset.r; if (S.money < n * SOLDIER_PRICE || S.soldiers + n > MAX_SOLDIERS) return;
    S.money -= n * SOLDIER_PRICE; S.soldiers += n; save(); refresh();
  }));
  $("#armySel").onchange = (e) => { S.armyGun = e.target.value; save(); refresh(); };
}
let curTab = "map";
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => {
  curTab = b.dataset.t;
  document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x.id === "tab-" + curTab));
  refresh();
}));
function refresh() {
  renderBar();
  if (curTab !== "map") WorldMap.setVisible(false);
  if (curTab === "map") { drawMap(); renderNations(); }
  if (curTab === "guns") renderGuns();
  if (curTab === "veh") renderVeh();
  if (curTab === "nuke") renderNuke();
  if (curTab === "army") renderArmy();
  if (curTab === "online") renderOnline();
}

// ───────────────────────── 알림 / 창 ─────────────────────────
function toast(t) { const d = document.createElement("div"); d.textContent = t; $("#toast").appendChild(d); setTimeout(() => d.remove(), 2600); }
let modalOpen = false;
function modal(h) { $("#modalBox").innerHTML = h; $("#modal").classList.add("on"); modalOpen = true; }
function closeModal() { $("#modal").classList.remove("on"); modalOpen = false; }
function show(id) { document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === id)); if (id !== "hq") WorldMap.setVisible(false); }

// ───────────────────────── 결투 ─────────────────────────
let inBattle = false;
function challengeAI(i) {
  const n = S.nations[i - 1];
  if (n.friendUntil > Date.now()) { toast(`${n.name}와는 휴전 중이에요. 조금 뒤에 다시 신청하세요.`); return; }
  const enemy = aiArmy(i);
  modal(`<h2>⚔️ ${esc(n.name)}에 결투 신청</h2><div class="s">${esc(n.name)}이(가) 결투를 받아들였어요!<br><br>${armyText(enemy)}</div>
    <div class="btns"><button id="mNo">취소</button><button class="main" id="mGo">전투 준비</button></div>`);
  $("#mNo").onclick = closeModal;
  $("#mGo").onclick = () => setupBattle(enemy, { kind: "ai", idx: i });
}
function aiChallenges() {
  if (inBattle || modalOpen || !S || !$("#hq").classList.contains("on")) return;
  const cand = S.nations.map((n, k) => k + 1).filter((i) => S.nations[i - 1].alive && regionsOf(i) > 0 && S.nations[i - 1].friendUntil < Date.now());
  if (!cand.length) return;
  const i = cand[Math.floor(Math.random() * cand.length)], n = S.nations[i - 1];
  const fl = frontline(i, 0);
  if (fl && !aiChallenges.marching) {
    // 먼저 군대가 우리 쪽으로 진군하는 모습이 지도에 보여요
    aiChallenges.marching = true;
    const army = marchArmy(fl[0], fl[1], n.color, n.name + " 군대", 8000);
    addNews("🚨", `${n.name} 군대가 우리나라로 다가와요!`);
    toast(`🚨 ${n.name} 군대가 우리나라로 다가와요!`); SFX.play("alarm", 0.5);
    setTimeout(() => { dropLive(LIVE.armies, army); aiChallenges.marching = false; aiChallengeModal(i); }, 8000);
    return;
  }
  aiChallengeModal(i);
}
function aiChallengeModal(i) {
  if (S && regionsOf(i) === 0) return;
  if (inBattle || modalOpen || !S || !$("#hq").classList.contains("on")) { addNews("🏳️", `${S.nations[i - 1].name} 군대가 돌아갔어요`); return; }
  const n = S.nations[i - 1];
  const enemy = aiArmy(i);
  modal(`<h2>🚨 ${esc(n.name)}이(가) 결투를 걸어왔어요!</h2><div class="s">${armyText(enemy)}<br><br>내 전력: <b>${myPower().toLocaleString()}</b></div>
    <div class="btns"><button id="mNo">거절하기</button><button class="main" id="mGo">받아들이기</button></div>`);
  $("#mNo").onclick = () => { closeModal(); n.friendUntil = Date.now() + 60000; save(); toast(`${n.name}의 결투를 거절했어요.`); };
  $("#mGo").onclick = () => setupBattle(enemy, { kind: "ai", idx: i });
}

// 전투 준비: 내 무기, 군대 무기, 차량, 핵무기 고르기
function setupBattle(enemy, ctx) {
  const owned = Object.keys(S.guns);
  const vehList = [];
  for (const id in S.veh) for (let k = 0; k < S.veh[id]; k++) vehList.push(id);
  const nukeList = [];
  for (const id in S.nukes) for (let k = 0; k < S.nukes[id]; k++) nukeList.push(id);
  const sel = { hero: S.heroGun, army: S.armyGun, veh: new Set(), nukes: new Set() };
  // 처음엔 종류마다 최대치까지 자동 선택
  const cnt = { tank: 0, jet: 0, ship: 0 };
  vehList.forEach((id, k) => { const t = VEHI[id].type; if (cnt[t] < MAX_DEPLOY[t]) { cnt[t]++; sel.veh.add(k); } });
  const draw = () => {
    const g = GUN[sel.hero], own = S.guns[sel.hero];
    const attOpts = (slot) => {
      const list = own.att.filter((a) => ATT[a].slot === slot);
      if (!list.length) return "";
      return `<label style="font-size:13px">${SLOTS[slot]}: <select data-slot="${slot}" style="font:inherit;background:#0c1117;color:#fff;border:1px solid #2f4356;border-radius:6px"><option value="">없음</option>${list.map((a) => `<option value="${a}" ${own.eq[slot] === a ? "selected" : ""}>${ATT[a].name}</option>`).join("")}</select></label> `;
    };
    modal(`<h2>⚔️ 전투 준비 — 상대: ${esc(enemy.name)}</h2>
      <div class="card"><div class="s">${armyText(enemy)}</div></div>
      <h3>🔫 내 무기 (직접 들고 싸울 총)</h3><div class="pick">${owned.map((id) => `<label class="${sel.hero === id ? "on" : ""}"><input type="radio" name="hero" value="${id}" ${sel.hero === id ? "checked" : ""}>${GUN[id].name}</label>`).join("")}</div>
      <div style="margin-top:6px">${Object.keys(SLOTS).map(attOpts).join("") || `<span class="muted">이 총에 산 부착품이 없어요. 무기고에서 살 수 있어요.</span>`}</div>
      <h3>🪖 군대 무기 (병사 ${S.soldiers}명이 들 총)</h3><div class="pick">${owned.map((id) => `<label class="${sel.army === id ? "on" : ""}"><input type="radio" name="army" value="${id}" ${sel.army === id ? "checked" : ""}>${GUN[id].name}</label>`).join("")}</div>
      <h3>🚀 데려갈 차량 (탱크 ${MAX_DEPLOY.tank}, 전투기 ${MAX_DEPLOY.jet}, 군함 ${MAX_DEPLOY.ship}대까지)</h3>
      ${vehList.length ? `<div class="pick">${vehList.map((id, k) => `<label class="${sel.veh.has(k) ? "on" : ""}"><input type="checkbox" data-v="${k}" ${sel.veh.has(k) ? "checked" : ""}>${VTYPE[VEHI[id].type]} ${VEHI[id].name}</label>`).join("")}</div>` : `<div class="muted">차량이 없어요. 탱크·전투기·군함 탭에서 살 수 있어요.</div>`}
      <h3>☢️ 가져갈 핵무기</h3>
      ${nukeList.length ? `<div class="pick">${nukeList.map((id, k) => `<label class="${sel.nukes.has(k) ? "on" : ""}"><input type="checkbox" data-n="${k}" ${sel.nukes.has(k) ? "checked" : ""}>${NUKE[id].name}</label>`).join("")}</div>` : `<div class="muted">핵무기가 없어요.</div>`}
      <div class="btns">${ctx.kind === "ai" && !ctx.forced ? `<button id="mNo">취소</button>` : ""}
        <button class="good" id="mAuto">🪖 군대에 맡기기 (자동 전투)</button>
        <button class="main" id="mFight">⚔️ 직접 싸우기</button></div>`);
    document.querySelectorAll("input[name=hero]").forEach((r) => (r.onchange = () => { sel.hero = r.value; draw(); }));
    document.querySelectorAll("input[name=army]").forEach((r) => (r.onchange = () => { sel.army = r.value; draw(); }));
    document.querySelectorAll("[data-slot]").forEach((s) => (s.onchange = () => { if (s.value) own.eq[s.dataset.slot] = s.value; else delete own.eq[s.dataset.slot]; save(); }));
    document.querySelectorAll("[data-v]").forEach((c) => (c.onchange = () => {
      const k = +c.dataset.v, t = VEHI[vehList[k]].type;
      if (c.checked) {
        const n = [...sel.veh].filter((j) => VEHI[vehList[j]].type === t).length;
        if (n >= MAX_DEPLOY[t]) { toast(`${VTYPE[t]}는 ${MAX_DEPLOY[t]}대까지만 데려갈 수 있어요`); c.checked = false; return; }
        sel.veh.add(k);
      } else sel.veh.delete(k);
      c.parentElement.classList.toggle("on", c.checked);
    }));
    document.querySelectorAll("[data-n]").forEach((c) => (c.onchange = () => { const k = +c.dataset.n; c.checked ? sel.nukes.add(k) : sel.nukes.delete(k); c.parentElement.classList.toggle("on", c.checked); }));
    if ($("#mNo")) $("#mNo").onclick = closeModal;
    const cfg = () => {
      S.heroGun = sel.hero; S.armyGun = sel.army; save();
      return {
        me: { name: S.name, color: S.color, heroGun: sel.hero, eq: { ...S.guns[sel.hero].eq }, armyGun: sel.army, soldiers: S.soldiers, veh: [...sel.veh].map((k) => vehList[k]), nukes: [...sel.nukes].map((k) => nukeList[k]) },
        enemy,
      };
    };
    $("#mAuto").onclick = () => { myBattleStart(enemy, ctx); autoBattle(cfg(), ctx); };
    $("#mFight").onclick = () => {
      myBattleStart(enemy, ctx);
      const c = cfg(); closeModal(); inBattle = true; show("battle"); netDirty = true;
      Battle.start(c, (res) => { inBattle = false; show("hq"); refresh(); finishBattle(res, c, ctx); });
    };
  };
  draw();
}

// 군대에 맡기기: 전력으로 결과를 정해요
function autoResolve(me, enemy) {
  const mp = me.soldiers * gunPower(me.armyGun) + gunPower(me.heroGun) * 15 + me.veh.reduce((s, id) => s + vehPower(VEHI[id]), 0)
    + me.nukes.reduce((s, id) => s + nukeRadius(NUKE[id].kt) * 40, 0);
  const ep = Math.max(1, armyPower(enemy));
  const chance = Math.pow(mp, 1.6) / (Math.pow(mp, 1.6) + Math.pow(ep, 1.6));
  const win = me.nukes.some((id) => NUKE[id].et) || Math.random() < chance;
  const ratio = ep / (mp + ep);
  const lost = Math.min(me.soldiers, Math.round(me.soldiers * (win ? ratio * 0.5 : 0.3 + ratio * 0.5)));
  return { won: win, time: Math.round(60 + 400 * ratio + Math.random() * 60), kills: Math.round(enemy.soldiers * (win ? 1 : 1 - ratio)), lostSoldiers: lost, usedNukes: me.nukes.slice(), auto: true, chance };
}
function autoBattle(c, ctx) {
  const res = autoResolve(c.me, c.enemy);
  const steps = ["🪖 보병들이 앞으로 나아가요...", c.me.veh.some((v) => VEHI[v].type === "tank") ? "🛡️ 탱크들이 포를 쏘아요!" : "🛡️ 적 탱크가 다가와요...",
    c.me.veh.some((v) => VEHI[v].type === "jet") ? "✈️ 하늘에서 공중전이 벌어져요!" : "✈️ 적 전투기가 날아와요...",
    c.me.veh.some((v) => VEHI[v].type === "ship") ? "🚢 바다에서 군함들이 싸워요!" : "🌊 바다가 조용해요...", c.me.nukes.length ? "☢️ 핵무기를 썼어요!!" : "💥 마지막 공격!"];
  let k = 0;
  modal(`<h2>🪖 군대가 싸우는 중... (상대: ${esc(c.enemy.name)})</h2><div class="s" id="autoLog" style="font-size:16px;line-height:2"></div><div class="bar2"><i id="autoBar" style="width:0"></i></div>`);
  const t = setInterval(() => {
    if (k < steps.length) { $("#autoLog").innerHTML += steps[k] + "<br>"; $("#autoBar").style.width = ((k + 1) / steps.length) * 100 + "%"; k++; return; }
    clearInterval(t); closeModal(); finishBattle(res, c, ctx);
  }, 650);
}

let myBattle = null;
function myBattleStart(enemy, ctx) {
  if (myBattle) dropLive(LIVE.battles, myBattle);
  let r = ctx.kind === "ai" ? (frontline(0, ctx.idx) || [])[1] : labelRegion(0);
  if (r == null || r < 0) r = labelRegion(0);
  if (r < 0) return;
  const R0 = MAP.regions[r];
  myBattle = { id: liveId++, x: R0.cx, y: R0.cy, label: `${S.name} vs ${enemy.name}`, mine: true };
  LIVE.battles.push(myBattle);
  addNews("⚔️", `${S.name}와(과) ${enemy.name}의 결투가 시작됐어요!`);
}
// 영원의 핵폭탄: 내 나라만 남고 세계의 모든 나라가 망해요
const usedDoom = (res) => (res.usedNukes || []).some((id) => NUKE[id].et);
function doomWorld() {
  const caps = S.nations.map((n, k) => (regionsOf(k + 1) > 0 ? labelRegion(k + 1) : -1)).filter((r) => r >= 0);
  S.nations.forEach((n, k) => { if (regionsOf(k + 1) > 0) { n.alive = false; n.doomed = true; addNews("💀", `${n.name}이(가) 영원의 핵폭탄에 멸망했어요!`); } });
  S.owner = S.owner.map(() => 0); selNation = -1;
  addNews("♾️", `세계에 ${S.name}만 남았어요!`);
  setTimeout(() => caps.forEach((r) => floatText(r, "💀 멸망")), 400);
  save();
  return caps.length;
}
function finishBattle(res, c, ctx) {
  const doom = usedDoom(res);
  if (doom && ctx.kind === "ai") res.won = true;
  if (myBattle) { dropLive(LIVE.battles, myBattle); myBattle = null; }
  addNews(res.won ? "🏆" : "😢", `${S.name}이(가) ${c.enemy.name}에게 ${res.won ? "이겼어요!" : "졌어요"}`);
  S.soldiers = Math.max(0, S.soldiers - (res.lostSoldiers || 0));
  for (const id of res.usedNukes || []) { S.nukes[id]--; if (S.nukes[id] <= 0) delete S.nukes[id]; }
  save();
  const fallen = doom ? doomWorld() : 0;
  if (ctx.kind === "human") return humanResult(res, c, ctx);
  const n = S.nations[ctx.idx - 1];
  const summary = `걸린 시간 ${Math.floor(res.time / 60)}분 ${res.time % 60}초 · 쓰러뜨린 적 ${res.kills} · 잃은 병사 ${res.lostSoldiers || 0}명${res.usedNukes && res.usedNukes.length ? ` · 쓴 핵무기 ${res.usedNukes.length}개` : ""}`;
  if (doom) {
    S.money += WIN_MONEY; S.wins++; save(); SFX.play("bigboom", 1.2);
    curTab = "map";
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === "map"));
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x.id === "tab-map"));
    modal(`<h2>♾️ 세계가 무너졌어요!</h2><div class="s" style="font-size:16px;line-height:1.8">영원의 핵폭탄이 터져서 나라 <b>${fallen}개</b>가 모두 망했어요.<br>이제 세계에는 <b>${esc(S.name)}</b>만 남았어요!<br>모든 땅이 내 영토가 됐어요. (${regionsOf(0)}칸)<br>상금 <b class="money">+${won(WIN_MONEY)}</b></div><div class="btns"><button class="main" id="mOk">좋아요</button></div>`);
    $("#mOk").onclick = () => { closeModal(); refresh(); };
  } else if (res.won) {
    S.money += WIN_MONEY; S.wins++; save(); SFX.play("coin");
    modal(`<h2>🏆 승리! ${esc(n.name)}을(를) 이겼어요!</h2><div class="s" style="font-size:16px">상금 <b class="money">+${won(WIN_MONEY)}</b><br>${summary}</div>
      <h3>${esc(n.name)}을(를) 어떻게 할까요?</h3>
      <div class="btns"><button id="mLeave">그대로 두기 (휴전)</button><button class="main" id="mAnnex">내 영토로 만들기 (${regionsOf(ctx.idx)}칸)</button></div>`);
    $("#mLeave").onclick = () => { n.beaten++; n.friendUntil = Date.now() + 180000; save(); closeModal(); refresh(); toast(`${n.name}을(를) 그대로 두었어요. 3분 동안 휴전해요.`); };
    $("#mAnnex").onclick = () => {
      const got = S.owner.map((o, r) => (o === ctx.idx ? r : -1)).filter((r) => r >= 0);
      S.owner = S.owner.map((o) => (o === ctx.idx ? 0 : o)); n.alive = false; save(); closeModal(); curTab = "map";
      addNews("👑", `${n.name}이(가) ${S.name}의 영토가 되었어요!`); setTimeout(() => got.forEach((r) => floatText(r, "👑 내 영토!")), 300);
      document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === "map"));
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x.id === "tab-map"));
      refresh(); toast(`${n.name}이(가) 내 영토가 되었어요! 🎉`);
    };
  } else {
    S.losses++;
    let lostRegion = "";
    const mine = S.owner.map((o, i) => (o === 0 && !MAP.regions[i].capital ? i : -1)).filter((i) => i >= 0);
    if (mine.length && n.alive) { const r = mine[Math.floor(Math.random() * mine.length)]; S.owner[r] = ctx.idx; lostRegion = `<br>영토 1칸을 ${esc(n.name)}에게 빼앗겼어요.`; addNews("🏴", `${n.name}이(가) ${S.name}의 땅을 빼앗았어요`); setTimeout(() => floatText(r, `🏴 ${n.name} 점령`), 300); }
    save();
    modal(`<h2>😢 패배... ${esc(n.name)}에게 졌어요</h2><div class="s" style="font-size:16px">${summary}${lostRegion}<br><br>무기와 차량을 더 사서 다시 도전해 보세요!</div><div class="btns"><button class="main" id="mOk">확인</button></div>`);
    $("#mOk").onclick = () => { closeModal(); refresh(); };
  }
  refresh();
}

// 지도에서 핵으로 바로 공격
function nukeNation(i) {
  const n = S.nations[i - 1];
  const list = Object.keys(S.nukes);
  if (!list.length) return;
  modal(`<h2>☢️ ${esc(n.name)}을(를) 핵무기로 공격할까요?</h2><div class="muted">핵무기는 한 번 쓰면 없어져요. 성공하면 결투에서 이긴 것과 같아요.${S.nukes.eternal_nuke ? `<br><b style="color:#ffd86b">♾️ 영원의 핵폭탄을 쓰면 내 나라만 남고 모든 나라가 망해요!</b>` : ""}</div>
    <div class="pick" style="margin-top:10px">${list.map((id, k) => `<label class="${k ? "" : "on"}"><input type="radio" name="nk" value="${id}" ${k ? "" : "checked"}>${NUKE[id].name} (${S.nukes[id]}개)</label>`).join("")}</div>
    <div class="btns"><button id="mNo">취소</button><button class="danger" id="mGo">발사!</button></div>`);
  $("#mNo").onclick = closeModal;
  $("#mGo").onclick = () => {
    const id = document.querySelector("input[name=nk]:checked").value;
    modal(`<div style="text-align:center;padding:30px"><div style="font-size:70px">☢️</div><h2>${esc(NUKE[id].name)} 발사!</h2><div class="bar2"><i id="nkBar" style="width:0;transition:width 2s linear;background:#f5c542"></i></div></div>`);
    requestAnimationFrame(() => ($("#nkBar").style.width = "100%"));
    setTimeout(() => {
      document.body.animate([{ filter: "brightness(6)" }, { filter: "brightness(1)" }], { duration: 900 });
      const enemy = aiArmy(i);
      closeModal();
      finishBattle({ won: true, time: 3, kills: enemy.soldiers, lostSoldiers: 0, usedNukes: [id] }, { me: {}, enemy }, { kind: "ai", idx: i });
    }, 2200);
  };
}

// ───────────────────────── 온라인 (사람들과 결투) ─────────────────────────
let ws = null, myId = "", online = [], netDirty = true, netState = "off", humanBid = "";
function connect() {
  if (!/^https?:$/.test(location.protocol)) { netState = "none"; return; }
  netState = "connecting";
  try { ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws"); } catch (e) { netState = "none"; return; }
  ws.onopen = () => { netState = "on"; netDirty = true; renderNetStatus(); };
  ws.onclose = () => { netState = "off"; online = []; renderNetStatus(); if (curTab === "online") renderOnline(); setTimeout(connect, 5000); };
  ws.onerror = () => {};
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } onNet(m); };
}
function netSend(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
function sendNation() {
  if (!S || netState !== "on" || !netDirty) return;
  netDirty = false;
  const veh = []; for (const id in S.veh) for (let k = 0; k < Math.min(S.veh[id], 6); k++) veh.push(id);
  netSend({ t: "nation", nation: { name: S.name, color: S.color, power: myPower(), regions: regionsOf(0), soldiers: S.soldiers, armyGun: S.armyGun, heroGun: S.heroGun, veh: veh.slice(0, 16), vassalOf: S.vassalOf, busy: inBattle } });
}
function renderNetStatus() {
  const el = $("#netSt"); if (!el) return;
  el.innerHTML = netState === "on" ? `🌐 온라인 <b>${online.length}</b>나라` : netState === "none" ? "" : "🌐 연결 중...";
}
function renderOnline() {
  const el = $("#tab-online");
  if (netState === "none") { el.innerHTML = `<div class="card">이 화면은 서버 없이 열려서 사람들과 결투할 수 없어요. 서버 주소(도커)로 접속하면 같은 주소에 들어온 사람들과 결투할 수 있어요.</div>`; return; }
  const others = online.filter((n) => n.id !== myId);
  el.innerHTML = `<div class="muted" style="margin-bottom:8px">같은 주소로 들어온 사람들의 나라예요. 결투를 신청하고 상대가 받아들이면, 각자 상대 군대와 싸워요. 둘 다 이기면 더 빨리 이긴 쪽, 둘 다 지면 적을 더 많이 쓰러뜨린 쪽이 이겨요.</div>
    ${netState !== "on" ? `<div class="card">서버에 연결하는 중이에요...</div>` : !others.length ? `<div class="card">아직 들어온 사람이 없어요. 친구에게 이 주소를 알려 주세요!</div>` : ""}
    <div class="grid">${others.map((n) => `<div class="card"><h4><span class="flag" style="display:inline-block;width:14px;height:10px;background:${n.color};margin-right:6px"></span>${esc(n.name)} ${n.busy ? `<span class="tag">전투 중</span>` : ""}</h4>
      <div class="s">전력 ${Math.round(n.power).toLocaleString()} · 영토 ${n.regions}칸 · 병사 ${n.soldiers}명${n.vassalOf ? `<br>${esc(n.vassalOf)}의 속국` : ""}</div>
      <button class="main" data-hc="${n.id}" ${n.busy || inBattle ? "disabled" : ""}>결투 신청</button></div>`).join("")}</div>
    ${S.vassals.length ? `<h3>내 속국</h3><div class="s">${S.vassals.map(esc).join(", ")}</div>` : ""}`;
  el.querySelectorAll("[data-hc]").forEach((b) => (b.onclick = () => { netSend({ t: "challenge", to: b.dataset.hc }); b.disabled = true; }));
}
function humanEnemy(n) {
  return {
    name: n.name, color: n.color, lvl: Math.min(10, 1 + Math.log2(1 + n.power / 600)),
    soldiers: Math.max(5, Math.min(400, Math.round(n.soldiers))),
    armyGun: GUN[n.armyGun] ? n.armyGun : "ak47", heroGun: GUN[n.heroGun] ? n.heroGun : "glock17",
    veh: (n.veh || []).filter((v) => VEHI[v]).slice(0, 16), human: true,
  };
}
function onNet(m) {
  if (m.t === "hello") { myId = m.id; netDirty = true; }
  else if (m.t === "list") {
    const before = new Set(online.map((n) => n.id));
    if (online.length || onNet.seen) m.nations.forEach((n) => { if (!before.has(n.id) && n.id !== myId) addNews("🌐", `${n.name}(사람)이 접속했어요`); });
    onNet.seen = true;
    online = m.nations; renderNetStatus(); if (curTab === "online") renderOnline();
  }
  else if (m.t === "sent") toast(`${m.to}에 결투를 신청했어요. 대답을 기다려요...`);
  else if (m.t === "declined") toast(`${m.by}이(가) 결투를 거절했어요.`);
  else if (m.t === "challenged") {
    if (inBattle || modalOpen) { netSend({ t: "answer", bid: m.bid, accept: false }); return; }
    const enemy = humanEnemy(m.nation);
    modal(`<h2>🚨 ${esc(m.nation.name)}(사람)이 결투를 걸어왔어요!</h2><div class="s">${armyText(enemy)}<br><br>내 전력: <b>${myPower().toLocaleString()}</b></div>
      <div class="btns"><button id="mNo">거절하기</button><button class="main" id="mGo">받아들이기</button></div>`);
    $("#mNo").onclick = () => { closeModal(); netSend({ t: "answer", bid: m.bid, accept: false }); };
    $("#mGo").onclick = () => { closeModal(); netSend({ t: "answer", bid: m.bid, accept: true }); };
  } else if (m.t === "start") {
    humanBid = m.bid;
    closeModal();
    toast("결투 시작! 전투를 준비하세요");
    setupBattle(humanEnemy(m.enemy), { kind: "human", bid: m.bid, forced: true });
  } else if (m.t === "outcome") {
    humanOutcome(m);
  } else if (m.t === "annexed") {
    S.vassalOf = m.by; save(); refresh();
    modal(`<h2>😢 ${esc(m.by)}의 속국이 되었어요</h2><div class="s">다른 사람과의 결투에서 이기면 다시 독립할 수 있어요!</div><div class="btns"><button class="main" onclick="closeModal()">확인</button></div>`);
  }
}
function humanResult(res, c, ctx) {
  netSend({ t: "result", bid: ctx.bid, won: res.won, time: res.time, kills: res.kills });
  if (usedDoom(res)) toast("♾️ 내 세계의 모든 나라가 망했어요!");
  modal(`<h2>⏳ 상대의 결과를 기다리는 중...</h2><div class="s">내 결과: ${res.won ? "승리" : "패배"} · ${Math.floor(res.time / 60)}분 ${res.time % 60}초 · 쓰러뜨린 적 ${res.kills}<br>상대도 싸움을 마치면 누가 이겼는지 알려 줘요.</div>`);
}
function humanOutcome(m) {
  if (m.win) {
    S.money += WIN_MONEY; S.wins++; if (S.vassalOf) S.vassalOf = ""; save();
    modal(`<h2>🏆 승리! ${esc(m.vs)}을(를) 이겼어요!</h2><div class="s" style="font-size:16px">상금 <b class="money">+${won(WIN_MONEY)}</b></div><h3>${esc(m.vs)}을(를) 어떻게 할까요?</h3>
      <div class="btns"><button id="mLeave">그대로 두기</button><button class="main" id="mAnnex">내 속국으로 만들기</button></div>`);
    $("#mLeave").onclick = () => { closeModal(); refresh(); };
    $("#mAnnex").onclick = () => { netSend({ t: "annex", bid: m.bid }); if (!S.vassals.includes(m.vs)) S.vassals.push(m.vs); save(); closeModal(); refresh(); toast(`${m.vs}이(가) 내 속국이 되었어요!`); };
  } else {
    S.losses++; save();
    modal(`<h2>😢 ${esc(m.vs)}에게 졌어요</h2><div class="s">상대가 더 잘 싸웠어요. 무기를 더 모아서 다시 도전해요!</div><div class="btns"><button class="main" id="mOk">확인</button></div>`);
    $("#mOk").onclick = () => { closeModal(); refresh(); };
  }
  refresh();
}

// ───────────────────────── 시작 ─────────────────────────
function enterHQ() { show("hq"); refresh(); addNews("🌍", `${S.name}의 세계 지도를 열었어요`); }
(function init() {
  $("#swatches").innerHTML = COLORS.map((c, k) => `<div class="sw ${k ? "" : "sel"}" data-c="${c}" style="background:${c}"></div>`).join("");
  document.querySelectorAll(".sw").forEach((s) => (s.onclick = () => { pickedColor = s.dataset.c; document.querySelectorAll(".sw").forEach((x) => x.classList.toggle("sel", x === s)); }));
  const saved = load();
  const okSave = saved && saved.v === 1 && Array.isArray(saved.owner) && saved.owner.length === MAP.regions.length;
  if (!okSave && STAGE_NO !== 1) { localStorage.removeItem(SAVE_KEY); location.reload(); return; }
  if (okSave) { $("#contGame").style.display = ""; $("#newGame").style.display = "none"; $("#contBtn").textContent = `이어서 하기 — ${saved.name} (${STAGE_NO}단계)`; }
  $("#contBtn").onclick = () => { S = load(); enterHQ(); if (bless()) blessModal(); };
  $("#resetBtn").onclick = () => { if (confirm("지금 나라를 지우고 새로 만들까요?")) { localStorage.removeItem(SAVE_KEY); if (STAGE_NO !== 1) { location.reload(); return; } $("#contGame").style.display = "none"; $("#newGame").style.display = ""; } };
  const start = () => {
    const name = $("#nameIn").value.trim();
    if (!name) { $("#nameIn").focus(); toast("나라 이름을 정해 주세요!"); return; }
    S = newState(name.slice(0, 14), pickedColor); save();
    const blessed = bless(); enterHQ();
    modal(`<h2>👑 ${esc(S.name)} 건국!</h2><div class="s" style="font-size:15px;line-height:1.8">시작 돈 <b class="money">10,000원</b>, 병사 20명, 글록 17과 AK-47을 받았어요.<br>
      • 무기고에서 총과 부착품을 사세요.<br>• 탱크·전투기·군함·핵무기도 돈으로 사야 해요.<br>• 다른 나라에 결투를 걸거나, 걸어오는 결투를 받아 보세요.<br>• 이기면 <b class="money">15,000원</b>! 그 나라를 그대로 두거나 내 영토로 만들 수 있어요.</div>
      <div class="btns"><button class="main" id="mStart">시작!</button></div>`);
    $("#mStart").onclick = () => { closeModal(); if (blessed) blessModal(); };
  };
  $("#startBtn").onclick = start;
  $("#nameIn").addEventListener("keydown", (e) => { if (e.key === "Enter") start(); });
  let arrived = false;
  try { arrived = sessionStorage.getItem("nw-next") === "1"; sessionStorage.removeItem("nw-next"); } catch (e) {}
  if (arrived && okSave) {
    S = saved; enterHQ();
    modal(`<h2>${STAGE.icon} ${STAGE_NO}단계: ${STAGE.name}</h2><div class="s" style="font-size:16px;line-height:1.8">새로운 세계에 왔어요! 이곳의 나라들은 더 강해요.<br>나라 8개를 모두 이기면 ${STAGE_NO + 1}단계가 열려요.</div><div class="btns"><button class="main" id="mOk">시작!</button></div>`);
    $("#mOk").onclick = () => { closeModal(); refresh(); };
  }
  connect();
  setInterval(() => {
    if (!S) return;
    sendNation(); checkStage();
    const now = Date.now();
    if (curTab === "map" && !inBattle && now % 10000 < 1000) renderNews();
    if (now - S.lastTax >= TAX_EVERY) {
      const n = Math.floor((now - S.lastTax) / TAX_EVERY);
      const tax = n * regionsOf(0) * TAX_PER_REGION;
      S.lastTax += n * TAX_EVERY; S.money += tax; save();
      if (!inBattle) {
        renderBar(); toast(`세금 +${won(tax)} (영토 ${regionsOf(0)}칸)`); if (curTab !== "map") refresh();
        SFX.play("coin", 0.5);
        const r = labelRegion(0); if (r >= 0) floatText(r, `💰 +${won(tax)}`);
      }
    }
  }, 1000);
  // AI 나라들이 가끔 결투를 걸어와요 (1분 30초 ~ 2분 30초마다)
  const next = () => setTimeout(() => { aiChallenges(); next(); }, 90000 + Math.random() * 60000);
  next();
  // AI 나라끼리 전쟁 (18~32초마다)
  const nextWar = () => setTimeout(() => { aiWar(); nextWar(); }, 18000 + Math.random() * 14000);
  setTimeout(() => { aiWar(); nextWar(); }, 6000);
  const mb = $("#muteBtn"), mi = () => (mb.textContent = SFX.muted ? "🔇" : "🔊");
  mi(); mb.onclick = () => { SFX.toggle(); mi(); SFX.play("click"); };
})();
