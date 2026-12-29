// 等級與屬性的成長曲線。來源：hv-data 的 character-042、character-007，tables/character-level-exp.json。

const F = (L) => Math.pow(L + 3, Math.pow(2.850263212287058, 1 + L / 1000));

export const MAX_LEVEL = 500;

/** 1 級的累積經驗為 0；2 級起用公式端點四捨五入（與原表 499 筆中的 496 筆吻合）。 */
export function totalExpAt(level) {
  if (level <= 1) return 0;
  return Math.round(F(level));
}

export function expToNext(level) {
  return totalExpAt(level + 1) - totalExpAt(level);
}

export function levelFromExp(exp) {
  let level = 1;
  while (level < MAX_LEVEL && exp >= totalExpAt(level + 1)) level++;
  return level;
}

const A = (s) => Math.pow(s + 1, Math.pow(2.5475566751265, 1 + s / 950));

/** 屬性從 s 點升到 s+1 點要花的經驗。 */
export function attrStepCost(s) {
  return A(s + 1) - A(s);
}

/** 從 from 點升到 to 點的總花費。 */
export function attrCost(from, to) {
  return A(to) - A(from);
}
