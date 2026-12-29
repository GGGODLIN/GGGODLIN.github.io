// 開場：第一次來挑一台機器人；有存檔就直接繼續。
import { h, icon, fill } from './dom.js';
import { STYLE } from '../rules/data.js';
import { STARTERS, newSeason, loadoutOf, opponentOf } from '../rules/season.js';
import { OPPONENTS } from '../rules/opponents.js';

const COLOR = { anvil: ['var(--red)', '#fff'], twin: ['var(--blue)', '#fff'], crane: ['var(--yel)', 'var(--ink)'] };

export class Title {
  // o：{ save（可能沒有）, pick(starter), resume() }
  constructor(app, o) {
    this.app = app; this.o = o; this.el = h('main.title'); this.on = -1; this.ids = Object.keys(STARTERS); this.fresh = !o.save; this.cards = [];
    const c = app.stage.canvas;
    c.addEventListener('pointermove', (this.mv = (e) => { if (this.fresh) this.hover(this.mode.hit(e.clientX, e.clientY)); }));
    c.addEventListener('click', (this.ck = () => { if (this.fresh && this.on >= 0) this.choose(this.on); }));
    this.render();
  }
  destroy() { const c = this.app.stage.canvas; c.removeEventListener('pointermove', this.mv); c.removeEventListener('click', this.ck); c.style.cursor = ''; }
  get mode() { return this.app.stage.mode; }
  render() {
    const s = this.o.save;
    const defs = this.fresh ? this.ids.map((id) => ({ id, loadout: loadoutOf(newSeason(1, id)), paint: STARTERS[id].paint })) : [{ id: s.starter, loadout: loadoutOf(s), paint: s.paint }];
    this.app.stage.showTitle(defs); this.mode.shiftY = 0.26;
    fill(this.el, h('header.logo', h('h1', { 'aria-label': '扭力盃' }, h('span', '扭'), h('span', '力'), h('span', '盃')), h('p', '機械格鬥聯賽・零件你換，程式你調，它自己打')),
      this.fresh ? this.pickBox() : this.saveBox(s), h('div.corner', this.app.soundBtn()));
  }
  pickBox() {
    this.cards = this.ids.map((id, i) => {
      const d = STARTERS[id];
      return h('button.panel.t-card', { style: { '--c': COLOR[id][0], '--ct': COLOR[id][1] }, onpointerenter: () => this.hover(i), onpointerleave: () => this.hover(-1), onfocus: () => this.hover(i), onclick: () => this.choose(i) },
        h('h3', h('span.hv', d.name), h('em', STYLE[d.style].name)), h('p', d.line), h('span.go2', '選這台', icon('arrow')));
    });
    return h('section.t-pick', h('h2', '挑一台機器人，之後零件都能換'), h('div.t-cards', this.cards));
  }
  saveBox(s) {
    const name = STARTERS[s.starter].name, left = OPPONENTS.length - s.stage;
    const again = () => { this.app.sfx('ui'); const go = () => { this.fresh = true; this.render(); }; if (s.champion) go(); else this.app.confirmRestart(go); };
    return h('section.t-pick', h('div.panel.t-cont', h('img', { src: this.app.stage.botThumb(loadoutOf(s), s.paint, s.starter), alt: '' }),
      h('div', h('h2.hv', s.champion ? '本季冠軍！' : left === 1 ? '冠軍戰就在眼前' : `第 ${s.stage + 1} 戰，對上${opponentOf(s).name}`),
        h('p', s.champion ? `${name}拿過 ${s.titles} 座獎盃` : s.stage ? `${name}已經打贏 ${s.stage} 場，還有 ${left} 場` : `${name}準備好了`),
        h('div.row', h('button.btn.main', { onclick: () => { this.app.sfx('start'); this.o.resume(); } }, icon('play'), s.champion ? '看獎盃' : '繼續'), h('button.btn', { onclick: again }, icon('again'), s.champion ? '打新的一季' : '重新開始')))));
  }
  hover(i) {
    if (!this.fresh || i === this.on || this.done) return;
    this.on = i; this.mode.hover = i; this.cards.forEach((c, j) => c.classList.toggle('on', j === i));
    this.app.stage.canvas.style.cursor = i >= 0 ? 'pointer' : ''; if (i >= 0) this.app.sfx('hover');
  }
  choose(i) { if (this.done) return; this.done = true; this.mode.pick = i; this.app.sfx('start'); setTimeout(() => this.o.pick(this.ids[i]), 420); }
}
