// 經驗、配點與熟練度。
import { attrStepCost, attrCost, levelFromExp } from './curves.js';
import { AUTO_ALLOC, PROF_GAIN, START, SKILL_GATES } from './tuning.js';

export function newCharacter() {
  return {
    level: 1, exp: 0, attrs: { ...START.attrs }, prof: { ...START.prof }, auto: true,
    equip: { main: null, off: null, head: null, body: null, hands: null, legs: null, feet: null },
  };
}

/** 已經花在屬性上的經驗。起始值不算錢。 */
export function spentExp(c) {
  let t = 0;
  for (const a of Object.keys(AUTO_ALLOC)) t += attrCost(START.attrs[a], c.attrs[a]);
  return t;
}
/** 原版的經驗可以自由分配到屬性並隨時取回（character-006）；總額就是角色賺到的全部經驗。 */
export const freeExp = (c) => c.exp - spentExp(c);

export function canRaise(c, a, n = 1) { return attrCost(c.attrs[a], c.attrs[a] + n) <= freeExp(c) + 1e-6; }
export function raise(c, a, n = 1) { if (!canRaise(c, a, n)) return false; c.attrs[a] += n; return true; }
export function lower(c, a, n = 1) {
  const v = Math.max(START.attrs[a], c.attrs[a] - n);
  if (v === c.attrs[a]) return false;
  c.attrs[a] = v;
  return true;
}

/** 自動配點：一直補最落後的一項，直到經驗不夠。 */
export function autoAllocate(c) {
  let free = freeExp(c);
  for (let guard = 0; guard < 5000; guard++) {
    let pick = null, low = Infinity;
    for (const [a, w] of Object.entries(AUTO_ALLOC)) {
      const k = c.attrs[a] / w;
      if (k < low) { low = k; pick = a; }
    }
    const cost = attrStepCost(c.attrs[pick]);
    if (cost > free) break;
    c.attrs[pick]++;
    free -= cost;
  }
}

/** @returns {number} 這次升了幾級 */
export function gainExp(c, amount) {
  c.exp += amount;
  const next = levelFromExp(c.exp);
  const up = next - c.level;
  c.level = next;
  if (up > 0 && c.auto) autoAllocate(c);
  return up;
}

/** 熟練度上限為等級的 120%（character-060）。 */
export const profCap = (level) => 1.2 * level;

/** 增量公式沒有公開：落後上限越多漲越快，接近上限時趨緩。 */
export function gainProf(c, key, scale = 1) {
  const cap = profCap(c.level);
  const p = c.prof[key];
  if (p >= cap) return 0;
  const lag = Math.min(1, (cap - p) / Math.max(4, cap));
  const g = Math.min(cap - p, (PROF_GAIN.floor + PROF_GAIN.span * lag) * scale);
  c.prof[key] = p + g;
  return g;
}

/** 這個熟練度開了幾招。 */
export const skillsUnlocked = (prof) => SKILL_GATES.filter((g) => prof >= g).length;
