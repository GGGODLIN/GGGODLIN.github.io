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
type SlotPattern = [owners: string, count: number];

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

  // 並排對照要分得出每個檔位，總數超過 32 個，所以另外用 BigInt；總榜、搭檔與無人命中都只看預設檔位。
  let slots = models.length;
  const compareOwners = papers.map(({ name }) => ownersOf[name].map((mask) => BigInt(mask)));
  const ranking = models.map((model, i) => {
    const bit = 1 << i;
    const questions = (runs: typeof model.runs) => new Set(runs.flatMap(({ paper, hits }) => hits.map((id) => `${paper}:${id}`)));
    const mainQuestions = questions(model.runs);
    type Result = Pick<typeof model, "compound" | "time" | "median" | "price" | "input" | "cached" | "output" | "runs">;
    const variantOf = (item: Result, view: { key: string; effort: string; harness: string; tool: string; round?: string }, base = mainQuestions) => {
      const slot = slots++;
      const effortBit = 1n << BigInt(slot);
      item.runs.forEach((run, index) => {
        const { name, size } = papers[index];
        if (run.paper !== name) throw new Error(`${model.name} ${view.key}: missing ${name}`);
        for (const id of run.hits) {
          if (!Number.isInteger(id) || id < 1 || id > size || (compareOwners[index][id - 1] & effortBit)) {
            throw new Error(`${model.name} ${view.key}: invalid hit ${name}:${id}`);
          }
          compareOwners[index][id - 1] |= effortBit;
        }
      });
      const own = questions(item.runs);
      return {
        ...item,
        round: "",
        ...view,
        ...summarize(item.runs, bit),
        main: false,
        slot,
        gained: [...own].filter((id) => !base.has(id)).length,
        lost: [...base].filter((id) => !own.has(id)).length,
      };
    };
    const { effort: mainEffort, tool } = model.setup;
    const harness = tool.replace(" CLI", "");
    const others = (model.efforts ?? []).map((item) => variantOf(item, { key: item.effort, effort: item.effort, harness, tool }));
    const { time, median, price, input, cached, output, compound, runs } = model;
    const score = summarize(runs, bit);
    const main = {
      key: mainEffort, effort: mainEffort, harness, tool, round: "", time, median, price, input, cached, output, compound, runs,
      ...score, main: true, slot: i, gained: 0, lost: 0,
    };
    const variants = [main, ...others].sort((a, b) => EFFORT_ORDER.indexOf(a.effort) - EFFORT_ORDER.indexOf(b.effort));
    // Harness 另成一組，不混進推理檔位；第一個就是排名採計的那份。
    const harnesses = model.harnesses ? [main, ...model.harnesses.map((item) => variantOf(item, {
      key: item.harness, effort: mainEffort, harness: item.harness, tool: item.harness,
    }))] : [];
    // 同條件重測也另成一組；得失跟自己同檔的前一份比，不跟排名採計的檔位比。
    const retests = (model.retests ?? []).map((item) => {
      const before = variants.find((v) => v.effort === item.effort);
      if (!before) throw new Error(`${model.name}: retest without ${item.effort}`);
      return { ...variantOf(item, { key: `retest-${item.effort}`, effort: item.effort, harness, tool, round: "1 月重測" }, questions(before.runs)), before };
    });
    return { ...model, id: i + 1, bit, ...score, variants, harnesses, retests };
  });
  const comparePatterns: SlotPattern[] = [...compareOwners.flat().reduce(
    (counts, mask) => counts.set(String(mask), (counts.get(String(mask)) ?? 0) + 1), new Map<string, number>(),
  )];
  return { ranking, topics, patterns, comparePatterns, total };
}

export function coverageOf(team: number, patterns: Pattern[]) {
  return patterns.reduce((sum, [owners, count]) => sum + (owners & team ? count : 0), 0);
}

export function createComparison(patterns: SlotPattern[]) {
  const items = patterns.map(([owners, count]) => [BigInt(owners), count] as const);
  const maskOf = (slots: number[]) => slots.reduce((mask, slot) => mask | (1n << BigInt(slot)), 0n);
  const count = (test: (owners: bigint) => boolean) => items.reduce((sum, [owners, n]) => sum + (test(owners) ? n : 0), 0);
  return {
    hitsOf(slots: number[]) {
      const team = maskOf(slots);
      return count((owners) => (owners & team) !== 0n);
    },
    commonOf(slots: number[]) {
      const team = maskOf(slots);
      return count((owners) => (owners & team) === team);
    },
  };
}

export function createTeams(patterns: Patterns, size: number) {
  const bits = Array.from({ length: size }, (_, i) => 1 << i);
  const items = Object.values(patterns).flat();
  // 每多一款，組合數就翻倍；逐組重算會讓頁面載入時卡住。先累計「只有這些人修到」的題數，再用總數扣掉隊外的人獨佔的題。
  const within = new Uint16Array(1 << size);
  for (const [owners, count] of items) within[owners] += count;
  for (const bit of bits) {
    for (let mask = 0; mask < within.length; mask++) if (mask & bit) within[mask] += within[mask ^ bit];
  }
  const everyone = within.length - 1;
  const coverage = within.map((_, mask) => within[everyone] - within[everyone ^ mask]);
  const countBits = (mask: number) => {
    let count = 0;
    for (let rest = mask; rest; rest &= rest - 1) count++;
    return count;
  };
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
