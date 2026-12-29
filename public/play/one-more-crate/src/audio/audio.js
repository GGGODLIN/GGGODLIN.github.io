// 播放：把 synth.js 算好的波形接上 WebAudio，並依戰況與沙暴遠近即時編曲。
import { SOUNDS, SR, impulse } from './synth.js';

const semi = (n) => 2 ** (n / 12);
/**
 * 三首曲子，樂器都是營地裡撿得到的東西：吉他、口哨、油桶、鐵管、沙鈴。
 * scale 是相對根音的半音；gtr、tune 寫音階級數，null 是休止，一格是一個十六分音符。
 */
const SONGS = {
  // 營地：不趕時間的大調，吉他分解和弦配口哨
  camp: { root: 0, scale: [0, 2, 4, 7, 9], bpm: 88, bass: [0, 0, -2, -1], gtr: [[0, null, 2, null, null, 4, null, 2, null, null, 5, null, 4, null, 2, null]], air: 0.7, lead: 'whistle',
    tune: [[4, null, null, 5, null, 4, null, null, 2, null, null, null, null, null, null, null], [3, null, null, 4, null, 3, null, null, 1, null, null, null, 0, null, null, null], [4, null, null, 5, null, 7, null, null, 6, null, 5, null, 4, null, null, null], [5, null, null, 4, null, 2, null, null, 0, null, null, null, null, null, null, null]] },
  // 船上：小調，平時留白，打起來和沙暴靠近時一層一層加上去
  run: { root: -3, scale: [0, 3, 5, 7, 10], bpm: 100, bass: [0, 0, 0, -1, 0, 0, 1, 2], gtr: [[0, null, null, 0, null, null, 2, null, 1, null, null, 0, null, null, null, null], [0, null, null, 0, null, null, 3, null, null, 2, null, null, 1, null, null, null]], air: 1, lead: 'gtr',
    tune: [[5, null, null, null, 7, null, 6, null, 5, null, null, null, 3, null, null, null], [null, null, null, null, 3, null, 4, null, 5, null, null, 4, null, null, null, null], [7, null, null, null, 8, null, 7, null, 6, null, 5, null, null, null, null, null], [5, null, 4, null, 3, null, null, null, 2, null, null, null, 0, null, null, null]] },
  // 開車回去：營地那首加上整套鼓
  home: { root: 0, scale: [0, 2, 4, 7, 9], bpm: 116, bass: [0, -2, -1, 0], gtr: [[0, null, 2, 4, null, 2, 5, null, 4, null, 2, null, 4, 2, null, null]], air: 0.8, lead: 'whistle', full: true,
    tune: [[4, null, 5, null, 7, null, null, 5, 4, null, null, null, 2, null, null, null], [5, null, 7, null, 9, null, null, 8, 7, null, null, null, null, null, null, null], [4, null, 5, null, 7, null, null, 5, 4, null, 2, null, 0, null, null, null], [2, null, 3, null, 4, null, 2, null, 0, null, null, null, null, null, null, null]] },
};

export class Audio {
  constructor(settings) { this.set = settings; this.ready = false; this.last = {}; this.mood = 0; this.moodT = 0; this.song = 'camp'; this.combo = 0; this.storm = 0; this.inside = 0; this.comboT = 0; this.raw = {}; this.buf = {}; this.prepare(); }

  /** 瀏覽器要等使用者第一次按鍵或點擊才准出聲。 */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC()), out = c.createDynamicsCompressor(); out.threshold.value = -13; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.18;
    // 柔性限幅：-2.5 dB 以下原樣通過，再大就平順地壓在 0 dB 以內，不破音
    const pre = c.createGain(), lim = c.createWaveShaper(), curve = new Float32Array(2049); pre.gain.value = 0.6; for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) / 0.6, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); } lim.curve = curve; out.connect(pre); pre.connect(lim); lim.connect(c.destination);
    this.master = c.createGain(); this.master.connect(out); this.sfx = c.createGain(); this.music = c.createGain(); this.duck = c.createGain(); this.sfx.connect(this.master); this.music.connect(this.duck); this.duck.connect(this.master);
    // 殘響的取樣率必須和裝置一致，否則瀏覽器會拒絕
    const rv = c.createConvolver(), sr = c.sampleRate, ir = c.createBuffer(2, Math.ceil(2.6 * sr), sr); ir.copyToChannel(impulse(2.6, 9, sr), 0); ir.copyToChannel(impulse(2.6, 23, sr), 1); rv.buffer = ir; this.verb = c.createGain(); this.verb.gain.value = 0.55; this.verb.connect(rv); rv.connect(this.master);
    for (const k of Object.keys(this.raw)) this.bake(k);
    this.apply(); this.ready = true; this.drone(); this.nextT = c.currentTime + 0.2; this.step = 0; this.bar = 0; this.timer = setInterval(() => this.tick(), 45);
  }
  /** 先算最早會用到的。不支援模組型 Worker 時退回主執行緒，分段慢慢算。 */
  prepare() {
    const first = ['tick', 'start', 'mGtr', 'mGtrHi', 'mBass', 'mShake', 'mDrum', 'crank', 'engine', 'stepSand', 'rummage', 'latch', 'pickup', 'part', 'drop0', 'drop1', 'drop2', 'swing', 'hitShell', 'hit', 'crit', 'kill', 'chain', 'hurt', 'roll', 'mTin'], order = [...first, ...Object.keys(SOUNDS).filter((k) => !first.includes(k))];
    const slow = () => { const k = order.find((q) => !this.raw[q] && !this.buf[q]); if (!k) return; this.raw[k] = SOUNDS[k][0](); if (this.ctx) this.bake(k); setTimeout(slow, 60); };
    try { const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const [k, d] = e.data; this.raw[k] = d; if (this.ctx) this.bake(k); }; w.onerror = () => slow(); w.postMessage(order); } catch { slow(); }
  }
  bake(k) { if (this.buf[k]) return this.buf[k]; const d = this.raw[k]; if (!d) return null; const b = this.ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); delete this.raw[k]; return (this.buf[k] = b); }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.sfx.gain.setTargetAtTime(this.set.sfx ** 1.6 * 1.25, t, 0.05); this.music.gain.setTargetAtTime(this.set.music ** 1.6 * 1.15, t, 0.05); }
  pause(on) { if (!this.ctx) return; this.duck.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.2); }
  suspend(on) { if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }

  play(k, { g = 1, r = 1, pan = 0, at = 0, vary = 0.05, wet = 0.16, gap = 0.03, bus = this.sfx } = {}) {
    if (!this.ready || !SOUNDS[k]) return null; const c = this.ctx, t = c.currentTime + at; if (gap && this.last[k] !== undefined && t - this.last[k] < gap) return null; this.last[k] = t;
    const b = this.bake(k); if (!b) return null; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = r * (1 + (Math.random() * 2 - 1) * vary); v.gain.value = SOUNDS[k][1] * g; s.connect(v); let o = v;
    if (pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); v.connect(p); o = p; } o.connect(bus); if (wet) { const w = c.createGain(); w.gain.value = wet * (bus === this.sfx ? this.set.sfx : this.set.music); o.connect(w); w.connect(this.verb); } s.start(t); return s;
  }

  // ───────────── 事件 → 音效 ─────────────
  handle(e, sim) {
    if (!this.ready) return; const p = sim.p, pan = (x) => (x - p.x) / 13, E = e.e, big = E?.elite;
    switch (e.t) {
      // 打鬥
      case 'swing': this.play(e.style === 'twoHand' ? 'swingBig' : ['Rapier', 'Estoc'].includes(sim.char.equip.main?.tpl) ? 'thrust' : 'swing', { at: e.dur * 0.2, r: [1, 1.08, 0.9][e.combo], gap: 0 }); break;
      case 'hit': {
        if (!e.r.total) { this.play('swing', { g: 0.7, r: 1.4 }); break; }
        const k = E.kind === 'loader' || E.kind === 'hermit' ? 'hitSteel' : E.kind === 'crab' ? 'hitShell' : 'hit'; this.play(k, { g: (e.o.main ? 1 : 0.55) * (e.r.outcome === 'glance' ? 0.6 : 1), pan: pan(E.x), gap: 0.022 });
        if (e.r.tier) this.play('crit', { g: 0.8 + e.r.tier * 0.12, r: 1 + e.r.tier * 0.04, pan: pan(E.x) }); break;
      }
      case 'skill': this.play('swingBig', { g: 1.2, r: 0.85, at: e.hit * 0.4 }); break;
      case 'skillHit': this.play(e.key === 'bash' ? 'bash' : e.key === 'vital' ? 'crit' : 'heavy', { g: e.key === 'rend' ? 0.7 : 1, r: e.key === 'shatter' ? 0.86 : e.key === 'rend' ? 1.3 : 1, wet: 0.35 }); break;
      case 'counter': this.play('parry', { g: 1.2 }); break;
      case 'overwhelm': this.play('dodge', { r: 0.6, g: 0.9 }); break;
      case 'status': if (e.kind === 'stun') this.play('stun', { pan: pan(E.x) }); break;
      case 'kill': {
        const t = this.ctx.currentTime; this.combo = this.comboT > t ? this.combo + 1 : 0; this.comboT = t + 2.4; this.play('kill', { pan: pan(E.x), r: big ? 0.7 : 1.05, g: big ? 1.5 : 1, vary: 0.1 });
        this.play('chain', { r: semi([0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(8, this.combo)]), at: 0.3, vary: 0, wet: 0.3, gap: 0 }); if (big) this.play('slam', { g: 0.8, at: 0.05 }); break;
      }
      case 'hurt': { const o = e.r.outcome; if (o === 'block' || o === 'partblock') this.play('block'); else if (o === 'parry' || o === 'partparry') this.play('parry'); else if (o === 'evade') this.play('roll', { r: 1.5, g: 0.6 }); if (e.r.total) this.play('hurt', { g: 0.65 + Math.min(0.7, (e.r.total / sim.s.maxHp) * 3), r: e.atk?.heavy ? 0.85 : 1.1 }); break; }
      case 'roll': this.play('roll'); break; case 'dodge': this.play('dodge', { g: 1.2, wet: 0.4 }); break;
      case 'windup': if (e.atk?.heavy) this.play('windup', { pan: pan(E.x), r: big ? 0.8 : 1.1 }); break;
      case 'slam': this.play('slam', { pan: pan(e.x), r: big ? 0.85 : 1.1, g: big ? 1.1 : 0.7 }); break;
      case 'dash': this.play('swingBig', { pan: pan(E.x), g: 0.8, r: 0.9 }); break;
      case 'shoot': this.play('shoot', { pan: pan(E.x), gap: 0.08, vary: 0.12 }); break; case 'burst': this.play('burst', { g: 0.5, r: 1.5, pan: pan(e.x) }); break; case 'boom': this.play('burst', { pan: pan(e.x), gap: 0.05 }); break;
      case 'notice': if (Math.random() < 0.4) this.play('yap', { r: E.kind === 'hyena' ? 1 : E.kind === 'vulture' ? 1.7 : 0.6, g: 0.6, pan: pan(E.x), gap: 0.35 }); break;
      case 'engage': this.play(big ? 'groan' : 'mDrum', { g: big ? 0.8 : 0.4, gap: 0.5 }); break;
      // 箱子
      case 'layer': { const q = e.item?.q ?? -1; this.play('latch', { r: 1.12 - e.j * 0.09, g: 0.75 + e.j * 0.14, vary: 0.02, wet: 0.25 }); if (q >= 0) this.play(q >= 6 ? 'drop4' : q === 5 ? 'drop3' : q === 4 ? 'drop2' : q === 3 ? 'drop1' : 'drop0', { at: 0.16, vary: 0, wet: q >= 4 ? 0.45 : 0.15, gap: 0 }); break; }
      case 'crate': if (e.c.safe) this.play('vault', { wet: 0.4, vary: 0 }); break;
      case 'noise': if (e.woke) { this.play('yap', { r: 0.8, at: 0.25, gap: 0 }); this.play('yap', { r: 1.05, at: 0.42, g: 0.8, gap: 0 }); } break;
      case 'smash': this.play('smash', { pan: pan(e.j.x) }); break;
      case 'drop': if (e.d.kind === 'item' && !e.d.quick) { const q = e.d.item.q; this.play(q >= 6 ? 'drop4' : q === 5 ? 'drop3' : q === 4 ? 'drop2' : q === 3 ? 'drop1' : 'drop0', { at: (e.d.delay ?? 0) + 0.34, vary: 0, wet: q >= 4 ? 0.45 : 0.15, gap: 0 }); } break;
      case 'pickup': this.play('pickup', { r: semi(e.item.q) }); break; case 'parts': this.play('part', { vary: 0.12, gap: 0.05 }); break; case 'water': this.play('water'); break; case 'potion': this.play('potion'); break;
      // 營地
      case 'equip': this.play('equip', { gap: 0.09 }); break; case 'salvage': this.play('salvage', { gap: 0.09 }); break; case 'forge': this.play('forge'); break;
      case 'level': this.play('level', { wet: 0.4, vary: 0 }); break; case 'unlock': this.play('unlock', { at: 0.35, wet: 0.4, vary: 0 }); break; case 'denied': this.play('deny', { gap: 0.18 }); break;
      // 沙暴和闖進來的東西
      case 'stormNear': this.play('horn', { wet: 0.5, vary: 0 }); break; case 'stormHit': this.play('horn', { wet: 0.6, vary: 0, r: 0.8, g: 1.2 }); this.play('slam', { g: 0.8, r: 0.7 }); break;
      case 'stormHurt': this.play('whoosh', { g: 0.4, r: 1.3, gap: 0.3 }); break;
      case 'wave': this.play('howl', { wet: 0.6, g: 0.8 }); this.play('howl', { at: 0.5, r: 1.16, g: 0.55, wet: 0.6, gap: 0 }); break;
      case 'ambush': this.play('groan', { wet: 0.4, g: 1.3 }); this.play('slam', { at: 0.1, r: 0.8 }); break;
      case 'thief': this.play('yap', { r: 1.6, g: 1.2 }); [0, 3, 7, 12].forEach((q, i) => this.play('part', { r: semi(q), at: 0.1 + i * 0.09, vary: 0, gap: 0, g: 1.4 })); break; case 'thiefGone': case 'thiefEscape': this.play('yap', { r: 1.9 }); break;
      // 開車
      case 'board': this.play('crank', { vary: 0 }); break;
      case 'extract': this.play('engine', { wet: 0.2, vary: 0 }); break;
      case 'death': this.play('death', { wet: 0.5, vary: 0 }); this.dip(0.2, 2.4); break;
      default:
    }
  }
  dip(v, sec) { const t = this.ctx.currentTime, g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.1); g.setTargetAtTime(1, t + sec, 1.2); }

  // ───────────── 配樂與風 ─────────────
  /** 一直在底下的兩層：低低的長音，和風。沙暴越近風越大。 */
  drone() {
    const c = this.ctx, g = (this.dg = c.createGain()), f = (this.df = c.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; f.connect(g); g.connect(this.music);
    this.do = [[49, 'triangle', 0.5], [73.5, 'sawtooth', 0.09], [98.3, 'sawtooth', 0.07], [97.7, 'triangle', 0.22]].map(([hz, type, a]) => { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.value = hz; v.gain.value = a; o.connect(v); v.connect(f); o.start(); return [o, hz]; });
    const n = c.createBuffer(1, SR * 4, SR), d = n.getChannelData(0); let lp = 0; for (let i = 0; i < d.length; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.2; d[i] = lp * 2.4 * Math.min(1, i / 4000, (d.length - i) / 4000); }
    const s = c.createBufferSource(); s.buffer = n; s.loop = true; const bp = (this.wf = c.createBiquadFilter()); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7; const a = (this.wg = c.createGain()); a.gain.value = 0; s.connect(bp); bp.connect(a); a.connect(this.sfx); s.start(); const k = SONGS[this.song]; if (k) for (const [o, hz] of this.do) o.frequency.value = hz * semi(k.root);
  }
  setSong(k) { if (this.song === k) return; this.song = k; this.bar = 0; this.step = 0; const S = SONGS[k]; if (!this.ready || !S) return; const t = this.ctx.currentTime; this.nextT = Math.max(this.nextT ?? 0, t + 0.15); for (const [o, hz] of this.do) o.frequency.setTargetAtTime(hz * semi(S.root), t, 0.6); }

  /** mood：0 走路、1 打鬥、2 有頭目。storm：0…1 沙暴多近。inside：在船艙裡。dig：正在翻箱。 */
  update({ mood = 0, storm = 0, inside = false, dig = false }, dt) {
    const ease = (a, b, up, dn) => a + (b - a) * Math.min(1, dt * (b > a ? up : dn)); this.mood = ease(this.mood, mood, 3, 0.5); this.storm = ease(this.storm, storm, 1.2, 1.5); this.inside = ease(this.inside, inside ? 1 : 0, 2, 2); if (!this.ready) return;
    if (dig && (this.digT = (this.digT ?? 0) - dt) <= 0) { this.digT = 0.15 + Math.random() * 0.07; this.play('rummage', { vary: 0.3, g: 0.8, gap: 0 }); }
    const t = this.ctx.currentTime; if (t - (this.ut ?? 0) < 0.2) return; this.ut = t; const S = SONGS[this.song], st = this.storm, wob = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.83 + 1);
    this.dg.gain.setTargetAtTime(S ? 0.1 + this.mood * 0.03 + st * 0.1 : 0.03, t, 0.6); this.df.frequency.setTargetAtTime(240 + this.mood * 150 + st * 420, t, 0.6);
    this.wg.gain.setTargetAtTime((0.05 + 0.05 * wob) * (S?.air ?? 0.8) * (1 - this.inside * 0.45) + st * st * (0.55 + 0.25 * wob), t, 0.4); this.wf.frequency.setTargetAtTime((330 + 260 * wob + st * 500) * (1 - this.inside * 0.4), t, 0.35);
  }

  tick() {
    const S = SONGS[this.song], c = this.ctx; if (!S || c.state !== 'running') { this.nextT = c.currentTime + 0.3; return; } if (this.nextT < c.currentTime - 0.3) this.nextT = c.currentTime + 0.05;
    const sp = 60 / (S.bpm * (1 + Math.min(1, this.mood) * 0.08 + this.storm * 0.16)) / 4;
    while (this.nextT < c.currentTime + 0.14) { const swing = this.step % 2 ? sp * 0.16 : 0; this.note(S, this.step, this.nextT + swing - c.currentTime, this.mood, this.storm, sp); this.nextT += sp; if (++this.step >= 16) { this.step = 0; this.bar++; } }
  }
  hz(S, d, oct = 0) { const n = S.scale.length; return semi(S.root + S.scale[((d % n) + n) % n] + 12 * (Math.floor(d / n) + oct)); }
  note(S, i, at, m, st, sp) {
    const M = (k, r, g, wet = 0.25) => this.play(k, { at: Math.max(0, at), r, g, vary: 0.003, wet, gap: 0, bus: this.music }), bar = this.bar, root = S.bass[bar % S.bass.length], hot = S.full ? 1 : Math.min(1, m), push = Math.min(1, st * 1.4), busy = Math.max(hot, push);
    // 吉他：平時一小節彈、一小節停
    const g = S.gtr[bar % S.gtr.length][i]; if (g !== null && g !== undefined && (S !== SONGS.run || bar % 2 === 0 || busy > 0.4)) M('mGtr', this.hz(S, g + root), 0.3 + 0.08 * busy, 0.35);
    // 主旋律：四小節一句，唱兩句休一句；打起來就讓給鼓
    const sing = bar % 12 < 8 && (S.lead === 'whistle' || hot < 0.5), d = S.tune[bar % S.tune.length][i]; if (sing && d !== null && d !== undefined) { if (S.lead === 'whistle') this.whistle(this.hz(S, d, 1) * 392, at, sp * 2.4); else M('mGtrHi', this.hz(S, d), 0.2, 0.6); }
    if (i === 0 || (i === 8 && busy > 0.3) || (i === 6 && busy > 0.6) || (i === 14 && busy > 0.6)) M('mBass', this.hz(S, root + (i === 14 ? 1 : 0)), 0.4 + 0.16 * busy, 0.05);
    if (i % 4 === 2) M('mShake', 1, 0.1 + 0.05 * busy, 0.1); else if (i % 2 === 0 && busy > 0.3) M('mShake', 1.1, 0.06, 0.1); if (S.lead === 'whistle' && i === 8 && !S.full) M('mPipe', this.hz(S, root) * 0.5, 0.05, 0.6);
    if (busy > 0.25) {
      const k = m > 1.4 || st > 0.75 ? [1, 0, 0, 0.5, 0, 0, 0.8, 0, 1, 0, 0.5, 0, 0, 0.6, 0.7, 0] : [1, 0, 0, 0, 0, 0, 0.7, 0, 0.8, 0, 0, 0, 0, 0, 0.5, 0]; if (k[i]) M('mDrum', k[i] > 0.9 ? 1 : 1.16, 0.5 * k[i] * busy, 0.15);
      if (i === 4 || i === 12) M('mTin', 1, 0.26 * busy, 0.2); if (m > 1.4 && i % 4 === 3) M('mPipe', this.hz(S, root) * 0.5, 0.1, 0.3); if (st > 0.55 && i % 2 === 1) M('mDrum', 1.7, 0.16 * st, 0.05);
    }
  }
  /** 口哨：帶一點滑音和抖音的正弦波。 */
  whistle(hz, at, dur) {
    const c = this.ctx, t = c.currentTime + Math.max(0, at), g = c.createGain(), o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), w = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(hz * 0.955, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.07); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz * 0.009, t + 0.3); l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.05); g.gain.setTargetAtTime(0, t + dur, 0.09); o.connect(g); g.connect(this.music); w.gain.value = 0.7; g.connect(w); w.connect(this.verb); for (const x of [o, l]) { x.start(t); x.stop(t + dur + 0.7); }
  }
}
