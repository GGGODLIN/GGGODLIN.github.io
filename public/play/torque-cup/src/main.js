// 扭力盃主程式：畫面流程、存檔、背景結算。數值全部在 src/rules/。
import { Stage } from './render/stage.js';
import { Audio as Sound } from './audio.js';
import { h, icon, put, wipe, dialog, toast, hideTip } from './ui/dom.js';
import { Title } from './ui/title.js';
import { Shop } from './ui/shop.js';
import { Hud } from './ui/hud.js';
import { Result, gotoText } from './ui/result.js';
import { Offer } from './ui/offer.js';
import { Champion } from './ui/champion.js';
import { newSeason, fight, loadoutOf, opponentOf, takeOffer, STARTERS, SAVE_VERSION } from './rules/season.js';
import { resolveFight, refreshReasons } from './rules/resolve.js';
import { derive } from './rules/stats.js';
import { prepInfo, OPPONENTS } from './rules/opponents.js';

const KEY = 'torquecup.v1';
const LAST = OPPONENTS.length - 1;

const compute = (state, after) => (after ? refreshReasons(state, after) : resolveFight(state));

class App {
  constructor() {
    this.ui = document.getElementById('ui');
    this.settings = { sound: true, speed: 1 };
    this.state = null;   // 這一季
    this.at = 'title';   // 存檔停在哪個畫面
    this.before = null;  // 最近一場開打前的狀態（重看、重算都靠它）
    this.out = null;     // 最近一場的結算
    this.screen = null; this.busy = false;
    this.load();
    this.sound = new Sound(); this.sound.on = this.settings.sound;
    this.stage = new Stage(document.getElementById('view'), this.sound);
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.sound.unlock(), true);
    document.addEventListener('visibilitychange', () => this.sound.hush(document.hidden));
    let rz = 0; addEventListener('resize', () => { hideTip(); clearTimeout(rz); rz = setTimeout(() => { if (this.screen && this.screen.layout) this.screen.layout(); }, 80); });
    this.initWorker(); this.title();
  }

  // ---------- 存檔 ----------
  load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY)); if (!d || d.v !== SAVE_VERSION) return;
      Object.assign(this.settings, d.settings);
      if (d.state && STARTERS[d.state.starter]) { this.state = d.state; this.at = d.at; this.before = d.before; this.out = d.out; }
    } catch (e) { this.state = null; }
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify({ v: SAVE_VERSION, settings: this.settings, state: this.state, at: this.at, before: this.before, out: this.out })); }
    catch (e) { if (!this.warned) { this.warned = true; toast('這個瀏覽器不讓存檔，關掉後進度會不見'); } }
  }
  commit(state) { this.state = state; this.save(); }

  // ---------- 背景結算 ----------
  initWorker() {
    this.jobs = new Map(); this.jobId = 0;
    try {
      this.worker = new Worker(new URL('./rules/worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => { const j = this.jobs.get(e.data.id); if (!j) return; this.jobs.delete(e.data.id); j.res(e.data.ok ? e.data.out : compute(j.state, j.after)); };
      this.worker.onerror = () => { this.worker = null; for (const j of this.jobs.values()) j.res(compute(j.state, j.after)); this.jobs.clear(); };
    } catch (e) { this.worker = null; }
  }
  resolve(state, after = null) {
    if (!this.worker) return new Promise((res) => { setTimeout(() => res(compute(state, after)), 30); });
    return new Promise((res) => { const id = ++this.jobId; this.jobs.set(id, { res, state, after }); this.worker.postMessage({ id, state, after }); });
  }

  // ---------- 共用 ----------
  get rem() { return parseFloat(getComputedStyle(document.documentElement).fontSize); }
  sfx(n, v) { this.sound.play(n, v); }
  soundBtn() {
    const b = h('button.round', { onclick: () => { this.settings.sound = !this.settings.sound; this.sound.setOn(this.settings.sound); draw(); this.sfx('ui'); this.save(); } });
    const draw = () => { const t = this.settings.sound ? '關掉聲音' : '打開聲音'; b.replaceChildren(icon(this.settings.sound ? 'soundOn' : 'soundOff')); b.setAttribute('aria-label', t); b.title = t; };
    draw(); return b;
  }
  show(screen) { if (this.screen && this.screen.destroy) this.screen.destroy(); this.screen = screen; this.ui.replaceChildren(screen.el); }
  async go(change) { if (this.busy) return; this.busy = true; hideTip(); try { await wipe(change); } finally { this.busy = false; } }
  async confirmRestart(yes) {
    const r = await dialog({ title: '要重新開始嗎？', body: h('p', '這一季的零件和進度會不見。'), actions: [{ id: 'no', text: '不要' }, { id: 'yes', text: '重新開始', cls: 'main' }] });
    if (r === 'yes') yes();
  }
  async menu() {
    this.sfx('ui');
    const r = await dialog({ title: '扭力盃', body: [h('p', '進度會自動存檔，關掉再開就從這裡繼續。'), h('p', '卡關的時候，看左邊「上一場為什麼輸」，換一樣零件或改一行程式，再打一次。')],
      actions: [{ id: 'title', text: '回開場' }, { id: 'new', text: '重新開始' }, { id: 'ok', text: '繼續調整', cls: 'main' }] });
    if (r === 'title') this.go(() => this.title());
    if (r === 'new') this.confirmRestart(() => this.go(() => { this.title(); this.screen.fresh = true; this.screen.render(); }));
  }
  coach(list, why) { this.sfx('ui'); return dialog({ title: '這樣改就打得贏', body: [h('ol.steps', list.map((x) => h('li', x))), why ? h('p', `試算的差別：${why}`) : null], actions: [{ id: 'ok', text: '知道了', cls: 'main' }] }); }

  // ---------- 開場 ----------
  title() {
    this.sound.music('shop'); this.sound.crowdLevel(0);
    this.show(new Title(this, { save: this.state, pick: (id) => this.go(() => this.start(id)), resume: () => this.go(() => this.resume()) }));
  }
  start(id) {
    const titles = this.state ? this.state.titles : 0;
    this.state = newSeason((Math.random() * 2 ** 31) | 0, id, { titles }); this.before = this.out = null; this.shop();
  }
  async resume() {
    if (this.at === 'fight') { this.out = await this.resolve(this.before); this.apply(); } // 打到一半關掉：直接看結果
    if (this.at === 'result' && this.before && this.out) return this.result(true);
    if (this.state.champion) return this.champion();
    if (this.state.pending) return this.offer();
    return this.shop();
  }

  // ---------- 工坊 ----------
  shop(hint) {
    this.at = 'shop'; this.save(); this.sound.music('shop'); this.sound.crowdLevel(0); this.sound.duck(1);
    const s = new Shop(this); this.show(s); s.render(); if (hint) s.goto(hint);
  }

  // ---------- 戰鬥 ----------
  fight() {
    if (this.busy) return;
    this.sfx('start'); const before = (this.before = this.state); this.out = null; this.at = 'fight'; this.save();
    this.job = this.resolve(before).then((o) => { if (this.before === before) { this.out = o; this.apply(); } });
    this.go(() => this.battle(before, () => this.finish()));
  }
  // 結算好就先存檔，畫面還在播也沒關係
  apply() {
    const o = this.out, r = o.report, H = o.state.history;
    this.state = { ...o.state, why: { won: o.won, stage: this.before.stage, left: H[H.length - 1].left / 100, reasons: r.reasons, coach: r.coach, coachWhy: r.coachWhy } };
    this.at = 'result'; this.save();
  }
  battle(s, onEnd, opts = {}) {
    const loadout = loadoutOf(s), def = opponentOf(s), derived = derive(loadout, s.prof), result = (this.playing = fight(s)), final = s.stage === LAST, quick = opts.quick ?? s.losses[s.stage] > 0;
    this.sound.music(final ? 'champ' : 'battle'); this.sound.duck(1);
    const P = prepInfo(s.prep), hud = new Hud(this, { me: STARTERS[s.starter].name, def, intro: P && !final ? P.line : def.intro, no: final ? '冠軍戰' : `第 ${s.stage + 1} 戰`, program: s.program, derived, quick }); this.show(hud);
    return this.stage.showBattle({ loadout, paint: s.paint, starter: s.starter, foe: def.id, prep: s.prep, result, derived, hud, speed: this.settings.speed, quick, endShift: -Math.min(47 * this.rem, innerWidth * 0.59) / innerWidth, onEnd });
  }
  async finish() {
    if (!this.out) { const w = h('div.toast', '正在算這一場…'); document.body.append(w); await this.job; w.remove(); }
    this.result(false);
  }

  // ---------- 結果 ----------
  result(resumed) {
    const s = this.before, won = this.out.won;
    if (resumed) { const b = this.battle(s, () => {}, { quick: true }); b.skip(); b.koT = 3; }
    this.sound.music(null); this.sfx(won ? 'win' : 'lose');
    const replay = () => { this.sfx('click'); this.go(() => this.battle(s, () => this.result(false), { quick: true })); };
    const next = (hint) => { this.sfx('click'); this.hint = hint; this.go(() => (this.state.champion ? this.champion() : this.state.pending ? this.offer() : this.shop(hint))); };
    this.show(new Result(this, { out: this.out, result: this.playing, def: opponentOf(s), final: s.stage === LAST, replay, next }));
  }
  offer() {
    this.at = 'offer'; this.save(); this.sound.music('shop'); this.sound.crowdLevel(0); this.sfx('prize');
    const done = (state) => {
      const x = this.hint, lost = state.why && !state.why.won && this.before; this.hint = null; this.commit(state);
      const job = lost ? this.resolve(this.before, state) : null; // 趁過場重算提示：剛拿的補給用不用得上
      this.go(async () => { if (job) { const r = await job; this.commit({ ...this.state, why: { ...this.state.why, ...r } }); } this.shop(x && ((job && this.state.why.reasons.find((r) => r.id === x.id)) || x)); });
    };
    const o = new Offer(this, { then: this.hint ? gotoText(this.hint) : null, take: (i) => { this.sfx('equip'); done(takeOffer(this.state, i)); }, skip: () => { this.sfx('ui'); done({ ...this.state, pending: null }); } });
    this.show(o); o.stage();
  }
  champion() {
    this.at = 'champion'; this.save(); const s = this.state;
    this.sound.music('champ'); this.sound.duck(1); this.sound.crowdLevel(1); this.sfx('cheer');
    this.stage.showChampion({ loadout: loadoutOf(s), paint: s.paint, starter: s.starter, shift: -Math.min(33.4 * this.rem, innerWidth * 0.5) / innerWidth });
    const again = () => { this.sfx('click'); this.go(() => { this.title(); this.screen.fresh = true; this.screen.render(); }); };
    const replay = () => { this.sfx('click'); this.go(() => this.battle(this.before, () => this.go(() => this.champion()), { quick: true })); };
    this.show(new Champion(this, { again, replay }));
  }
}

const boot = document.getElementById('boot');
try { window.app = new App(); boot.remove(); } catch (e) {
  console.error(e); boot.replaceChildren();
  put(boot, [h('b', '這個瀏覽器開不起來'), h('p', '扭力盃需要 WebGL2。請用新版的 Chrome、Edge、Firefox 或 Safari，並打開硬體加速。')]);
}
