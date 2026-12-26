import type reviewData from "./tier-pr-review.json";

export const WEIGHTS = { major: 4, minor: 1, trivial: -1, wrong: -4 };

// 每組依序是：明顯、輕微、扣分的瑣碎、說錯、有抓到問題的 PR 份數。
function gradeSheet([major, minor, trivial, wrong, covered]: number[]) {
  const penalty = trivial * WEIGHTS.trivial + wrong * WEIGHTS.wrong || 0;
  return { major, minor, penalty, covered, score: major * WEIGHTS.major + minor * WEIGHTS.minor + penalty };
}

/** 三組 PR 的成績加總成一個分數，同分並列。 */
export function buildReviewBoard({ groups, models }: typeof reviewData) {
  const graded = models.map((model) => {
    const sheets = groups.map(({ key, label, prs }) => ({
      label,
      prs,
      ...gradeSheet(model.sheets[key as keyof typeof model.sheets]),
    }));
    const of = (key: "major" | "minor" | "penalty" | "covered" | "score") =>
      sheets.reduce((sum, sheet) => sum + sheet[key], 0);
    return {
      ...model,
      sheets,
      major: of("major"),
      minor: of("minor"),
      penalty: of("penalty"),
      covered: of("covered"),
      score: of("score"),
    };
  });
  const sorted = [...graded].sort((a, b) => b.score - a.score || b.major - a.major);
  return sorted.map((model, i) => ({
    ...model,
    id: i + 1,
    rank: sorted.findIndex((other) => other.score === model.score) + 1,
  }));
}
