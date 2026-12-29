// 可重現的亂數。遊戲與測試都從這裡拿骰子，不直接呼叫 Math.random。

/** @param {number} seed */
export function makeRng(seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = () => next();
  rng.range = (lo, hi) => lo + (hi - lo) * next();
  rng.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next());
  rng.chance = (p) => next() < p;
  rng.pick = (arr) => arr[Math.floor(next() * arr.length)];
  /** @param {Array<[any, number]>} pairs [值, 權重] */
  rng.weighted = (pairs) => {
    let sum = 0;
    for (const [, w] of pairs) sum += Math.max(0, w);
    let r = next() * sum;
    for (const [v, w] of pairs) {
      r -= Math.max(0, w);
      if (r < 0) return v;
    }
    return pairs[pairs.length - 1][0];
  };
  return rng;
}
