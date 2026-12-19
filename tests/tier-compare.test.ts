import assert from "node:assert/strict";
import test from "node:test";
import data from "../src/data/tier-table.json" with { type: "json" };
import {
  MAX_PINNED_MODELS,
  buildScoreboard,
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
  for (let team = 1; team < coverage.length; team++) {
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
  assert.equal(coverage[7], 124);
  assert.equal(coverage[9], 125);
  const full = coverage.length - 1;
  // 新加入的四款沒有補到前 13 款以外的題目，8 款以上的最佳聯集都停在 140。
  assert.deepEqual(bestFor(full, 0).map((r) => r.total), [110, 125, 133, 136, 138, 139, ...Array(11).fill(140)]);
  const bit = (name: string) => 1 << data.models.findIndex((m) => m.name === name);
  const sonnet = bit("Sonnet 5.5");
  assert.equal(commonTo(full), 10);
  assert.equal(coverage[sonnet | bit("Opus 5.5")], 78);
  assert.equal(coverage[sonnet | bit("Fable 5.2")], 103);
  assert.equal(coverage[sonnet | bit("Sol 6.2")], 90);
  assert.equal(bestFor(full, 0)[3].ties, 2);
  assert.equal(bestFor(full, 2)[0].total, 101);
  assert.ok(bestFor(full, 2).every(({ mask }) => mask & 2));
  assert.deepEqual(bestFor(0, 0), []);
});
