import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildReviewBoard } from "../src/data/tier-pr.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const data = JSON.parse(read("../src/data/tier-pr-review.json"));
const page = read("../src/pages/tier/pr-review.astro");
const board = buildReviewBoard(data);
const find = (name: string) => board.find((model) => model.name === name)!;

test("the PR board is one ranking built from severity weights", () => {
  assert.deepEqual(
    board.map((model) => [model.rank, model.name, model.score]),
    [
      [1, "Astra 6.3", 220], [2, "Sonnet 5.6", 152], [3, "Neon", 147], [3, "Opus 5.6", 147], [5, "Fable 5.2", 129],
      [6, "Opus 5.5", 125], [7, "Terra 6.1", 112], [8, "Helium", 93], [9, "SWE-2.1", 76], [10, "DeepSeek 1214", 74],
      [11, "SWE-2 Max", 72],
    ],
  );
  const prs = data.groups.reduce((sum: number, group: { prs: number }) => sum + group.prs, 0);
  assert.equal(prs, 29);
  for (const model of board) assert.ok(model.covered <= prs, model.name);
});

test("effort scores stay out of the ranking and sit in ascending order", () => {
  const withEfforts = data.models.filter((model: { efforts?: unknown }) => model.efforts);
  assert.deepEqual(withEfforts.map((model: { name: string }) => model.name), ["Astra 6.3", "Terra 6.1"]);
  for (const model of withEfforts)
    assert.deepEqual(model.efforts.map((item: { effort: string }) => item.effort), ["low", "medium", "high", "xhigh", "max"]);
});

test("stories quote the numbers on the board", () => {
  const [first, second] = [find("Astra 6.3"), find("Sonnet 5.6")];
  assert.match(page, new RegExp(`Astra 6\\.3 拿 ${first.score} 分，第二名 Sonnet 5\\.6 拿 ${second.score} 分，差 ${first.score - second.score} 分`));
  assert.match(page, new RegExp(`明顯的問題，Astra 只多抓 ${first.major - second.major} 個`));
  assert.match(page, new RegExp(`輕微的問題多抓了 ${first.minor - second.minor} 個`));
});

test("the page keeps a single ranking table", () => {
  assert.equal((page.match(/<PrBoard/g) ?? []).length, 1);
  assert.doesNotMatch(page, /role="table"/);
});
