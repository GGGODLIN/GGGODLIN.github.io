// 亂數：整場只由一個種子決定，每種擲骰各有一條自己的序列。
// 好處：同一個對手再打一次，第 k 下揮擊擲的骰子跟上次一樣，
// 玩家調整零件後的變化就是配置造成的，不會被運氣蓋過。

function mix(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return mix(h);
}

export function hash2(a, b) {
  return mix(Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae3d));
}

// 依序取用的亂數（生成零件、抽獎品用）
export class Rng {
  constructor(seed) { this.s = seed >>> 0; this.i = 0; }
  next() { return hash2(this.s, this.i++) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  weighted(entries) { // [[value, weight], ...]
    const total = entries.reduce((a, e) => a + e[1], 0);
    let x = this.next() * total;
    for (const [v, w] of entries) { x -= w; if (x < 0) return v; }
    return entries[entries.length - 1][0];
  }
  shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}

// 戰鬥用：roll('p.hit') 取該序列的下一顆骰子
export class Dice {
  constructor(seed) { this.seed = seed >>> 0; this.streams = new Map(); }
  roll(name) {
    let st = this.streams.get(name);
    if (!st) { st = { key: hash2(this.seed, hashString(name)), i: 0 }; this.streams.set(name, st); }
    return hash2(st.key, st.i++) / 4294967296;
  }
  chance(name, p) { return this.roll(name) < p; }
  int(name, a, b) { return a + Math.floor(this.roll(name) * (b - a + 1)); }
}
