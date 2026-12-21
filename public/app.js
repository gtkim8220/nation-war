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
const AI_NATIONS = [
  ["레드스톤 공화국", "#c0392b", 1], ["초원 부족연합", "#7cb342", 2], ["사막왕국 알자르", "#d4a24c", 3], ["푸른섬 연합", "#26a6d9", 4],
  ["북해 연방", "#6a5acd", 5], ["철의 제국", "#78909c", 6], ["태양 제국", "#ff9800", 7], ["흑룡 연방", "#3d3d3d", 8],
];

let S = null; // 저장되는 나라 상태
let pickedColor = COLORS[0];

// ───────────────────────── 저장 ─────────────────────────
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} netDirty = true; }
function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
function newState(name, color) {
  return {
    v: 1, name, color, money: START_MONEY, soldiers: 20, wins: 0, losses: 0,
    guns: { glock17: { att: [], eq: {} }, ak47: { att: [], eq: {} } }, heroGun: "glock17", armyGun: "ak47",
    veh: {}, nukes: {}, owner: MAP.regions.map((r) => r.home),
    nations: AI_NATIONS.map(([n, c, l]) => ({ name: n, color: c, lvl: l, alive: true, beaten: 0, friendUntil: 0 })),
    vassals: [], vassalOf: "", lastTax: Date.now(),
  };
}

// ───────────────────────── 세계 지도 만들기 (항상 같은 모양) ─────────────────────────
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const MAP = (() => {
  const W = 960, H = 560, CS = 4, GW = W / CS, GH = H / CS;
  const conts = [[220, 190, 175, 120], [290, 400, 120, 95], [600, 175, 210, 110], [710, 390, 160, 110], [470, 310, 95, 75], [870, 110, 70, 60], [110, 470, 70, 50]];
  const land = (x, y) => { let v = -1; for (const [cx, cy, rx, ry] of conts) v = Math.max(v, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2); return v + 0.13 * Math.sin(x * 0.045) * Math.cos(y * 0.055) > 0; };
  const r = rng(20261221);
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
  return { W, H, CS, GW, GH, cell, regions };
})();

const natColor = (i) => (i === 0 ? S.color : S.nations[i - 1].color);
const natName = (i) => (i === 0 ? S.name : S.nations[i - 1].name);
const regionsOf = (i) => S.owner.filter((o) => o === i).length;
let selNation = -1;

function drawMap() {
  const cv = $("#map"), g = cv.getContext("2d");
  const { W, H, CS, GW, GH, cell, regions } = MAP;
  g.fillStyle = "#123a5a"; g.fillRect(0, 0, W, H);
  // 물결
  g.strokeStyle = "#ffffff0d"; g.lineWidth = 1;
  for (let y = 10; y < H; y += 18) { g.beginPath(); for (let x = 0; x <= W; x += 12) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 2); g.stroke(); }
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const c = cell[gy * GW + gx]; if (c < 0) continue;
    const o = S.owner[c];
    g.fillStyle = natColor(o);
    g.globalAlpha = selNation === o ? 1 : 0.78;
    g.fillRect(gx * CS, gy * CS, CS, CS);
  }
  g.globalAlpha = 1;
  // 경계선
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const c = cell[gy * GW + gx]; if (c < 0) continue;
    const right = gx + 1 < GW ? cell[gy * GW + gx + 1] : -1, down = gy + 1 < GH ? cell[(gy + 1) * GW + gx] : -1;
    for (const [n, dx, dy] of [[right, 1, 0], [down, 0, 1]]) {
      if (n === c) continue;
      const nat = n >= 0 && S.owner[n] !== S.owner[c];
      g.fillStyle = n < 0 ? "#0b2236" : nat ? "#ffffffd0" : "#00000040";
      if (dx) g.fillRect(gx * CS + CS - 1, gy * CS, nat ? 2 : 1, CS); else g.fillRect(gx * CS, gy * CS + CS - 1, CS, nat ? 2 : 1);
    }
  }
  // 수도 별
  regions.forEach((R, i) => {
    if (!R.capital) return;
    g.fillStyle = "#fff"; g.font = "16px sans-serif"; g.textAlign = "center"; g.fillText("★", R.x, R.y + 5);
  });
  // 나라 이름
  for (let k = 0; k <= S.nations.length; k++) {
    let sx = 0, sy = 0, n = 0;
    S.owner.forEach((o, i) => { if (o === k) { sx += regions[i].cx; sy += regions[i].cy; n++; } });
    if (!n) continue;
    // 이름은 평균 위치에서 가장 가까운 "자기 땅" 위에
    let bi = -1, bd = 1e12;
    S.owner.forEach((o, i) => { if (o === k) { const d = (regions[i].cx - sx / n) ** 2 + (regions[i].cy - sy / n) ** 2; if (d < bd) { bd = d; bi = i; } } });
    sx = regions[bi].cx; sy = regions[bi].cy; n = 1;
    g.font = "bold 15px sans-serif"; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "#000c";
    const label = (k === 0 ? "👑 " : "") + natName(k);
    g.strokeText(label, sx / n, sy / n - 10); g.fillStyle = "#fff"; g.fillText(label, sx / n, sy / n - 10);
  }
}
$("#map").addEventListener("click", (e) => {
  const cv = $("#map"), rc = cv.getBoundingClientRect();
  const x = (e.clientX - rc.left) * (MAP.W / rc.width), y = (e.clientY - rc.top) * (MAP.H / rc.height);
  const c = MAP.cell[Math.floor(y / MAP.CS) * MAP.GW + Math.floor(x / MAP.CS)];
  selNation = c >= 0 ? S.owner[c] : -1;
  drawMap(); renderNations();
});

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
    ${S.vassalOf ? `<span class="tag">${esc(S.vassalOf)}의 속국</span>` : ""}
    <span class="st">돈 <b class="money">${won(S.money)}</b></span>
    <span class="st">병사 <b>${S.soldiers}</b>명</span>
    <span class="st">영토 <b>${regionsOf(0)}</b>칸</span>
    <span class="st">전력 <b>${myPower().toLocaleString()}</b></span>
    <span class="st">승리 <b>${S.wins}</b> · 패배 <b>${S.losses}</b></span>
    <span class="st" id="netSt"></span>`;
  renderNetStatus();
}
function renderNations() {
  const el = $("#nations");
  let h = `<div class="card"><h4>내 나라: ${esc(S.name)}</h4><div class="s">영토 ${regionsOf(0)}칸 · 전력 ${myPower().toLocaleString()}${S.vassals.length ? `<br>속국: ${S.vassals.map(esc).join(", ")}` : ""}</div>
    <div class="muted">다른 나라를 이기면 <span class="money">15,000원</span>을 받고, 그 나라를 그대로 두거나 내 영토로 만들 수 있어요.</div></div>`;
  S.nations.forEach((n, k) => {
    const i = k + 1, rc = regionsOf(i);
    const friend = n.friendUntil > Date.now();
    const status = !n.alive || rc === 0 ? `<span class="tag g">내 영토가 됨</span>` : friend ? `<span class="tag">휴전 중</span>` : "";
    h += `<div class="card nat ${selNation === i ? "sel" : ""}"><span class="dot" style="background:${n.color}"></span>
      <div class="info"><b>${esc(n.name)}</b> ${status}<br><span class="muted">강함 ${"★".repeat(Math.min(10, Math.round(n.lvl + n.beaten * 0.7)))} · 영토 ${rc}칸</span></div>
      ${n.alive && rc > 0 ? `<button data-ch="${i}">결투 신청</button>${Object.keys(S.nukes).length ? `<button data-nk="${i}" title="핵무기로 공격">☢️</button>` : ""}` : ""}</div>`;
  });
  el.innerHTML = h;
  el.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => challengeAI(+b.dataset.ch)));
  el.querySelectorAll("[data-nk]").forEach((b) => (b.onclick = () => nukeNation(+b.dataset.nk)));
}

let gunCat = "pistol", vehType = "tank";
function gunCard(g) {
  const own = S.guns[g.id];
  const s = gunStats(g.id, own ? own.eq : {});
  const eqNames = own ? Object.values(own.eq).map((a) => ATT[a].name).join(", ") : "";
  const tags = (S.heroGun === g.id ? `<span class="tag g">내 무기</span>` : "") + (S.armyGun === g.id ? `<span class="tag g">군대 무기</span>` : "");
  return `<div class="card ${own ? "own" : ""}"><h4>${esc(g.name)} ${tags}</h4>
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
    <div class="grid">${VEH.filter((v) => v.type === vehType).map((v) => `<div class="card ${S.veh[v.id] ? "own" : ""}"><h4>${esc(v.name)} ${S.veh[v.id] ? `<span class="tag g">${S.veh[v.id]}대 있음</span>` : ""}</h4>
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
    <div class="grid">${NUKES.map((n) => `<div class="card ${S.nukes[n.id] ? "own" : ""}"><h4>☢️ ${esc(n.name)} ${S.nukes[n.id] ? `<span class="tag g">${S.nukes[n.id]}개 있음</span>` : ""}</h4>
      <div class="c">${n.country}</div><div class="s">폭발력 ${n.kt >= 1000 ? n.kt / 1000 + "메가톤" : n.kt + "킬로톤"} · 반경 ${nukeRadius(n.kt)}m</div>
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
function show(id) { document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === id)); }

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
    $("#mAuto").onclick = () => autoBattle(cfg(), ctx);
    $("#mFight").onclick = () => {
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
  const win = Math.random() < chance;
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

function finishBattle(res, c, ctx) {
  S.soldiers = Math.max(0, S.soldiers - (res.lostSoldiers || 0));
  for (const id of res.usedNukes || []) { S.nukes[id]--; if (S.nukes[id] <= 0) delete S.nukes[id]; }
  save();
  if (ctx.kind === "human") return humanResult(res, c, ctx);
  const n = S.nations[ctx.idx - 1];
  const summary = `걸린 시간 ${Math.floor(res.time / 60)}분 ${res.time % 60}초 · 쓰러뜨린 적 ${res.kills} · 잃은 병사 ${res.lostSoldiers || 0}명${res.usedNukes && res.usedNukes.length ? ` · 쓴 핵무기 ${res.usedNukes.length}개` : ""}`;
  if (res.won) {
    S.money += WIN_MONEY; S.wins++; save();
    modal(`<h2>🏆 승리! ${esc(n.name)}을(를) 이겼어요!</h2><div class="s" style="font-size:16px">상금 <b class="money">+${won(WIN_MONEY)}</b><br>${summary}</div>
      <h3>${esc(n.name)}을(를) 어떻게 할까요?</h3>
      <div class="btns"><button id="mLeave">그대로 두기 (휴전)</button><button class="main" id="mAnnex">내 영토로 만들기 (${regionsOf(ctx.idx)}칸)</button></div>`);
    $("#mLeave").onclick = () => { n.beaten++; n.friendUntil = Date.now() + 180000; save(); closeModal(); refresh(); toast(`${n.name}을(를) 그대로 두었어요. 3분 동안 휴전해요.`); };
    $("#mAnnex").onclick = () => {
      S.owner = S.owner.map((o) => (o === ctx.idx ? 0 : o)); n.alive = false; save(); closeModal(); curTab = "map";
      document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x.dataset.t === "map"));
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x.id === "tab-map"));
      refresh(); toast(`${n.name}이(가) 내 영토가 되었어요! 🎉`);
      if (S.nations.every((x) => !x.alive)) setTimeout(() => modal(`<h2>🌍 세계 통일!</h2><div class="s" style="font-size:16px">${esc(S.name)}이(가) 세계의 모든 나라를 차지했어요! 계속 무기를 모으고, 사람들과 결투해 보세요.</div><div class="btns"><button class="main" onclick="closeModal()">좋아요</button></div>`), 400);
    };
  } else {
    S.losses++;
    let lostRegion = "";
    const mine = S.owner.map((o, i) => (o === 0 && !MAP.regions[i].capital ? i : -1)).filter((i) => i >= 0);
    if (mine.length && n.alive) { const r = mine[Math.floor(Math.random() * mine.length)]; S.owner[r] = ctx.idx; lostRegion = `<br>영토 1칸을 ${esc(n.name)}에게 빼앗겼어요.`; }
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
  modal(`<h2>☢️ ${esc(n.name)}을(를) 핵무기로 공격할까요?</h2><div class="muted">핵무기는 한 번 쓰면 없어져요. 성공하면 결투에서 이긴 것과 같아요.</div>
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
  else if (m.t === "list") { online = m.nations; renderNetStatus(); if (curTab === "online") renderOnline(); }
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
function enterHQ() { show("hq"); refresh(); }
(function init() {
  $("#swatches").innerHTML = COLORS.map((c, k) => `<div class="sw ${k ? "" : "sel"}" data-c="${c}" style="background:${c}"></div>`).join("");
  document.querySelectorAll(".sw").forEach((s) => (s.onclick = () => { pickedColor = s.dataset.c; document.querySelectorAll(".sw").forEach((x) => x.classList.toggle("sel", x === s)); }));
  const saved = load();
  if (saved && saved.v === 1 && Array.isArray(saved.owner) && saved.owner.length === MAP.regions.length) { $("#contGame").style.display = ""; $("#newGame").style.display = "none"; $("#contBtn").textContent = `이어서 하기 — ${saved.name}`; }
  $("#contBtn").onclick = () => { S = load(); enterHQ(); };
  $("#resetBtn").onclick = () => { if (confirm("지금 나라를 지우고 새로 만들까요?")) { localStorage.removeItem(SAVE_KEY); $("#contGame").style.display = "none"; $("#newGame").style.display = ""; } };
  const start = () => {
    const name = $("#nameIn").value.trim();
    if (!name) { $("#nameIn").focus(); toast("나라 이름을 정해 주세요!"); return; }
    S = newState(name.slice(0, 14), pickedColor); save(); enterHQ();
    modal(`<h2>👑 ${esc(S.name)} 건국!</h2><div class="s" style="font-size:15px;line-height:1.8">시작 돈 <b class="money">10,000원</b>, 병사 20명, 글록 17과 AK-47을 받았어요.<br>
      • 무기고에서 총과 부착품을 사세요.<br>• 탱크·전투기·군함·핵무기도 돈으로 사야 해요.<br>• 다른 나라에 결투를 걸거나, 걸어오는 결투를 받아 보세요.<br>• 이기면 <b class="money">15,000원</b>! 그 나라를 그대로 두거나 내 영토로 만들 수 있어요.</div>
      <div class="btns"><button class="main" onclick="closeModal()">시작!</button></div>`);
  };
  $("#startBtn").onclick = start;
  $("#nameIn").addEventListener("keydown", (e) => { if (e.key === "Enter") start(); });
  connect();
  setInterval(() => {
    if (!S) return;
    sendNation();
    const now = Date.now();
    if (now - S.lastTax >= TAX_EVERY) {
      const n = Math.floor((now - S.lastTax) / TAX_EVERY);
      const tax = n * regionsOf(0) * TAX_PER_REGION;
      S.lastTax += n * TAX_EVERY; S.money += tax; save();
      if (!inBattle) { renderBar(); toast(`세금 +${won(tax)} (영토 ${regionsOf(0)}칸)`); if (curTab !== "map") refresh(); }
    }
  }, 1000);
  // AI 나라들이 가끔 결투를 걸어와요 (1분 30초 ~ 2분 30초마다)
  const next = () => setTimeout(() => { aiChallenges(); next(); }, 90000 + Math.random() * 60000);
  next();
})();
