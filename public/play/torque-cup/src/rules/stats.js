// 把一套配置（右手、左手、裝甲、核心）加總成戰鬥數值
import * as H from './hv.js';
import { T } from './tuning.js';
import { PARTS } from './data.js';
import { partStats } from './items.js';

const layer = (list) => 1 - list.reduce((a, x) => a * (1 - x), 1);

export function styleOf(loadout) {
  const r = loadout.right && PARTS[loadout.right.base];
  if (!r) return 'one';
  if (r.hands === 2) return 'two';
  const l = loadout.left && PARTS[loadout.left.base];
  return l && l.slot === 'arm' ? 'dual' : 'one';
}

export function derive(loadout, prof) {
  const L = T.level;
  const style = styleOf(loadout);
  const main = loadout.right, off = style === 'two' ? null : loadout.left;
  const parts = [main, off, loadout.body, loadout.core].filter(Boolean);
  const st = parts.map((p) => partStats(p, L));
  const sum = (k) => st.reduce((a, s) => a + (s[k] || 0), 0);
  const attr = {};
  for (const k of ['str', 'dex', 'agi', 'end', 'int', 'wis']) attr[k] = Math.round(sum(k));

  const burden = sum('burden'), intf = sum('intf');
  const fE = H.burdenEvade(burden), fS = H.burdenSpeed(burden);
  const agiSpeed = Math.min(0.1, Math.max((attr.agi - L) / L, 0) * 0.1);
  const aspd = layer([agiSpeed, ...st.map((s) => s.aspd || 0)]) * fS;
  const stylePhys = prof[style] ?? T.profStart;
  const modProf = prof.module ?? T.profStart;

  const mainS = partStats(main, L);
  const offIsWeapon = off && PARTS[off.base].slot === 'arm';
  const offS = off ? partStats(off, L) : null;
  const bodyS = loadout.body ? partStats(loadout.body, L) : {};
  const attrPhys = H.physFromAttr(attr.str, attr.dex) + stylePhys * H.PROF_DMG[style] + (bodyS.dmg || 0);
  const attrAcc = attr.dex * T.accPerDex + stylePhys * T.profAcc + (bodyS.acc || 0);

  const styleMult = style === 'two' ? T.twoHandMult + (stylePhys - T.profStart) * T.twoHandPerProf : style === 'dual' ? T.dualMult : 1;
  const hands = [hand(main, mainS, attrPhys, attrAcc, styleMult, 1)];
  if (offIsWeapon) hands.push(hand(off, offS, attrPhys, attrAcc, styleMult * T.offhandScale * H.offhandFactor(H.OFFHAND.dmg, stylePhys), H.offhandFactor(H.OFFHAND.acc, stylePhys)));

  const parry = 0.4 * attr.dex + (mainS.parry || 0) + (offIsWeapon ? (offS.parry || 0) * T.offhandParry : 0);
  const res = {};
  for (const k of ['slash', 'pierce', 'crush', 'fire', 'cold', 'elec', 'wind']) {
    const v = layer(st.map((s) => s.res?.[k] || 0));
    if (v) res[k] = v;
  }
  const elemDmg = {};
  for (const k of ['fire', 'cold', 'elec', 'wind']) elemDmg[k] = st.reduce((a, s) => a + (s.elemDmg?.[k] || 0), 0);

  return {
    style, attr, prof: stylePhys, hands, burden, intf, aspd, parry, res, elemDmg,
    hp: Math.round(H.playerHp(L, attr.end)),
    mp: Math.round(H.playerMp(L, attr.wis) + sum('mp')),
    evade: (0.4 * attr.agi + sum('evade')) * fE,
    block: sum('block'),
    resist: 0.4 * attr.wis + sum('resist'),
    pmit: H.playerParentMit(layer(st.map((s) => s.pmit || 0)), attr.end, attr.agi),
    mmit: H.playerParentMit(layer(st.map((s) => s.mmit || 0)), attr.end, attr.wis),
    mcon: layer(st.map((s) => s.mcon || 0)),
    critDmg: st.reduce((a, s) => a + (s.critDmg || 0), 0),
    magAcc: T.magAccBase + attr.wis * T.accPerWis + modProf * T.profAcc + sum('macc'),
    magBase: H.magicFromAttr(attr.int, attr.wis) + sum('mdb') + modProf * 0.5,
    units: H.actionUnits(1 / (1 - aspd)),
  };
}

function hand(part, s, attrPhys, attrAcc, dmgF, accF) {
  return {
    base: part.base, type: s.type, phys: (attrPhys + s.dmg) * dmgF, acc: attrAcc + s.acc * accF,
    proc: s.proc, procChance: s.procChance, stunTicks: s.stunTicks, strike: s.strike || null, siphon: s.siphon || 0, weaponDmg: s.dmg,
  };
}
