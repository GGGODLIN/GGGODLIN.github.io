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

export const EFFORT_ORDER = ["low", "medium", "high", "xhigh", "max"];

export function buildScoreboard({ papers, models }: typeof tierData) {
  const patterns: Patterns = {};
  const ownersOf: Record<string, number[]> = {};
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
    ownersOf[paper.name] = owners;
    const frequencies = new Map<number, number>();
    for (const mask of owners) frequencies.set(mask, (frequencies.get(mask) ?? 0) + 1);
    patterns[paper.name] = [...frequencies];
    const best = Math.max(...scores);
    const leaders = models.filter((_, i) => scores[i] === best).map((m) => m.name);
    return { ...paper, best, leaders, missed: frequencies.get(0) ?? 0 };
  });

  const total = papers.reduce((sum, p) => sum + p.size, 0);
  const summarize = (runs: typeof models[number]["runs"], bit: number) => {
    const hits = runs.reduce((sum, run) => sum + run.hits.length, 0);
    const regressions = runs.reduce((sum, run) => sum + run.regressions, 0);
    const lines = runs.reduce((sum, run) => sum + run.lines, 0);
    // 獨家只跟其他模型比，同一款的其他檔位不算對手。
    const exclusive = runs.map(({ paper, hits }) => ({
      name: paper,
      count: hits.filter((id) => (ownersOf[paper][id - 1] & ~bit) === 0).length,
    })).filter(({ count }) => count > 0);
    const unique = exclusive.reduce((sum, p) => sum + p.count, 0);
    return { hits, regressions, net: hits - regressions, lines, exclusive, unique };
  };

  // 其他檔位的位元排在所有模型後面，只給並排對照用；總榜、搭檔與無人命中都只看預設檔位。
  let nextBit = models.length;
  const compareOwners = papers.map(({ name }) => [...ownersOf[name]]);
  const ranking = models.map((model, i) => {
    const bit = 1 << i;
    const questions = (runs: typeof model.runs) => new Set(runs.flatMap(({ paper, hits }) => hits.map((id) => `${paper}:${id}`)));
    const mainQuestions = questions(model.runs);
    const others = (model.efforts ?? []).map((item) => {
      const effortBit = 1 << nextBit++;
      if (nextBit > 31) throw new Error("too many effort variants for a 32-bit mask");
      item.runs.forEach((run, index) => {
        const { name, size } = papers[index];
        if (run.paper !== name) throw new Error(`${model.name} ${item.effort}: missing ${name}`);
        for (const id of run.hits) {
          if (!Number.isInteger(id) || id < 1 || id > size || (compareOwners[index][id - 1] & effortBit)) {
            throw new Error(`${model.name} ${item.effort}: invalid hit ${name}:${id}`);
          }
          compareOwners[index][id - 1] |= effortBit;
        }
      });
      const own = questions(item.runs);
      return {
        ...item,
        ...summarize(item.runs, bit),
        main: false,
        bit: effortBit,
        gained: [...own].filter((id) => !mainQuestions.has(id)).length,
        lost: [...mainQuestions].filter((id) => !own.has(id)).length,
      };
    });
    const { time, median, price, input, cached, output, compound, runs } = model;
    const score = summarize(runs, bit);
    const main = {
      effort: model.setup.effort, time, median, price, input, cached, output, compound, runs,
      ...score, main: true, bit, gained: 0, lost: 0,
    };
    const variants = [main, ...others].sort((a, b) => EFFORT_ORDER.indexOf(a.effort) - EFFORT_ORDER.indexOf(b.effort));
    return { ...model, id: i + 1, bit, ...score, variants };
  });
  const comparePatterns: Pattern[] = [...compareOwners.flat().reduce(
    (counts, mask) => counts.set(mask, (counts.get(mask) ?? 0) + 1), new Map<number, number>(),
  )];
  return { ranking, topics, patterns, comparePatterns, total };
}

export function coverageOf(team: number, patterns: Pattern[]) {
  return patterns.reduce((sum, [owners, count]) => sum + (owners & team ? count : 0), 0);
}

export function commonOf(team: number, patterns: Pattern[]) {
  return patterns.reduce((sum, [owners, count]) => sum + ((owners & team) === team ? count : 0), 0);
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
