// 戰鬥模擬。輸入兩邊的數值、玩家的程式與種子，輸出勝負、事件表與統計。
// 時間單位沿用 hv：100 單位 = 1 回合。玩家先手，對手第一擊隨機延遲 10–100 單位。
import * as H from './hv.js';
import { T } from './tuning.js';
import { CHIPS } from './data.js';
import { Dice } from './rng.js';

export function simulate({ d, program, enemy, seed, mods = {}, lite = false }) {
  const dice = new Dice(seed);
  const E = enemy;
  const ev = [];
  const S = newStats();
  const p = {
    hp: Math.round(d.hp * (mods.playerHp ?? 1)), hpMax: Math.round(d.hp * (mods.playerHp ?? 1)),
    mp: d.mp, mpMax: d.mp, oc: T.startPressure, turns: 0, nextAt: 0, cds: {},
    until: { barrier: 0, haste: 0, regen: 0, frenzy: 0, stun: 0, overwhelm: 0 }, spark: false, owStacks: 0,
    acid: 0, acidUntil: 0,
  };
  const e = {
    hp: Math.round(E.hp), hpMax: Math.round(E.hp), nextAt: 10 + Math.floor(dice.roll('e.init') * 91), acts: 0,
    until: { stun: 0, blind: 0, poison: 0, imperil: 0, weaken: 0, glue: 0, mute: 0 },
    pa: 0, bleed: 0, elem: {}, charge: null, phase: 0, cycle: 0, stunImmune: 0,
    evade: E.evade, parry: E.parry, resist: E.resist, physRank: E.physRank, res: { ...E.res }, interval: E.interval, dmg: 1,
  };
  if (mods.enemyEvadeOff) { e.evade = 0; e.parry = 0; }
  if (mods.enemyArmorOff) { e.physRank = 0; for (const k of ['slash', 'pierce', 'crush']) e.res[k] = Math.min(0, e.res[k] ?? 0); }
  if (mods.enemyElemOff) for (const k of ['fire', 'cold', 'elec', 'wind']) e.res[k] = Math.min(0, e.res[k] ?? 0);

  let t = 0, nextTick = H.TICK, winner = null, endReason = null, countered = 0;
  const push = lite ? () => {} : (o) => { o.t = t; ev.push(o); };
  const on = (u) => u > t;
  const secs = () => t / 100;
  // 掛了輪胎的對手：一下最多打掉它這麼多，超過的白打
  const cap = (dmg) => { const top = E.hitCap ? Math.round(e.hpMax * E.hitCap) : Infinity; if (dmg <= top) return dmg; S.capped++; S.cappedLost += dmg - top; return top; };

  push({ k: 'start', php: p.hp, ehp: e.hp, mp: p.mp, oc: p.oc });

  const maxT = T.maxTicks * H.TICK;
  while (!winner) {
    const next = Math.min(p.nextAt, e.nextAt, nextTick);
    if (next >= maxT) { t = maxT; winner = 'enemy'; endReason = 'time'; push({ k: 'timeout' }); break; }
    t = next;
    // 同時就緒時：玩家先、對手後、最後才結算回合（hv 未公開，本作自訂）
    if (p.nextAt === t && p.nextAt <= e.nextAt && p.nextAt <= nextTick) playerTurn();
    else if (e.nextAt === t && e.nextAt <= nextTick) enemyTurn();
    else { tick(); nextTick += H.TICK; }
    if (S.actions > 400) { winner = 'enemy'; endReason = 'time'; break; }
  }
  S.time = t / 100;
  S.playerHp = Math.max(0, p.hp); S.playerHpMax = p.hpMax;
  S.enemyHp = Math.max(0, e.hp); S.enemyHpMax = e.hpMax;
  S.mpLeft = p.mp; S.endReason = endReason;
  push({ k: 'end', winner });
  return { winner, events: ev, stats: S, time: t / 100 };

  // ---------- 玩家 ----------
  function playerTurn() {
    if (on(p.until.stun)) { S.stunnedTurns++; push({ k: 'pstunned' }); p.nextAt = p.until.stun; return; }
    p.turns++; S.actions++;
    const act = choose();
    let units;
    if (act.chip) {
      const c = CHIPS[act.chip];
      units = c.speed * d.units / hasteMul();
      useChip(act.chip, act.slot);
    } else {
      units = d.units / hasteMul();
      S.basics++;
      push({ k: 'act', who: 'p', chip: null });
      normalAttack();
    }
    if (winner) return;
    p.nextAt = t + Math.max(20, Math.round(units));
  }
  function hasteMul() { return on(p.until.haste) ? 1 + T.haste : 1; }

  // 由上往下看程式：條件成立、冷卻好、付得起就用。
  // 上面的招式條件成立但壓力不夠時會「留著壓力」，下面的招式不能搶；模組用電量，不受影響。
  function choose() {
    let hold = false;
    for (let i = 0; i < program.length; i++) {
      const slot = program[i];
      const id = slot && slot.chip, c = id && CHIPS[id];
      if (!c) continue;
      if (c.kind === 'skill' && c.style !== d.style) continue;
      if (!timingOk(slot.timing, i, c)) continue;
      if (redundant(id)) { if ((id === 'ram' || id === 'shock') && !on(e.until.stun)) note(id, 'immune'); continue; } // 想敲暈，但它剛被敲暈過、還在免疫
      if ((p.cds[id] ?? 0) > p.turns - 1) { note(id, 'cd'); continue; }
      const cost = chipCost(c);
      if (c.kind === 'skill') {
        if (hold) { note(id, 'hold'); continue; }
        if (p.oc < cost) { note(id, 'oc'); hold = true; continue; }
      } else if (p.mp < cost) { note(id, 'mp'); continue; }
      return { chip: id, slot: i };
    }
    return { chip: null };
  }
  function note(id, why) { const n = (S.blocked[id] ??= { oc: 0, mp: 0, cd: 0, hold: 0, immune: 0 }); n[why]++; }
  function chipCost(c) { return c.kind === 'skill' ? c.cost : mods.mpFree ? 0 : H.moduleCost(T.level, c.cost, d.intf, d.mcon); }

  function redundant(id) {
    switch (id) {
      case 'barrier': return on(p.until.barrier);
      case 'repair': return on(p.until.regen) || p.hp >= p.hpMax;
      case 'overclock': return on(p.until.haste);
      case 'backup': return p.spark || p.sparkUsed;
      case 'frenzy': return on(p.until.frenzy);
      case 'jam': return on(e.until.weaken);
      case 'loosen': return on(e.until.imperil);
      case 'glue': return on(e.until.glue);
      case 'mute': return on(e.until.mute);
      case 'patch': return p.hp >= p.hpMax;
      case 'ram': case 'shock': return on(e.until.stun) || on(e.stunImmune);
      case 'spray': return on(e.until.blind);
      case 'rend': return e.pa >= 3;
      default: return false;
    }
  }

  function timingOk(tm, idx, c) {
    const frac = p.hp / p.hpMax;
    switch (tm) {
      case 'always': return true;
      case 'charging': return !!e.charge;
      case 'stunned': return on(e.until.stun);
      case 'blind': return on(e.until.blind);
      case 'bleeding': return e.bleed > 0;
      case 'broken': return e.pa > 0;
      case 'execute': return e.bleed > 0 && e.hp / e.hpMax < 0.25;
      case 'detonate': { const s = H.DETONATES[c.elem]; return on(e.elem[s] ?? 0); }
      case 'hurt70': return frac < 0.7;
      case 'hurt50': return frac < 0.5;
      case 'hurt30': return frac < 0.3;
      case 'combo': {
        const n = program.length;
        for (let j = 1; j < n; j++) {
          const s = program[(idx + j) % n];
          const cc = s && CHIPS[s.chip];
          if (!cc || cc.kind !== 'skill' || cc.style !== d.style) continue;
          if ((p.cds[s.chip] ?? 0) > p.turns) continue;
          return p.oc >= c.cost + cc.cost;
        }
        return p.oc >= c.cost;
      }
      default: return true;
    }
  }

  function useChip(id, slot) {
    const c = CHIPS[id];
    const cost = chipCost(c);
    if (c.kind === 'skill') { p.oc -= cost; } else { p.mp -= cost; S.mpSpent += cost; }
    p.cds[id] = p.turns + c.cd;
    const use = (S.uses[id] ??= { n: 0, good: 0, dmg: 0 });
    use.n++;
    push({ k: 'act', who: 'p', chip: id, slot, oc: p.oc, mp: p.mp });
    if (c.kind === 'skill') return skill(id, c, use);
    if (c.elem) return elementModule(id, c, use);
    switch (id) {
      case 'barrier': p.until.barrier = t + T.protectionTicks * 100; buff('barrier'); break;
      case 'repair': p.until.regen = t + T.regenTicks * 100; buff('repair'); break;
      case 'overclock': p.until.haste = t + T.hasteTicks * 100; buff('overclock'); break;
      case 'frenzy': p.until.frenzy = t + T.frenzyTicks * 100; buff('frenzy'); break;
      case 'backup': p.spark = true; buff('backup'); break;
      case 'patch': {
        const h = Math.min(p.hpMax - p.hp, Math.round(p.hpMax * T.cureFrac));
        p.hp += h; S.healed += h; use.dmg += h;
        const washed = p.acid; p.acid = 0;
        push({ k: 'heal', amt: h, hp: p.hp, src: 'patch', washed });
        break;
      }
      case 'jam': e.until.weaken = t + T.weakenTicks * 100; debuff('jam'); break;
      case 'loosen': e.until.imperil = t + T.imperilTicks * 100; debuff('loosen'); break;
      case 'glue': e.until.glue = t + T.glueTicks * 100; debuff('glue'); break;
      case 'mute': {
        e.until.mute = t + T.silenceTicks * 100; debuff('mute');
        if (e.charge) { e.charge = null; push({ k: 'interrupt', by: 'mute' }); S.interrupts++; e.nextAt = t + 60; }
        break;
      }
    }
  }
  function buff(id) { push({ k: 'buff', id }); }
  function debuff(id) { push({ k: 'debuff', id }); }

  function skill(id, c, use) {
    const h = d.hands[0];
    if (id === 'flurry') {
      const wasBlind = on(e.until.blind);
      use.good++;
      for (let i = 0; i < T.flurryHits && !winner; i++) use.dmg += physHit(h, T.flurryMult, { skill: id, noAvoid: true, first: i === 0, last: i === T.flurryHits - 1, multi: i });
      if (wasBlind) use.blind = (use.blind || 0) + 1;
      return;
    }
    let mult = c.mult, opts = { skill: id, noAvoid: true };
    if (id === 'vital') {
      const st = on(e.until.stun);
      if (st) { mult = c.multStunned; use.good++; opts.bleed = true; }
    } else if (id === 'snip') {
      if (on(e.until.blind)) { mult *= 2; use.good++; opts.poison = true; }
    } else if (id === 'cleave') { opts.crit = true; use.good++; }
    else if (id === 'rend') { opts.bypass = true; use.good++; }
    else if (id === 'shock') { if (e.pa > 0) use.good++; }
    else if (id === 'ram') { if (!on(e.until.stun)) use.good++; opts.type = 'crush'; }
    else if (id === 'spray') { if (!on(e.until.blind)) use.good++; }
    else if (id === 'dismantle') {
      if (e.bleed > 0 && e.hp / e.hpMax < 0.25) {
        use.good++;
        const dmg = e.hp;
        push({ k: 'execute' });
        hurtEnemy(dmg, 'dismantle');
        use.dmg += dmg;
        return;
      }
    }
    use.dmg += physHit(h, mult, opts);
    if (winner) return;
    if (id === 'ram') { applyStun(5, 'ram'); }
    if (id === 'spray') { const n = E.blindTicks ?? T.blindTicks; e.until.blind = t + n * 100; push({ k: 'status', id: 'blind', ticks: n }); }
    if (id === 'rend') { e.pa = 3; push({ k: 'status', id: 'pa', n: 3 }); }
    if (id === 'shock' && e.pa > 0) applyStun(5, 'shock');
    if (id === 'snip' && on(e.until.blind) && dice.chance('p.poison', T.poisonChance)) {
      e.until.poison = t + T.poisonTicks * 100; e.poisonDmg = h.phys * T.poisonTick;
      push({ k: 'status', id: 'poison' });
    }
  }

  function applyStun(ticks, by) {
    if (on(e.until.stun)) return false; // 當機中不能再延長
    if (on(e.stunImmune)) { push({ k: 'immune' }); return false; }
    ticks *= E.stunMul ?? 1;
    e.until.stun = t + Math.round(ticks * 100);
    e.stunImmune = e.until.stun + (E.stunImmune ?? T.stunImmune) * 100;
    if (e.charge) { S.interrupts++; push({ k: 'interrupt', by }); e.charge = null; }
    push({ k: 'status', id: 'stun', ticks });
    e.nextAt = e.until.stun; // 當機一結束，對手立刻動一次
    S.stuns++;
    return true;
  }

  function normalAttack() {
    const h = d.hands[0];
    const dealt = physHit(h, 1, { normal: true });
    if (winner) return;
    if (d.hands[1] && dealt > 0) {
      physHit(d.hands[1], 1, { normal: true, off: true });
    }
  }

  function enemyEvade() {
    if (mods.enemyEvadeOff || on(e.until.stun) || on(e.until.glue) || on(e.until.poison)) return 0;
    let v = e.evade;
    if (on(e.elem.elec ?? 0)) v *= 0.9;
    return v;
  }

  // 一次物理命中，回傳實際傷害
  function physHit(h, mult, o) {
    const src = o.skill ? CHIPS[o.skill].name : o.off ? '副手' : o.counter ? '反擊' : '普攻';
    let acc = h.acc * (on(p.until.overwhelm) ? 1.5 : 1);
    let av = 1, miss = 0, parried = 0;
    if (!o.noAvoid) {
      const pe = H.evadeChance(acc, enemyEvade());
      miss = (dice.chance('p.hit', pe / 100) ? 1 : 0) + (dice.chance('p.hit', pe / 100) ? 1 : 0);
      if (!o.counter) {
        const par = mods.enemyEvadeOff || on(e.until.stun) ? 0 : e.parry * (1 - 0.2 * p.owStacks);
        const pp = H.interceptChance(acc, par);
        parried = pp > 0 ? (dice.chance('p.parry', pp / 100) ? 1 : 0) + (dice.chance('p.parry', pp / 100) ? 1 : 0) : 0;
      }
      av = H.AVOID_MULT[miss] * H.AVOID_MULT[parried];
    }
    const kind = miss === 2 ? 'miss' : parried === 2 ? 'parry' : miss === 1 ? 'glance' : parried === 1 ? 'half' : 'hit';
    if (o.normal && !o.off) count(S.hits, kind); else if (o.off) count(S.offHits, kind);
    if (av === 0) {
      push({ k: 'hit', who: 'p', kind, dmg: 0, src, off: o.off, skill: o.skill, multi: o.multi });
      return 0;
    }
    // 暴擊：兩次命中都成功才有機會
    let tiers = 0;
    if (miss === 0 && !o.counter) {
      if (o.crit) tiers = 1;
      else if (dice.chance('p.crit', H.critFirst(acc) / 100)) tiers = 1;
      while (tiers > 0 && !o.crit && tiers < H.CRIT.maxTiers && dice.chance('p.crit2', H.critNext(acc) / 100)) tiers++;
    }
    const frenzy = on(p.until.frenzy);
    const critMult = tiers ? 1 + tiers * H.CRIT.perTier + d.critDmg + (frenzy ? 0.25 : 0) : 1;
    const base = h.phys;
    let m = 1;
    if (on(p.until.overwhelm)) m *= 1.15;
    if (frenzy) m *= 1.25;
    // 武器觸發
    let procStun = 0, procPa = false, procBleed = 0;
    const procRoll = h.proc && !o.counter && (tiers > 0 || dice.chance('p.proc', h.procChance)); // 反擊不觸發武器效果
    if (procRoll) {
      if (h.proc === 'pa') procPa = true;
      if (h.proc === 'stun') procStun = h.stunTicks;
      if (h.proc === 'bleed') procBleed = 1;
    }
    let pm = H.monsterParentMit(E.end, E.agi, e.physRank);
    const pmRaw = pm;
    if (on(e.until.imperil)) pm = H.weakenParent(pm, T.imperil);
    if (e.pa) pm = H.weakenParent(pm, H.PA_PER_STACK * e.pa);
    if (on(e.until.poison)) pm = H.weakenParent(pm, 0.1);
    const pmStrike = pm; // 附打也吃破甲與鬆螺絲，但不繼承「破甲那一下無視裝甲」（equipment-010）
    if (o.bypass || procPa) pm = 0;
    if (mods.enemyArmorOff) pm = 0;
    const type = o.type ?? h.type;
    let sm = type === 'void' ? 0 : (e.res[mods.typeAs ?? type] ?? 0);
    const v = H.variance(dice.roll('p.var'));
    let dmg = base * mult * critMult * m * av * (1 - pm) * (1 - sm) * v;
    const full = Math.max(1, Math.round(dmg)); dmg = cap(full);
    push({ k: 'hit', who: 'p', kind, dmg, full: full > dmg ? full : undefined, src, type, off: o.off, skill: o.skill, multi: o.multi, first: o.first, last: o.last, crit: tiers,
      calc: { base: r1(base), mult, crit: r2(critMult), buff: r2(m), avoid: av, pm: r2(pm), pmRaw: r2(pmRaw), sm: r2(sm), v } });
    if (o.counter) S.counters++;
    hurtEnemy(dmg, o.skill ? o.skill : o.off ? 'off' : o.counter ? 'counter' : 'basic');
    if ((o.normal && !o.off) || (o.counter && countered === 1)) gainOc(Math.round(dice.int('p.oc', H.OC.hitMin, H.OC.hitMax) * T.pressureScale));
    if (o.off) gainOc(T.offhandPressure);
    if (winner) return dmg;
    // 塗層附打（只在普攻、副手）
    if (h.strike && o.normal && !o.counter) {
      const er = e.res[h.strike.elem] ?? 0;
      const red = on(e.until.imperil) ? H.weakenSpecific(er, T.imperilElem / 100) : er;
      const sd = Math.max(1, Math.round(base * h.strike.frac * m * av * (1 - (mods.enemyArmorOff ? 0 : pmStrike)) * (1 - red) * H.variance(dice.roll('p.svar'))));
      push({ k: 'strike', elem: h.strike.elem, dmg: sd });
      hurtEnemy(sd, 'strike');
      if (winner) return dmg;
    }
    if (h.siphon && o.normal) {
      const heal = Math.min(p.hpMax - p.hp, Math.round(h.weaponDmg * h.siphon));
      if (heal > 0) { p.hp += heal; S.healed += heal; push({ k: 'heal', amt: heal, hp: p.hp, src: 'siphon' }); }
    }
    if (procPa && !o.bypass) { e.pa = Math.min(3, e.pa + 1); push({ k: 'status', id: 'pa', n: e.pa }); S.procs++; }
    if (procStun && !on(e.stunImmune)) { if (applyStun(procStun, 'proc')) S.procs++; }
    if (procBleed) { addBleed(H.BLEED.newWeapon, H.BLEED.addWeapon); S.procs++; }
    if (o.bleed) addBleed(H.BLEED.newSkill, H.BLEED.addSkill);
    // 單手的壓制
    if (o.normal && d.style === 'one' && dice.chance('p.ow', H.overwhelmChance(d.attr.str, d.attr.end, d.prof) / 100)) {
      p.until.overwhelm = t + 400; p.owStacks = Math.min(5, p.owStacks + 1);
      push({ k: 'buff', id: 'overwhelm', n: p.owStacks });
    }
    return dmg;
  }

  function addBleed(nw, add) {
    e.bleed = Math.min(H.BLEED.max, e.bleed > 0 ? e.bleed + add : nw);
    e.bleedBase = d.hands[0].phys;
    push({ k: 'status', id: 'bleed', n: e.bleed });
  }

  function gainOc(n) { p.oc = Math.min(H.OC.cap, p.oc + n); S.ocGained += n; push({ k: 'oc', oc: p.oc }); S.ocMax = Math.max(S.ocMax, p.oc); }

  function elementModule(id, c, use) {
    const pe = H.evadeChance(d.magAcc, enemyEvade());
    let miss = (dice.chance('p.mhit', pe / 100) ? 1 : 0) + (dice.chance('p.mhit', pe / 100) ? 1 : 0);
    if (miss === 2) miss = 1; // 二階模組至少擦到（combat-031）
    let rr = 0;
    const rz = e.resist * (on(e.until.stun) ? 0.75 : 1) * (on(e.until.glue) ? 0.75 : 1) * (on(e.elem.elec ?? 0) ? 0.9 : 1);
    const pr = H.interceptChance(d.magAcc, rz);
    for (let i = 0; i < 3; i++) if (dice.chance('p.res', pr / 100)) rr++;
    const av = H.AVOID_MULT[miss] * H.RESIST_MULT[rr];
    let tiers = 0;
    if (miss === 0 && rr === 0 && dice.chance('p.crit', H.critFirst(d.magAcc) / 100)) tiers = 1;
    while (tiers > 0 && tiers < H.CRIT.maxTiers && dice.chance('p.crit2', H.critNext(d.magAcc) / 100)) tiers++;
    const crit = tiers ? 1 + tiers * H.CRIT.perTier : 1;
    let er = e.res[c.elem] ?? 0;
    const det = H.DETONATES[c.elem];
    if (on(e.elem[det] ?? 0)) er = H.weakenSpecific(er, H.ELEMENT_WEAKEN / 100);
    if (on(e.until.imperil)) er = H.weakenSpecific(er, T.imperilElem / 100);
    const mm = on(e.until.imperil) ? H.weakenParent(E.mm, T.imperil) : E.mm;
    const mbase = d.magBase * (1 + d.elemDmg[c.elem] / 100);
    const full = Math.max(1, Math.round(mbase * c.mult * crit * av * (1 - mm) * (1 - er) * H.variance(dice.roll('p.var')))), dmg = cap(full);
    const kind = rr >= 2 ? 'resist' : miss ? 'glance' : rr ? 'half' : 'hit';
    count(S.modHits, kind);
    push({ k: 'hit', who: 'p', kind, dmg, full: full > dmg ? full : undefined, src: c.name, type: c.elem, elem: c.elem, skill: id, crit: tiers,
      calc: { base: r1(mbase), mult: c.mult, crit: r2(crit), avoid: r2(av), pm: r2(mm), sm: r2(er) } });
    use.dmg += dmg; use.good++;
    hurtEnemy(dmg, id);
    if (winner) return;
    if (on(e.elem[det] ?? 0)) {
      e.elem[det] = 0;
      const x = cap(Math.max(1, Math.round(mbase * H.EXPLOSION_MOD * c.mult * (1 - mm) * (1 - er) * H.explosionVariance(dice.roll('p.exp')))));
      push({ k: 'explode', dmg: x, elem: c.elem });
      S.explosions++;
      hurtEnemy(x, 'explode');
      if (winner) return;
    }
    const durF = H.RESIST_DURATION[rr];
    if (durF > 0 && dice.chance('p.est', H.STATUS_CHANCE_T2)) {
      e.elem[c.elem] = t + Math.round(300 * durF) + 1;
      push({ k: 'status', id: 'el_' + c.elem });
    }
  }

  function hurtEnemy(dmg, src) {
    e.hp -= dmg;
    S.dealt[src] = (S.dealt[src] || 0) + dmg;
    S.dealtTotal += dmg;
    if (e.hp <= 0) { e.hp = 0; winner = 'player'; endReason = 'ko'; push({ k: 'ko', who: 'e', src }); return; }
    if (E.phase2 && e.phase === 0 && e.hp / e.hpMax <= E.phase2.at) {
      e.phase = 1;
      const f = E.phase2;
      if (f.evade !== undefined) e.evade = f.evade;
      if (f.parry !== undefined) e.parry = f.parry;
      if (f.physRank !== undefined) e.physRank = f.physRank;
      if (f.interval) e.interval = f.interval;
      if (f.dmg) e.dmg = f.dmg;
      if (f.res) Object.assign(e.res, f.res);
      e.charge = null;
      push({ k: 'phase', name: f.name });
    }
  }

  // ---------- 對手 ----------
  function enemyInterval() {
    let iv = e.interval;
    if (on(e.until.glue)) iv /= (1 - T.glueSlow);
    if (on(e.elem.cold ?? 0)) iv /= 0.9;
    return iv;
  }
  function enemyTurn() {
    if (on(e.until.stun)) { e.nextAt = e.until.stun; return; }
    e.acts++;
    const sp = e.phase && E.phase2.special ? E.phase2.special : E.special;
    if (e.charge) {
      const c = e.charge; e.charge = null;
      if (on(e.until.mute)) { push({ k: 'interrupt', by: 'mute' }); S.interrupts++; }
      else { S.specials++; enemyAttack(c, true); }
      e.nextAt = t + Math.round(enemyInterval());
      return;
    }
    const muted = on(e.until.mute);
    if (sp && !muted && !mods.specialOff && e.acts >= (sp.first ?? 2) && (e.acts - (sp.first ?? 2)) % sp.every === 0) {
      if (sp.charge) {
        e.charge = sp;
        push({ k: 'charge', name: sp.name, ticks: sp.charge, id: sp.id });
        e.nextAt = t + sp.charge * 100;
        return;
      }
      S.specials++;
      enemyAttack(sp, true);
      e.nextAt = t + Math.round(enemyInterval());
      return;
    }
    const b = e.phase && E.phase2.basic ? E.phase2.basic : E.basic;
    enemyAttack(b, false);
    e.nextAt = t + Math.round(enemyInterval());
  }

  function enemyAttack(a, special) {
    const hits = a.hits ?? 1; countered = 0;
    push({ k: 'act', who: 'e', special: special ? a.id : null, name: a.name });
    for (let i = 0; i < hits && !winner; i++) enemyHit(a, special, i, hits);
  }

  function enemyHit(a, special, i, hits) {
    if (a.type === 'cycle') a = { ...a, type: ['fire', 'cold', 'elec', 'wind'][e.cycle++ % 4] };
    const magical = a.parent === 'magic';
    let acc = E.acc * (on(e.until.blind) ? 1 - T.blindAcc : 1) * (on(e.elem.wind ?? 0) ? 0.9 : 1);
    if (mods.enemyAcc) acc *= mods.enemyAcc;
    const kv = { miss: 0, block: 0, parry: 0, resist: 0 };
    const pe = a.sure ? 0 : H.evadeChance(acc, d.evade);
    kv.miss = twice('e.hit', pe);
    kv.block = d.block > 0 ? twice('e.block', H.interceptChance(acc, d.block)) : 0;
    if (!magical) kv.parry = twice('e.parry', H.interceptChance(acc, d.parry));
    if (magical) { const pr = H.interceptChance(acc, d.resist); for (let j = 0; j < 3; j++) if (dice.chance('e.resist', pr / 100)) kv.resist++; }
    let av = H.AVOID_MULT[kv.miss] * H.AVOID_MULT[kv.block] * H.AVOID_MULT[kv.parry] * H.RESIST_MULT[kv.resist];
    const crit = !on(e.until.weaken) && !mods.noEnemyCrit && kv.miss === 0 && dice.chance('e.crit', E.crit ?? H.MONSTER_CRIT.rate);
    let raw = E.phys * (magical ? (E.magic ?? 1) : 1) * (a.mult ?? 1) * e.dmg * (mods.enemyDmg ?? 1);
    if (crit) raw *= 1 + (E.critBonus ?? H.MONSTER_CRIT.bonus);
    if (on(e.until.weaken)) raw *= 1 - T.weaken;
    if (on(e.elem.fire ?? 0)) raw *= 0.9;
    const pm = magical ? d.mmit : d.pmit;
    const sm = a.type === 'void' ? 0 : (d.res[a.type] ?? 0);
    let dmg = raw * av * (1 - pm) * (1 - sm) * H.variance(dice.roll('e.var'));
    if (on(p.until.barrier)) dmg *= 1 - T.protection;
    dmg = Math.round(dmg);
    const kind = av === 0 ? (kv.miss === 2 ? 'miss' : kv.block === 2 ? 'block' : 'parry') : kv.miss === 1 ? 'glance' : (kv.block || kv.parry) ? (kv.block ? 'halfblock' : 'halfparry') : kv.resist ? 'resist' : 'hit';
    count(S.taken, kind);
    push({ k: 'hit', who: 'e', kind, dmg, src: a.name, type: a.type, special: special ? a.id : null, crit: crit ? 1 : 0, multi: i,
      calc: { base: r1(raw), avoid: r2(av), pm: r2(pm), sm: r2(sm) } });
    if (special) { S.specialHits++; const b = (S.specialBy[a.name] ??= { id: a.id, hits: 0, dmg: 0, charge: a.charge || 0 }); b.dmg += dmg; if (dmg > 0) b.hits++; }
    if (dmg > 0) {
      hurtPlayer(dmg, special ? 'special' : 'basic', a);
      if (winner) return;
      if (a.acid && !mods.acidOff) { p.acid = Math.min(T.acidMax, p.acid + a.acid); p.acidUntil = t + T.acidTicks * 100; push({ k: 'pstatus', id: 'acid', n: p.acid }); }
      if (a.stun && !mods.playerStunOff && av === 1) {
        if (!on(p.until.stun)) {
          p.until.stun = t + a.stun * 100; p.nextAt = Math.max(p.nextAt, p.until.stun);
          push({ k: 'pstatus', id: 'stun', ticks: a.stun }); S.playerStuns++;
        }
      }
    }
    // 單手：擋到或架到就有機會反擊
    if (d.style === 'one' && !magical && (kv.block > 0 || kv.parry > 0) && !on(p.until.stun) && countered < H.counterLimit(d.prof)
      && dice.chance('p.counter', H.counterChance(d.attr.str, d.attr.dex, d.prof) / 100)) {
      countered++;
      physHit(d.hands[0], 1, { counter: true, noAvoid: true });
      if (!winner && dice.chance('p.cstun', T.counterStun)) applyStun(4, 'counter');
    }
  }
  function twice(name, pct) { return (dice.chance(name, pct / 100) ? 1 : 0) + (dice.chance(name, pct / 100) ? 1 : 0); }

  function hurtPlayer(dmg, src, a) {
    p.hp -= dmg;
    S.takenBy[src] = (S.takenBy[src] || 0) + dmg;
    if (a) S.biggest = Math.max(S.biggest, dmg);
    S.takenTotal += dmg;
    if (p.hp <= 0) {
      if (p.spark) {
        p.spark = false; p.sparkUsed = true; p.hp = Math.round(p.hpMax * T.sparkHp);
        push({ k: 'revive', hp: p.hp }); S.revived = true;
        return;
      }
      p.hp = 0; winner = 'enemy'; endReason = src; push({ k: 'ko', who: 'p', src });
    }
  }

  // ---------- 每回合結算 ----------
  function tick() {
    // 漏油：用當下層數算，之後衰減 20%
    if (e.bleed > 0) {
      const dmg = Math.max(1, Math.round(e.bleedBase * (e.bleed / 100) * T.bleedTickScale * (E.dotMul ?? 1)));
      push({ k: 'dot', who: 'e', id: 'bleed', dmg, n: e.bleed });
      e.bleed = e.bleed * (1 - H.BLEED.decay);
      if (e.bleed < 5) e.bleed = 0;
      hurtEnemy(dmg, 'bleed');
      if (winner) return;
    }
    if (on(e.until.poison)) {
      const dmg = Math.max(1, Math.round(e.poisonDmg * (E.dotMul ?? 1)));
      push({ k: 'dot', who: 'e', id: 'poison', dmg });
      hurtEnemy(dmg, 'poison');
      if (winner) return;
    }
    if (p.acid > 0) {
      if (p.acidUntil <= t) { p.acid = 0; push({ k: 'pstatus', id: 'acid', n: 0 }); }
      else {
        const dmg = Math.max(1, Math.round(p.hpMax * T.acidPerStack * p.acid));
        push({ k: 'dot', who: 'p', id: 'acid', dmg, n: p.acid });
        hurtPlayer(dmg, 'acid');
        if (winner) return;
      }
    }
    if (on(p.until.regen) && p.hp < p.hpMax) {
      const h = Math.min(p.hpMax - p.hp, Math.round(p.hpMax * T.regenFrac));
      p.hp += h; S.healed += h;
      push({ k: 'heal', amt: h, hp: p.hp, src: 'repair' });
    }
    // 狀態到期提示
    for (const id of ['stun', 'blind', 'poison', 'imperil', 'weaken', 'glue', 'mute']) {
      if (e.until[id] && e.until[id] <= t) { e.until[id] = 0; push({ k: 'expire', who: 'e', id }); }
    }
    for (const id of ['barrier', 'haste', 'regen', 'frenzy', 'overwhelm']) {
      if (p.until[id] && p.until[id] <= t) { p.until[id] = 0; push({ k: 'expire', who: 'p', id }); if (id === 'overwhelm') p.owStacks = 0; }
    }
    if (!lite) S.curve.push([secs(), p.hp, e.hp]);
  }
}

function count(o, k) { o[k] = (o[k] || 0) + 1; }
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

function newStats() {
  return {
    actions: 0, basics: 0, hits: {}, offHits: {}, modHits: {}, taken: {}, dealt: {}, dealtTotal: 0, takenBy: {}, takenTotal: 0,
    uses: {}, blocked: {}, ocGained: 0, ocMax: T.startPressure, mpSpent: 0, healed: 0, stuns: 0, procs: 0, counters: 0, interrupts: 0, specials: 0, specialHits: 0,
    explosions: 0, capped: 0, cappedLost: 0, playerStuns: 0, specialBy: {}, stunnedTurns: 0, biggest: 0, curve: [], revived: false,
  };
}
