// 貼紙圖集：編號、標語、警示條紋、旗幟圖案。用 2D canvas 畫好再當成貼圖。
const W = 2048, H = 1024;
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",sans-serif';
const NUM = '"DIN Alternate","Avenir Next Condensed","Bahnschrift","Roboto Condensed","Arial Narrow",sans-serif';
const R = {}; // 名稱 -> [x,y,w,h]

export const decal = (name) => { const r = R[name] || LAYOUT[name]; return [(r[0] + 1) / W, (r[1] + 1) / H, (r[0] + r[2] - 1) / W, (r[1] + r[3] - 1) / H]; };

const LAYOUT = {
  banner: [0, 0, 1024, 192], floor: [1024, 0, 512, 512], hazard: [0, 192, 512, 64], checker: [512, 192, 512, 64],
  sponsor0: [0, 256, 256, 96], sponsor1: [256, 256, 256, 96], sponsor2: [512, 256, 256, 96], sponsor3: [768, 256, 256, 96],
  star: [0, 352, 128, 128], bolt: [128, 352, 128, 128], arrow: [256, 352, 128, 128], warn: [384, 352, 128, 128], face: [512, 352, 128, 128], gear: [640, 352, 128, 128], fix: [768, 352, 256, 64], maker: [768, 416, 256, 64],
  chart: [1536, 0, 256, 256], map: [1792, 0, 256, 256], plan: [1536, 256, 512, 256], blimp: [0, 640, 768, 192],
};
for (let i = 0; i < 10; i++) LAYOUT['n' + i] = [i * 96, 512, 96, 128];

export function drawAtlas() {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const at = (k, fn) => { const [x, y, w, h] = LAYOUT[k]; R[k] = LAYOUT[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const text = (s, x, y, size, color, o = {}) => { g.font = `${o.weight || 900} ${size}px ${o.num ? NUM : FONT}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.sw || size * 0.16; g.strokeStyle = o.stroke; g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y); };

  at('banner', (w, h) => {
    g.fillStyle = '#fff8e8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8412f'; g.fillRect(0, 0, w, 20); g.fillRect(0, h - 20, w, 20);
    for (const s of [0, 1]) for (let i = 0; i < 4; i++) { g.fillStyle = ['#1e78d8', '#ffc226', '#e8412f', '#22b07d'][i]; g.beginPath(); const x = s ? w - 40 - i * 34 : 40 + i * 34, k = s ? -1 : 1; g.moveTo(x, 20); g.lineTo(x + 24 * k, 20); g.lineTo(x - 16 * k, h - 20); g.lineTo(x - 40 * k, h - 20); g.fill(); }
    text('扭力盃', w / 2 - 130, h / 2 + 4, 116, '#1c2b4a'); text('TORQUE', w / 2 + 170, h / 2 - 24, 60, '#e8412f', { num: 1 }); text('CUP', w / 2 + 170, h / 2 + 34, 60, '#1e78d8', { num: 1 });
  });
  at('blimp', (w, h) => { text('扭力盃', w / 2, h / 2 + 6, 170, '#ffffff', { stroke: '#1c2b4a', sw: 26 }); });
  at('floor', (w) => {
    const c = w / 2; g.clearRect(0, 0, w, w);
    g.lineWidth = 16; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(c, c, 236, 0, 7); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.arc(c, c, 214, 0, 7); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(c + Math.cos(a) * 170, c + Math.sin(a) * 170); } g.fill();
    g.fillStyle = '#e8412f'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(c + Math.cos(a) * 148, c + Math.sin(a) * 148); } g.fill();
    text('扭力', c, c - 46, 108, '#ffffff'); text('盃', c, c + 62, 108, '#ffffff');
  });
  at('hazard', (w, h) => { g.fillStyle = '#ffc226'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c2b4a'; for (let x = -h; x < w + h; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 32 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
  at('checker', (w, h) => { for (let x = 0; x < w / 32; x++) for (let y = 0; y < h / 32; y++) { g.fillStyle = (x + y) % 2 ? '#1c2b4a' : '#ffffff'; g.fillRect(x * 32, y * 32, 32, 32); } });
  const sp = [['好鎖螺絲', '#1e78d8', '#ffffff'], ['油嘴牌機油', '#ffc226', '#1c2b4a'], ['阿嘉洗車', '#22b07d', '#ffffff'], ['齒輪早餐店', '#e8412f', '#fff8e8']];
  sp.forEach(([s, bg, fg], i) => at('sponsor' + i, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16); text(s, w / 2, h / 2 + 2, s.length > 4 ? 44 : 50, fg); }));
  at('star', (w) => { g.fillStyle = '#ffffff'; poly(g, w / 2, w / 2, 58, 25, 5, -Math.PI / 2); });
  at('gear', (w) => { g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 10; i++) for (const [k, r] of [[0, 42], [0.2, 58], [0.5, 58], [0.7, 42]]) { const a = ((i + k) / 10) * Math.PI * 2; g.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } g.closePath(); g.arc(w / 2, w / 2, 18, 0, 7, true); g.fill('evenodd'); });
  at('bolt', () => { g.fillStyle = '#ffc226'; g.strokeStyle = '#1c2b4a'; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); for (const p of [[74, 8], [26, 72], [58, 72], [46, 120], [102, 50], [68, 50], [84, 8]]) g.lineTo(...p); g.closePath(); g.stroke(); g.fill(); });
  at('arrow', (w, h) => { g.fillStyle = '#ffffff'; g.beginPath(); for (const p of [[14, 50], [68, 50], [68, 22], [116, 64], [68, 106], [68, 78], [14, 78]]) g.lineTo(...p); g.fill(); });
  at('warn', () => { g.fillStyle = '#ffc226'; g.strokeStyle = '#1c2b4a'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(64, 14); g.lineTo(118, 110); g.lineTo(10, 110); g.closePath(); g.stroke(); g.fill(); text('!', 64, 78, 70, '#1c2b4a'); });
  at('face', () => { g.fillStyle = '#1c2b4a'; g.beginPath(); g.arc(40, 54, 12, 0, 7); g.arc(88, 54, 12, 0, 7); g.fill(); g.strokeStyle = '#1c2b4a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(64, 66, 28, 0.35, Math.PI - 0.35); g.stroke(); });
  at('fix', (w, h) => { text('定期保養', w / 2, h / 2 + 2, 46, '#ffffff'); });
  at('maker', (w, h) => { text('TQ-07', w / 2, h / 2 + 2, 54, '#1c2b4a', { num: 1 }); });
  for (let i = 0; i < 10; i++) at('n' + i, (w, h) => text(String(i), w / 2, h / 2 + 6, 124, '#ffffff', { num: 1 }));
  // 工坊牆上的紙
  at('chart', (w, h) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, h); text('對戰表', w / 2, 30, 32, '#1c2b4a'); g.strokeStyle = '#e8412f'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { const y = 66 + i * 46; g.strokeRect(18, y, 62, 28); g.beginPath(); g.moveTo(80, y + 14); g.lineTo(108, y + 14); g.stroke(); } for (let i = 0; i < 2; i++) { const y = 88 + i * 92; g.beginPath(); g.moveTo(108, y - 8); g.lineTo(108, y + 38); g.moveTo(108, y + 14); g.lineTo(140, y + 14); g.stroke(); g.strokeRect(140, y, 58, 28); } });
  at('map', (w, h) => { g.fillStyle = '#d8efff'; g.fillRect(0, 0, w, h); g.fillStyle = '#7ccf8a'; poly(g, 90, 120, 90, 66, 7, 0.4); poly(g, 190, 180, 60, 42, 6, 1); g.fillStyle = '#e8412f'; g.beginPath(); g.arc(104, 104, 11, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(104, 104); g.lineTo(186, 176); g.stroke(); });
  at('plan', (w, h) => {
    g.fillStyle = '#2f7fd6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeRect(196, 74, 118, 96); g.strokeRect(226, 34, 58, 36); g.strokeRect(150, 84, 38, 78); g.strokeRect(322, 84, 38, 78); g.strokeRect(210, 176, 36, 58); g.strokeRect(264, 176, 36, 58); g.beginPath(); g.arc(255, 122, 24, 0, 7); g.stroke();
    text('R-07', 72, 40, 34, '#ffffff', { num: 1 }); text('組裝圖', 446, 220, 30, '#ffffff');
  });
  return cv;
}
function poly(g, x, y, R1, R2, n, rot) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R2 : R1, a = rot + (i / (n * 2)) * Math.PI * 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }
