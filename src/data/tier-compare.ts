import type tierData from "./tier-table.json";

export const MAX_PINNED_MODELS = 3;

export function togglePinnedModel(
  pinnedIds: ReadonlyArray<string>,
  targetId: string,
  maxCount = MAX_PINNED_MODELS,
): string[] {
  if (pinnedIds.includes(targetId)) {
    return pinnedIds.filter((id) => id !== targetId);
  }
  if (pinnedIds.length >= maxCount) {
    return [...pinnedIds];
  }
  return [...pinnedIds, targetId];
}

type Pattern = [owners: number, count: number];
type Patterns = Record<string, Pattern[]>;

export function buildScoreboard({ papers, models }: typeof tierData) {
  const patterns: Patterns = {};
  const topics = papers.map((paper, index) => {
    // 題號只在卷內有效；傳給瀏覽器的只有每種命中組合的出現次數。
    const owners = Array<number>(paper.size).fill(0);
    const scores = models.map(({ name, runs }, i) => {
      const run = runs[index];
      if (run?.paper !== paper.name) throw new Error(`${name}: missing ${paper.name}`);
      for (const id of run.hits) {
        if (!Number.isInteger(id) || id < 1 || id > paper.size || (owners[id - 1] & (1 << i))) {
          throw new Error(`${name}: invalid hit ${paper.name}:${id}`);
        }
        owners[id - 1] |= 1 << i;
      }
      return run.hits.length - run.regressions;
    });
    const frequencies = new Map<number, number>();
    for (const mask of owners) frequencies.set(mask, (frequencies.get(mask) ?? 0) + 1);
    patterns[paper.name] = [...frequencies];
    const best = Math.max(...scores);
    const leaders = models.filter((_, i) => scores[i] === best).map((m) => m.name);
    return { ...paper, best, leaders, missed: frequencies.get(0) ?? 0 };
  });

  const total = papers.reduce((sum, p) => sum + p.size, 0);
  const ranking = models.map((model, i) => {
    const bit = 1 << i;
    const hits = model.runs.reduce((sum, run) => sum + run.hits.length, 0);
    const regressions = model.runs.reduce((sum, run) => sum + run.regressions, 0);
    const lines = model.runs.reduce((sum, run) => sum + run.lines, 0);
    const net = hits - regressions;
    const exclusive = papers.map(({ name }) => ({
      name,
      count: patterns[name].find(([mask]) => mask === bit)?.[1] ?? 0,
    })).filter(({ count }) => count > 0);
    const unique = exclusive.reduce((sum, p) => sum + p.count, 0);
    return { ...model, id: i + 1, bit, hits, regressions, net, lines, exclusive, unique };
  });
  return { ranking, topics, patterns, total };
}

export function coverageOf(team: number, patterns: Pattern[]) {
  return patterns.reduce((sum, [owners, count]) => sum + (owners & team ? count : 0), 0);
}

export function createTeams(patterns: Patterns, size: number) {
  const bits = Array.from({ length: size }, (_, i) => 1 << i);
  const items = Object.values(patterns).flat();
  const coverage = Array.from({ length: 1 << size }, (_, mask) => coverageOf(mask, items));
  const countBits = (mask: number) => bits.filter((bit) => mask & bit).length;
  const commonTo = (mask: number) => mask === 0 ? 0 : items.reduce(
    (sum, [owners, count]) => sum + ((owners & mask) === mask ? count : 0), 0,
  );

  // 每種人數各自找最佳聯集，不假設最佳三款一定包含最佳兩款。
  function bestFor(team: number, required: number) {
    const best: Array<{ mask: number; total: number; ties: number }> = [];
    for (let mask = team; mask; mask = (mask - 1) & team) {
      if (required && !(mask & required)) continue;
      const index = countBits(mask) - 1;
      const top = best[index];
      if (!top || coverage[mask] > top.total) {
        best[index] = { mask, total: coverage[mask], ties: 1 };
      } else if (coverage[mask] === top.total) {
        top.ties++;
        top.mask = mask;
      }
    }
    return best;
  }

  function additionsFor(team: number) {
    return bits.filter((bit) => !(team & bit)).map((bit) => ({
      bit,
      extra: coverage[team | bit] - coverage[team],
      total: coverage[team | bit],
    })).sort((a, b) => b.extra - a.extra);
  }

  return { coverage, countBits, commonTo, bestFor, additionsFor };
}
