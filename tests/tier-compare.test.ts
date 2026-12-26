import assert from "node:assert/strict";
import test from "node:test";
import data from "../src/data/tier-table.json" with { type: "json" };
import {
  MAX_PINNED_MODELS,
  buildScoreboard,
  createComparison,
  createTeams,
  togglePinnedModel,
} from "../src/data/tier-compare.ts";

test("togglePinnedModel enforces max 3 selection cap and removes on second click", () => {
  let pinned: string[] = [];
  pinned = togglePinnedModel(pinned, "m1");
  pinned = togglePinnedModel(pinned, "m2");
  pinned = togglePinnedModel(pinned, "m3");
  assert.deepEqual(pinned, ["m1", "m2", "m3"]);
  assert.equal(pinned.length, MAX_PINNED_MODELS);

  // Fourth model is ignored until one is unpinned
  pinned = togglePinnedModel(pinned, "m4");
  assert.deepEqual(pinned, ["m1", "m2", "m3"]);

  pinned = togglePinnedModel(pinned, "m2");
  assert.deepEqual(pinned, ["m1", "m3"]);
});

test("different papers never share question ids; team coverage ignores regressions", () => {
  const { patterns } = buildScoreboard(data);
  const { coverage, commonTo, additionsFor, bestFor } = createTeams(patterns, data.models.length);
  const questions = data.models.map(({ runs }) =>
    runs.flatMap(({ paper, hits }) => hits.map((id) => `${paper}:${id}`)),
  );
  // 小組合全查，其餘每 97 組抽一組；組合數每加一款就翻倍，全查會拖垮建置。
  for (let team = 1; team < coverage.length; team += team < 1 << 14 ? 1 : 97) {
    const picked = questions.filter((_, i) => team & (1 << i));
    const counts = new Map<string, number>();
    for (const key of picked.flat()) counts.set(key, (counts.get(key) ?? 0) + 1);
    assert.equal(coverage[team], counts.size);
    assert.equal(commonTo(team), [...counts.values()].filter((n) => n === picked.length).length);
    for (const { bit, extra } of additionsFor(team)) {
      assert.equal(team & bit, 0);
      assert.equal(extra, questions[Math.log2(bit)].filter((id) => !counts.has(id)).length);
    }
  }
  assert.equal(coverage[0], 0);
  assert.equal(commonTo(0), 0);
  assert.equal(coverage[7], 126);
  assert.equal(coverage[9], 123);
  const full = coverage.length - 1;
  // 九款就湊滿全部被修到過的 142 題，再加人也不會增加。
  assert.deepEqual(bestFor(full, 0).map((r) => r.total), [110, 125, 133, 136, 138, 139, 140, 141, ...Array(14).fill(142)]);
  const bit = (name: string) => 1 << data.models.findIndex((m) => m.name === name);
  const sonnet = bit("Sonnet 5.5");
  assert.equal(commonTo(full), 1);
  assert.equal(coverage[sonnet | bit("Opus 5.5")], 83);
  assert.equal(coverage[sonnet | bit("Fable 5.2")], 103);
  assert.equal(coverage[sonnet | bit("Sol 6.2")], 95);
  assert.equal(bestFor(full, 0)[3].ties, 4);
  assert.equal(bestFor(full, 2)[0].total, 108);
  assert.ok(bestFor(full, 2).every(({ mask }) => mask & 2));
  assert.deepEqual(bestFor(0, 0), []);
});

test("compare patterns score each effort on its own and agree with the team table at default effort", () => {
  const { ranking, patterns, comparePatterns, total } = buildScoreboard(data);
  const { coverage, commonTo } = createTeams(patterns, data.models.length);
  const { hitsOf, commonOf } = createComparison(comparePatterns);
  assert.equal(comparePatterns.reduce((sum, [, count]) => sum + count, 0), total);
  for (const m of ranking) for (const v of m.variants) {
    assert.equal(hitsOf([v.slot]), v.hits, `${m.name} ${v.effort}`);
  }
  assert.equal(new Set(ranking.flatMap((m) => m.variants.map((v) => v.slot))).size, ranking.reduce((sum, m) => sum + m.variants.length, 0));
  for (const slots of [[0, 1, 2], [0, 3], [0, 1, 4], [4, 5], [17, 19]]) {
    const team = slots.reduce((mask, slot) => mask | (1 << slot), 0);
    assert.equal(hitsOf(slots), coverage[team]);
    assert.equal(commonOf(slots), commonTo(team));
  }
});
