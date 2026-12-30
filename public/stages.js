// 나라 전쟁 - 단계(스테이지). 한 단계의 나라를 모두 이기면 새 세계 지도와 더 강한 나라들이 있는 다음 단계가 열려요.
"use strict";
// 색: ground 땅 3가지, road 길, tex 땅 무늬 [바탕색, 색상, 진하기%, 밝기%], leaves 나뭇잎, sky/horizon 하늘, sun/amb 빛, sunI/ambI 빛 세기
const STAGES = [
  { name: "초록 대륙", icon: "🌿", seed: 20261221,
    conts: [[220, 190, 175, 120], [290, 400, 120, 95], [600, 175, 210, 110], [710, 390, 160, 110], [470, 310, 95, 75], [870, 110, 70, 60], [110, 470, 70, 50]],
    nations: [["레드스톤 공화국", "#c0392b"], ["초원 부족연합", "#7cb342"], ["사막왕국 알자르", "#d4a24c"], ["푸른섬 연합", "#26a6d9"], ["북해 연방", "#6a5acd"], ["철의 제국", "#78909c"], ["태양 제국", "#ff9800"], ["흑룡 연방", "#3d3d3d"]],
    look: { ground: [0x8db36a, 0x7aa257, 0x9bb870], road: 0xa58a62, tex: ["#7c9c5a", 85, 30, 40], leaves: [0x2f6b34, 0x3c7d3a, 0x285a2e, 0x4a8a3f, 0x5e7f33], sky: 0x3f7fd0, horizon: 0xbcd6ea, sun: 0xfff1dc, amb: 0xe6f0ff, sunI: 1.05, ambI: 0.7, mapLand: "#5e8a46" } },
  { name: "황금 사막", icon: "🏜️", seed: 31,
    conts: [[480, 280, 330, 170], [140, 130, 105, 80], [850, 440, 90, 80], [830, 110, 95, 65], [130, 440, 95, 75]],
    nations: [["모래바람 부족", "#b5651d"], ["오아시스 왕국", "#1fa37a"], ["붉은낙타 연맹", "#d9483b"], ["황금탑 제국", "#e0b020"], ["전갈 기사단", "#5b2a86"], ["신기루 공국", "#5fb7c9"], ["태양신 교단", "#f07c1d"], ["사막폭풍 군단", "#4a4036"]],
    look: { ground: [0xf0cf92, 0xe3bd7a, 0xf5dba6], road: 0xb08a55, tex: ["#d8bd8a", 38, 38, 66], leaves: [0x7f8f3f, 0x6d8038, 0x91984a, 0x5f7433, 0xa09a50], sky: 0x4a92d8, horizon: 0xf0dfba, sun: 0xffe9b8, amb: 0xfff0d8, sunI: 1.1, ambI: 0.65, mapLand: "#c9a565" } },
  { name: "얼음 나라", icon: "❄️", seed: 77,
    conts: [[230, 150, 200, 110], [730, 160, 190, 115], [250, 420, 190, 100], [720, 420, 200, 105], [480, 285, 110, 80]],
    nations: [["서리늑대 부족", "#7f8c9a"], ["빙하 공화국", "#39a9db"], ["오로라 왕국", "#2ecc8f"], ["눈보라 연합", "#8e7cc3"], ["얼음성 기사단", "#2456a6"], ["붉은곰 제국", "#b03030"], ["북극성 연방", "#e0a030"], ["영원한 겨울 군단", "#2c2f3a"]],
    look: { ground: [0xf2f6fb, 0xe2ebf4, 0xffffff], road: 0xa9a398, tex: ["#dde6ee", 208, 20, 84], leaves: [0xc9dbe4, 0x5d8478, 0xdfeaf0, 0x47705f, 0xb4ccd6], sky: 0x6fa3cf, horizon: 0xdce8f1, sun: 0xf4f8ff, amb: 0xdfeaff, sunI: 0.8, ambI: 0.6, mapLand: "#c3d2de" } },
  { name: "노을 섬", icon: "🌇", seed: 105,
    conts: [[160, 140, 130, 90], [470, 120, 140, 80], [790, 150, 130, 95], [170, 410, 135, 100], [480, 390, 150, 110], [800, 420, 130, 95]],
    nations: [["산호섬 왕국", "#ff7f66"], ["해적 연합", "#3a3a44"], ["진주만 공화국", "#c9b8d8"], ["화살고래 부족", "#2f7fb8"], ["노을빛 제국", "#e2562b"], ["천둥섬 연방", "#8a6fd1"], ["바다용 기사단", "#159a8c"], ["붉은달 함대", "#8c1c3a"]],
    look: { ground: [0xa9a45c, 0x978f4e, 0xbcae66], road: 0x9a7350, tex: ["#92904f", 62, 32, 42], leaves: [0x8a5a2b, 0xa8642c, 0x6f6a30, 0xb8752f, 0x5d6630], sky: 0x4d5fa8, horizon: 0xf2a878, sun: 0xffb27a, amb: 0xffd9c4, sunI: 1.05, ambI: 0.6, mapLand: "#8c8748" } },
  { name: "화산 세계", icon: "🌋", seed: 209,
    conts: [[300, 200, 250, 140], [700, 330, 220, 170], [170, 440, 120, 80], [820, 90, 100, 60], [450, 460, 110, 60]],
    nations: [["용암 부족", "#e0401c"], ["검은재 왕국", "#5a5a5e"], ["불꽃 기사단", "#ff9d2e"], ["유황 공화국", "#c6c232"], ["마그마 제국", "#a01e2c"], ["흑요석 연방", "#3b3258"], ["불사조 연합", "#d85fa0"], ["종말의 군단", "#17181c"]],
    look: { ground: [0x7b6f68, 0x695e58, 0x8a7a70], road: 0x54473f, tex: ["#6f655e", 18, 12, 36], leaves: [0x3a332e, 0x4a3b30, 0x5a4030, 0x332f2c, 0x6a4630], sky: 0x2d2640, horizon: 0xb5613f, sun: 0xffa070, amb: 0xffc4a8, sunI: 0.95, ambI: 0.6, mapLand: "#6b5e55" } },
];
// 5단계를 넘으면 같은 분위기가 새 지도와 더 강한 나라로 다시 나와요
const stageDef = (n) => { const d = STAGES[(n - 1) % STAGES.length]; return n > STAGES.length ? { ...d, seed: d.seed + n * 1009 } : d; };
const stageNations = (n) => stageDef(n).nations.map(([name, color], i) => ({ name, color, lvl: i + 1 + (n - 1) * 2, alive: true, beaten: 0, friendUntil: 0 }));
// 지금 저장된 단계 (지도는 페이지가 열릴 때 이 단계로 만들어요)
const STAGE_NO = (() => { try { return Math.max(1, Math.floor(JSON.parse(localStorage.getItem("nation-war-save-v1")).stage) || 1); } catch (e) { return 1; } })();
const STAGE = stageDef(STAGE_NO), LOOK = STAGE.look;
