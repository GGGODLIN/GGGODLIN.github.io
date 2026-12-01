import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const homeSource = readFileSync(
  new URL("../src/pages/index.astro", import.meta.url),
  "utf8",
);

test("home page title and og:title describe the blog topic, while site name stays the brand", () => {
  assert.match(homeSource, /const siteTitle = "gggodlin — AI 工作流實戰筆記";/);
  assert.match(homeSource, /<title>\{siteTitle\}<\/title>/);
  assert.match(homeSource, /<meta\s+property="og:title"\s+content=\{siteTitle\}\s*\/>/);
  assert.match(homeSource, /<meta\s+property="og:site_name"\s+content="gggodlin"\s*\/>/);
});
