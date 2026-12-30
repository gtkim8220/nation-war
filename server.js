// 나라 전쟁 서버: 게임 페이지를 내보내고, /ws 로 접속한 나라들을 서로 이어 줍니다.
// - 접속한 나라 목록을 모두에게 알려 줍니다.
// - 결투 신청 / 수락 / 거절을 전해 줍니다.
// - 두 나라가 각자 싸운 결과를 받아 누가 이겼는지 정해 줍니다.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT) || 8080;
const PUBLIC = path.join(__dirname, "public");
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 50;
const MAX_MSG = 16 * 1024;
const BATTLE_TIMEOUT = 10 * 60 * 1000; // 10분 안에 결과가 안 오면 온 쪽 기준으로 정함

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon" };

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, "http://x"); } catch { res.writeHead(400); return res.end(); }
  if (url.pathname === "/healthz") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  let file;
  try { file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname))); } catch { res.writeHead(400); return res.end(); }
  if (file.includes("\0")) { res.writeHead(400); return res.end(); } // 널 문자(%00)가 든 주소는 파일을 읽을 때 예외가 나 서버가 꺼져요
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("not found"); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    res.end(buf);
  });
});

const peers = new Map();   // id -> { ws, alive, nation }
const battles = new Map(); // bid -> { a, b, state, res: {}, timer }

const str = (v, n) => String(v == null ? "" : v).slice(0, n);
const num = (v, max) => { v = Number(v); return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
function cleanNation(n) {
  if (!n || typeof n !== "object") return null;
  return {
    name: str(n.name, 20) || "이름 없는 나라",
    color: /^#[0-9a-fA-F]{6}$/.test(n.color) ? n.color : "#4a90e2",
    power: num(n.power, 1e12),
    regions: num(n.regions, 999),
    soldiers: num(n.soldiers, 1e6),
    armyGun: str(n.armyGun, 24),
    heroGun: str(n.heroGun, 24),
    veh: Array.isArray(n.veh) ? n.veh.slice(0, 40).map((v) => str(v, 24)) : [],
    vassalOf: str(n.vassalOf, 20),
    busy: !!n.busy,
  };
}
function send(id, msg) { const p = peers.get(id); if (p && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
function sendList() {
  const nations = [...peers].filter(([, p]) => p.nation).map(([id, p]) => ({ id, ...p.nation }));
  const s = JSON.stringify({ t: "list", nations });
  for (const [, p] of peers) if (p.ws.readyState === 1) p.ws.send(s);
}

function decide(bid) {
  const b = battles.get(bid);
  if (!b || b.state === "done") return;
  b.state = "done";
  clearTimeout(b.timer);
  const ra = b.res[b.a], rb = b.res[b.b];
  let winner;
  if (ra && !rb) winner = b.a;
  else if (rb && !ra) winner = b.b;
  else if (!ra && !rb) winner = Math.random() < 0.5 ? b.a : b.b;
  else if (ra.won && !rb.won) winner = b.a;
  else if (rb.won && !ra.won) winner = b.b;
  else if (ra.won && rb.won) winner = ra.time <= rb.time ? b.a : b.b; // 둘 다 이기면 더 빨리 이긴 쪽
  else winner = ra.kills >= rb.kills ? b.a : b.b;                      // 둘 다 지면 더 많이 쓰러뜨린 쪽
  const loser = winner === b.a ? b.b : b.a;
  const nameOf = (id) => (peers.get(id) && peers.get(id).nation ? peers.get(id).nation.name : b.names[id] || "상대 나라");
  send(winner, { t: "outcome", bid, win: true, vs: nameOf(loser) });
  send(loser, { t: "outcome", bid, win: false, vs: nameOf(winner) });
  b.winner = winner; b.loser = loser;
  setTimeout(() => battles.delete(bid), 5 * 60 * 1000);
}

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_MSG });
wss.on("connection", (ws) => {
  ws.on("error", () => {}); // 가득 차서 거절한 접속의 오류도 받아야 서버가 꺼지지 않아요
  if (peers.size >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: "full" })); return ws.close(); }
  const id = crypto.randomBytes(6).toString("hex");
  const me = { ws, alive: true, nation: null };
  peers.set(id, me);
  ws.send(JSON.stringify({ t: "hello", id }));
  sendList();

  ws.on("pong", () => { me.alive = true; });
  ws.on("message", (buf) => {
    let m;
    try { m = JSON.parse(buf); } catch { return; }
    if (!m || typeof m !== "object") return;
    if (m.t === "nation") { me.nation = cleanNation(m.nation); return sendList(); }
    if (!me.nation) return;
    if (m.t === "challenge") {
      const to = str(m.to, 20);
      if (to === id || !peers.get(to) || !peers.get(to).nation) return;
      const bid = crypto.randomBytes(6).toString("hex");
      battles.set(bid, { a: id, b: to, state: "pending", res: {}, names: { [id]: me.nation.name, [to]: peers.get(to).nation.name } });
      send(to, { t: "challenged", bid, from: id, nation: me.nation });
      send(id, { t: "sent", bid, to: peers.get(to).nation.name });
      return;
    }
    if (m.t === "answer") {
      const b = battles.get(str(m.bid, 20));
      if (!b || b.b !== id || b.state !== "pending") return;
      if (!m.accept || !peers.get(b.a)) { b.state = "done"; send(b.a, { t: "declined", bid: m.bid, by: me.nation.name }); return; }
      b.state = "fight";
      const na = peers.get(b.a).nation, nb = me.nation;
      send(b.a, { t: "start", bid: m.bid, enemy: nb });
      send(b.b, { t: "start", bid: m.bid, enemy: na });
      b.timer = setTimeout(() => decide(m.bid), BATTLE_TIMEOUT);
      return;
    }
    if (m.t === "result") {
      const b = battles.get(str(m.bid, 20));
      if (!b || b.state !== "fight" || (b.a !== id && b.b !== id)) return;
      b.res[id] = { won: !!m.won, time: num(m.time, 1e6), kills: num(m.kills, 1e6) };
      if (b.res[b.a] && b.res[b.b]) decide(m.bid);
      return;
    }
    if (m.t === "annex") {
      const b = battles.get(str(m.bid, 20));
      if (!b || b.winner !== id || b.annexed) return;
      b.annexed = true;
      send(b.loser, { t: "annexed", by: me.nation.name });
      return;
    }
  });
  ws.on("close", () => {
    peers.delete(id);
    for (const [bid, b] of battles) {
      if (b.state === "fight" && (b.a === id || b.b === id)) { delete b.res[id]; const other = b.a === id ? b.b : b.a; b.res[other] = b.res[other] || { won: true, time: 1e6, kills: 0 }; decide(bid); }
      if (b.state === "pending" && (b.a === id || b.b === id)) { b.state = "done"; send(b.a === id ? b.b : b.a, { t: "declined", bid, by: "연결이 끊긴 나라" }); }
    }
    sendList();
  });
});

setInterval(() => {
  for (const [id, p] of peers) {
    if (!p.alive) { p.ws.terminate(); continue; }
    p.alive = false; p.ws.ping();
  }
}, 15000);

server.listen(PORT, () => console.log(`나라 전쟁 서버: http://localhost:${PORT}`));
