// 進入點：把模擬、畫面、聲音、介面接起來，管理營地、出發、暫停、撤離、倒下與存檔。
import { Engine } from './render/engine.js';
import { View } from './render/view.js';
import { Icons } from './render/items.js';
import { Audio } from './audio/audio.js';
import { Sim, STEP, blankInput } from './game/sim.js';
import { ZONES } from './game/map.js';
import { Hud } from './ui/hud.js';
import { Stash } from './ui/stash.js';
import { Screens } from './ui/screens.js';
import { Overlay } from './ui/overlay.js';
import { Input } from './ui/input.js';
import { Guide } from './ui/guide.js';
import { h, keyName, usePad } from './ui/dom.js';
import { store } from './ui/store.js';
import { QUALITIES, forgeCap, forgeReach, itemSlot } from './rules/index.js';

const $ = (id) => document.getElementById(id), seed = () => Math.floor(Math.random() * 1e9);
/** 第一次走進每一區時說的話。 */
const ZONE_SAY = { deck: '箱子更好，怪也更兇', hold: '最值錢的貨都堆在這裡', engine: '船的最底下，離吉普車最遠' };

class Game {
  constructor() {
    this.set = store.settings(); this.state = 'boot'; this.acc = 0; this.slow = 1; this.slowmo = 0; this.fade = 1; this.fadeTo = 0; this.timers = []; this.guide = new Guide();
    this.engine = new Engine($('view'), this.set.quality); this.view = new View(this.engine); this.view.shakeScale = this.set.shake;
    this.icons = new Icons(this.engine); this.audio = new Audio(this.set); this.over = new Overlay($('over'));
    const ui = $('ui'), sound = (k, o) => { this.audio.start(); this.audio.play(k, { vary: 0.01, ...o }); };
    this.hud = new Hud(ui, { icons: this.icons, onBag: () => this.openBag(), onPause: () => this.pause() });
    this.stash = new Stash(ui, { icons: this.icons, sound, onClose: () => this.closeBag(), onChange: () => { this.dirty = true; this.screens.streak(this.sim, this.stash.gains.size); } });
    this.screens = new Screens(ui, { icons: this.icons, sound, settings: this.set, onSettings: () => { store.saveSettings(this.set); this.audio.apply(); this.view.shakeScale = this.set.shake; } });
    this.input = new Input({ canvas: $('view'), onKey: (c, e) => this.key(c, e), onBlur: () => { if (this.state === 'run' && !this.dev) this.pause(); } }); this.input.padKey = (c) => this.key(c);
    window.addEventListener('pointerdown', () => this.audio.start(), true); window.addEventListener('keydown', () => this.audio.start(), true);
    window.addEventListener('resize', () => { this.engine.resize(); this.over.resize(); });
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) this.save(true); }); window.addEventListener('pagehide', () => this.save(true));
    this.load(); this.toCamp();
  }

  // ───────────── 存檔 ─────────────
  load() {
    const s = store.load(); this.pending = null; this.sim = null;
    if (s) try { this.sim = new Sim({ seed: seed(), save: { ...s, run: null } }); this.pending = s.run ?? null; this.guide = new Guide(s.taught); } catch { this.sim = null; }
    if (!this.sim) { this.sim = new Sim({ seed: seed() }); this.pending = null; this.guide = new Guide(); }
  }
  /** 還沒出發過就什麼都不存；停在船上的那一趟，沒接著跑之前原封不動留著。 */
  save(now) {
    const sim = this.sim; if (!sim || this.state === 'boot' || (sim.stats.runs === 0 && !this.pending)) return; if (!now && !this.dirty) return;
    this.dirty = false; const s = sim.export(); if (this.pending) s.run = this.pending; store.save({ ...s, taught: this.guide.done });
  }

  // ───────────── 營地 ─────────────
  toCamp() {
    const sim = this.sim; if (sim.mode !== 'camp') sim.toCamp(); sim.drain(); this.over.clear(); this.hud.reset(); this.hud.show(false); this.view.loadCamp(sim); this.acc = 0; this.slowmo = 0; this.state = 'camp'; this.audio.setSong('camp'); this.campUi();
  }
  campUi() {
    const sim = this.sim, first = !this.pending && sim.stats.runs === 0;
    this.campT = performance.now(); if (first || this.pending) this.stash.close(); else this.stash.open(sim, { mode: 'camp' });
    this.screens.camp({ sim, first, pending: this.pending, gains: first || this.pending ? 0 : this.stash.gains.size, onGo: () => this.depart(), onResume: () => this.resume(), onForfeit: () => this.forfeit(), onSettings: () => this.settings() });
  }
  settings() {
    this.stash.close(); const back = () => this.campUi();
    this.screens.pause({ title: true, onBack: back, onReset: this.sim.stats.runs ? () => { store.clear(); this.pending = null; this.sim = new Sim({ seed: seed() }); this.guide = new Guide(); this.cut(() => { this.toCamp(); }); } : null });
  }
  forfeit() { this.pending = null; this.sim.forfeit(); this.save(true); this.campUi(); }

  // ───────────── 出發 ─────────────
  depart() { if (this.cutting) return; this.stash.close(); this.screens.hide(); this.audio.play('crank', { vary: 0 }); this.audio.play('engine', { at: 0.7, g: 0.55, vary: 0 }); this.cut(() => { this.board(null); return this.warm(); }, 0.35, ['開往赤鯨號', '']); }
  resume() { if (this.cutting) return; const from = this.pending; this.screens.hide(); this.cut(() => { this.pending = null; try { this.board(from); } catch { this.sim.toCamp(); this.toCamp(); return null; } return this.warm(); }, 0.35, ['回到赤鯨號', '']); }
  again() { if (this.cutting) return; this.screens.hide(); this.cut(() => { this.sim.toCamp(); this.board(null); return this.warm(); }, 0.3, ['開往赤鯨號', '']); }
  board(from) {
    const sim = this.sim; sim.go(from); sim.drain(); this.over.clear(); this.hud.reset(); this.view.loadRun(sim, { arrive: !from }); this.acc = 0; this.slowmo = 0; this.state = 'run'; this.input.release(); this.audio.setSong('run'); this.dirty = true;
    this.after(from ? 0.2 : 1.25, () => { if (this.state === 'run') this.hud.show(true); }); this.after(from ? 0.5 : 1.5, () => { if (this.state === 'run') this.greet(!!from); });
  }
  /** 開場先說這趟船上最好的箱子在哪，好讓人一開始就有個想拿的東西。 */
  greet(back) {
    const sim = this.sim, run = sim.run; if (!run) return; if (run.first && !back) { this.hud.say('搜箱子，活著開車回去', '沙暴蓋到吉普車之前走最安全', { dur: 3.2 }); return; }
    const l = sim.map.crates.filter((c) => c.open < c.layers && !c.safe), g = Math.max(0, ...l.map((c) => c.grade)), top = l.filter((c) => c.grade === g), z = top[0]; if (!z) return; this.hud.say(`今天有${top.length > 1 ? ` ${top.length} 個` : ''}${QUALITIES[g].name}箱`, `${top.length > 1 ? '最近的' : ''}在${ZONES[z.zone].name}，右邊的地圖看得到`, { dur: 2.8 }); const up = l.filter((c) => c.lucky).length; if (up && !back) this.hud.note(`連續撤離：地圖上帶 ▲ 的 ${up} 箱升了一級`, 'good');
  }

  /** 畫面蓋上一層沙色，做完事再打開。plate 是中間那塊開車的牌子。 */
  cut(fn, sec = 0.32, plate = null) {
    if (this.cutting) return; this.cutting = true; this.fadeTo = 1; this.fadeSec = sec; this.input.release(); if (plate) this.screens.showPlate(true, ...plate);
    const open = () => { this.fadeTo = 0; this.fadeSec = 0.5; this.cutting = false; this.screens.showPlate(false); };
    this.after(sec + 0.03, () => { const t0 = performance.now(), w = fn(); if (!w?.then) { open(); return; } w.then(() => setTimeout(open, plate ? Math.max(0, 700 - (performance.now() - t0)) : 0)); });
  }
  /** 新場景的著色器在背景編譯，期間世界暫停。 */
  warm() { if (this.stepped) return null; this.hold = true; return Promise.race([this.view.warm(), new Promise((ok) => setTimeout(ok, 9000))]).catch(() => {}).then(() => { this.hold = false; }); }
  after(t, fn) { this.timers.push({ t, fn }); }

  // ───────────── 暫停與背包 ─────────────
  pause() {
    if (this.state !== 'run' || this.cutting) return; const run = this.sim.run; this.state = 'pause'; this.save(true); this.audio.pause(true); this.input.release(); this.hud.show(false);
    this.screens.pause({ loot: run.bag.length, parts: run.parts, onBack: () => this.unpause(), onQuit: () => this.cut(() => { this.audio.pause(false); this.sim.forfeit(); this.sim.toCamp(); this.toCamp(); this.save(true); return this.warm(); }) });
  }
  unpause() { if (this.state !== 'pause' || this.cutting) return; this.screens.hide(); this.state = 'run'; this.audio.pause(false); this.hud.show(true); this.input.release(); }
  openBag() { if (this.state !== 'run' || this.cutting || this.view.mode !== 'play') return; this.state = 'bag'; this.audio.play('bag'); this.audio.pause(true); this.input.release(); this.hud.show(false); this.stash.open(this.sim, { mode: 'run' }); }
  closeBag() { if (this.state !== 'bag') return; this.stash.close(); this.audio.play('tick'); this.audio.pause(false); this.input.release(); this.state = 'run'; this.hud.show(true); }

  /** 回傳 true 表示這個鍵已經用掉，不再當成走路或攻擊。 */
  key(c, e) {
    const ok = ['Space', 'Enter', 'NumpadEnter'].includes(c), back = c === 'Escape' || c === 'KeyP', cur = this.screens.cur; if (this.cutting) return true;
    if (this.state === 'camp') {
      if (cur === 'pause') { if (ok || back) { this.audio.play('tick'); this.screens.go?.(); } return true; }
      if (ok) { if (performance.now() - this.campT < 700) return true; this.audio.start(); this.audio.play('start'); this.screens.go?.(); } else if (back) this.settings(); else if (this.stash.isOpen && (!e?.repeat || performance.now() - (this.forgeAt ?? 0) > 120)) { this.forgeAt = performance.now(); this.stash.key(c); } return true;
    }
    if (this.state === 'pause') { if (ok || back) this.unpause(); return true; }
    if (this.state === 'bag') { if (['KeyB', 'KeyI', 'Tab', 'KeyC', 'Escape', 'Space'].includes(c)) this.closeBag(); else this.stash.key(c); return true; }
    if (this.state === 'out') { if (cur === 'result' && (ok || c === 'KeyE') && !e?.repeat) { this.audio.play('start'); this.screens.go?.(); } return true; }
    if (this.state === 'dead') { if (cur === 'death' && this.deadT > 0.6) { if (ok || c === 'KeyR') { this.audio.play('start'); this.again(); } else if (back || c === 'KeyB') this.home(); } return true; }
    if (this.state !== 'run') return true;
    if (['KeyB', 'KeyI', 'Tab', 'KeyC'].includes(c)) { this.openBag(); return true; }
    if (back) { this.pause(); return true; }
    return false;
  }
  home() { this.cut(() => { this.screens.hide(); this.toCamp(); }); }

  // ───────────── 一趟的結尾 ─────────────
  ended(ok, res) {
    this.state = ok ? 'out' : 'dead'; this.deadT = 0; this.hud.show(false); this.input.release(); this.save(true); this.audio.setSong(ok ? 'home' : 'none');
    this.after(ok ? 1.5 : 1.35, () => { if (this.state === 'out') this.screens.result({ sim: this.sim, res, onCamp: () => this.home() }); else if (this.state === 'dead') { this.deadT = 0; this.lossUi(res); } });
  }
  lossUi(res) {
    const sim = this.sim, w = sim.char.equip.main, reach = forgeReach(w, sim.parts), better = new Set(sim.stash.filter((it) => sim.compare(it).verdict === 'better').map(itemSlot)).size;
    this.screens.death({ res, better, forge: !better && reach > (w.forge ?? 0) && (w.forge ?? 0) < forgeCap(w) ? reach : 0, onAgain: () => this.again(), onCamp: () => this.home() });
  }

  // ───────────── 事件 ─────────────
  on(e) {
    const sim = this.sim, hud = this.hud, G = this.guide.done; this.view.handle(e); this.audio.handle(e, sim); this.over.handle(e, sim); this.guide.handle(e, sim); if (this.state === 'run') hud.handle(e, sim);
    switch (e.t) {
      case 'pickup': case 'parts': case 'layer': case 'level': case 'unlock': case 'kill': case 'zone': this.dirty = true; break;
      default:
    }
    switch (e.t) {
      case 'zone': if (ZONE_SAY[e.zone.key]) hud.say(e.zone.name, ZONE_SAY[e.zone.key], { dur: 2.4 }); break;
      case 'level': this.over.num(sim.p.x, 0, sim.p.z + 1.7, `升到 ${e.level} 級`, { size: 27, color: '#ffe14a', vx: 0, vy: 16, life: 1.5, pop: 1.4, weight: 800, solo: true }); break; // 放在腳下，不和橫幅、傷害數字搶位置
      case 'unlock': hud.callout(e.skill.key, `學會「${e.skill.name}」`, `按 ${keyName(String(e.index + 1))}：${e.skill.text}`); break;
      case 'engage': { const el = e.e.elite ? e.e : sim.enemies.find((x) => x.elite && x.pack === e.e.pack && !x.dead && x.kind !== 'fennec'); if (el && !el.said) { el.said = true; hud.say(el.name, '打倒牠，必掉好東西', { cls: 'elite', dur: 2 }); } break; }
      case 'noise': if (e.woke && !G.noise) { this.guide.mark('noise'); hud.callout('noise', '翻箱會有聲響', '圈子裡的怪會被吵醒，越底層聲響越大', 6); } else if (e.woke) hud.note(`吵醒了 ${e.woke} 隻`, 'bad'); break;
      case 'crate': if (e.c.safe) { this.slowmo = 0.5; hud.say('保險箱開了', '活著帶回去才算數', { cls: 'gold', dur: 2.6, now: true }); } else if (!G.choose && this.state === 'run') { this.guide.mark('choose'); hud.callout('jeep', '現在走，還是再搜一箱？', '上面兩格是各自剩下的時間。帶回營地才是你的', 8); } break;
      case 'stormNear': hud.say('沙暴快到了', '再過 30 秒就蓋住吉普車', { cls: 'storm', dur: 2.6, now: true }); break;
      case 'stormHit': hud.say('沙暴蓋住吉普車了', '回去的路上會一直掉血，越晚走越痛', { cls: 'storm', dur: 3, now: true }); break;
      case 'wave': if (!G.wave) { this.guide.mark('wave'); hud.callout('storm', '沙暴把怪趕進船了', '牠們停在回吉普車的路上，留越久來越多', 7); } else hud.note(`又有 ${e.count} 隻被沙暴趕進來${e.elite ? '，有頭目' : ''}`, 'bad'); break;
      case 'ambush': hud.say('那個貨櫃是活的', '打倒貨櫃蟹王，必掉好東西', { cls: 'elite', dur: 2.4, now: true }); break;
      case 'thief': hud.say('叼寶狐', '追上去打，打一下掉一點', { cls: 'elite', dur: 2.4, now: true }); break;
      case 'thiefEscape': hud.note('叼寶狐溜走了'); break;
      case 'kill': if (e.e.elite) this.slowmo = 0.42; if (e.e.kind === 'fennec') hud.say('追到了', '牠叼的東西全掉出來', { cls: 'elite', dur: 2, now: true }); break;
      case 'extract': this.ended(true, e.result); break;
      case 'death': this.ended(false, e.result); break;
      default:
    }
  }

  // ───────────── 每影格 ─────────────
  tick(dt) {
    if (this.hold) return; for (const t of [...this.timers]) { t.t -= dt; if (t.t <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t.fn(); } } if (this.hold) return;
    const sim = this.sim, run = this.state === 'run', live = run || this.state === 'dead' || this.state === 'out'; if (this.state === 'dead') this.deadT += dt; if (this.slowmo > 0) this.slowmo -= dt; if (!run) this.input.menuPad(); usePad(this.input.padOn);
    const scale = run ? this.slow * (this.slowmo > 0 ? 0.32 : 1) : 1, cine = this.view.mode === 'arrive' || this.cutting, inp = run ? this.input.read(this.view, sim, dt) : blankInput();
    if (cine || !run) Object.assign(inp, blankInput(), { aimX: sim.p.x + Math.sin(sim.p.dir) * 3, aimZ: sim.p.z + Math.cos(sim.p.dir) * 3 });
    if (live) {
      this.acc += dt * scale; let n = 0; while (this.acc >= STEP && n < 8) { sim.step(inp); this.acc -= STEP; n++; inp.attackPressed = inp.dodge = inp.potion = false; inp.skill = 0; }
      if (n === 0) { const o = this.input.once; o.attackPressed ||= inp.attackPressed; o.dodge ||= inp.dodge; o.potion ||= inp.potion; o.skill ||= inp.skill; } if (n === 8) this.acc = 0;
    }
    for (const e of sim.drain()) this.on(e);
    if (run && this.state === 'run') { const g = this.guide.update(sim, dt); this.slow = g.slow; this.hud.setHint(cine ? null : g.hint); this.hud.update(sim, dt, this.view); } else { this.slow = 1; this.hud.setHint(null); }
    const foes = run ? sim.enemies.filter((e) => e.alert && !e.dead && e.kind !== 'fennec') : [], left = sim.run?.left ?? 999;
    this.audio.update({ mood: !run ? 0 : foes.some((e) => e.elite) ? 2 : foes.length ? 1 : 0, storm: live && sim.run ? (sim.run.inStorm ? 1 : Math.max(0, Math.min(0.7, 1 - left / 70))) : 0, inside: live && sim.run ? sim.run.zone >= 2 : false, dig: run && !!sim.run?.digging }, dt); this.footsteps(dt, run);
    const paused = this.state === 'pause' || this.state === 'bag', side = this.state === 'camp' ? this.stash.isOpen || this.screens.cur === 'pause' : this.state === 'out';
    this.view.frame({ dt: paused ? 0.0001 : dt * (run ? Math.max(0.05, scale) : 1), alpha: live ? this.acc / STEP : 1, frozen: sim.freeze > 0 || paused, input: run ? inp : null, panel: side ? 1 : 0 });
    this.over.frame(this.view, sim, dt * (run ? Math.max(0.05, scale) : 1), this.acc / STEP, run && !cine);
    if ((this.saveT = (this.saveT ?? 0) + dt) > 1.2) { this.saveT = 0; if (run && ++this.saveN % 4 === 0) this.dirty = true; this.save(false); }
    this.paint(dt);
  }
  saveN = 0;
  paint(dt) { const g = this.engine.grade; this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt / (this.fadeSec ?? 0.8)); g.uFade.value = this.fade; if (this.noDraw) return; this.view.render(); this.engine.watch(dt); }

  footsteps(dt, run) {
    const T = run && this.sim.thief && !this.sim.thief.dead ? this.sim.thief : null; if (T && (T.move ?? 0) > 2 && (this.jt = (this.jt ?? 0) - dt) <= 0) { this.jt = 0.17; this.audio.play('part', { g: 0.5, r: 0.7 + Math.random() * 0.25, pan: (T.x - this.sim.p.x) / 13, gap: 0 }); } // 叼著的東西叮噹響
    const p = this.sim.p; if (!run || p.state !== 'move' || Math.hypot(p.vx, p.vz) < 2) { this.st = 0.1; return; } this.st -= dt; if (this.st > 0) return; this.st = 0.29; this.audio.play(this.sim.run.zone === 0 ? 'stepSand' : 'stepMetal', { vary: 0.14, wet: this.sim.run.zone >= 2 ? 0.3 : 0.06 });
  }
}

async function boot() {
  const g = new Game(), q = new URLSearchParams(location.search), show = () => { $('boot').classList.add('off'); setTimeout(() => $('boot')?.remove(), 700); };
  if (q.has('dev')) { window.game = g; g.dev = true; }
  if (q.get('dev') === 'step') { g.stepped = true; show(); g.advance = (ms) => { const n = Math.max(1, Math.round(ms * 0.06)); for (let i = 1; i <= n; i++) { g.noDraw = i < n; g.tick(1 / 60); } }; g.tick(1 / 60); document.title = 'ready'; return; }
  await g.warm(); g.tick(0.001); requestAnimationFrame(show);
  let last = performance.now(); const loop = (now) => { requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0.0005, (now - last) / 1000)); last = now; if (!document.hidden) g.tick(dt); }; requestAnimationFrame(loop);
}
boot().catch((err) => { console.error(err); $('boot').classList.remove('off'); $('boot').replaceChildren(h('b', '再搜一箱'), h('p', '這個瀏覽器沒辦法啟動 WebGL 2。請更新瀏覽器，或在設定裡打開硬體加速。')); });
