import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { drawings } from "../src/data/hackathon-drawings.ts";

const works: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL("../src/data/hackathon-works.json", import.meta.url), "utf8"),
);

test("every hackathon work has the fields the catalogue prints, and its cover file exists", () => {
  for (const work of works) {
    for (const key of ["name", "title", "tagline", "summary", "kind", "event", "repo"]) {
      assert.ok(typeof work[key] === "string" && work[key], `${work.name} 缺 ${key}`);
    }
    assert.match(String(work.month), /^\d{4}-\d{2}$/, `${work.name} month`);
    assert.ok(Array.isArray(work.tech) && work.tech.length, `${work.name} 缺 tech`);
    if (work.cover) {
      assert.ok(existsSync(new URL(`../public${work.cover}`, import.meta.url)), `找不到封面 ${work.cover}`);
    }
  }
});

test("hackathon names are unique and every drawing belongs to a work without a cover", () => {
  const names = works.map((work) => work.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of drawings.keys()) {
    const work = works.find((item) => item.name === name);
    assert.ok(work && !work.cover, `線稿沒人用 ${name}`);
  }
});
