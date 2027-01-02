import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { editions } from "../src/og/cards/editions.mjs";
import { drawings } from "../src/og/cards/illustration.mjs";
import rendered from "../src/og/cards/rendered.json" with { type: "json" };
import { readBlogCorpus } from "./support/blog-corpus.ts";

const shareableTemplates = [
  "src/pages/index.astro",
  "src/pages/demo.astro",
  "src/pages/hackathon/index.astro",
  "src/pages/tier.astro",
  "src/pages/workshops.astro",
  "src/pages/daily.astro",
] as const;

const readSource = (relPath: string) =>
  readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");

test("every shareable template renders SocialImage and uses the large Twitter card", () => {
  for (const relPath of shareableTemplates) {
    const source = readSource(relPath);
    assert.match(source, /import SocialImage from "(\.\.\/)+components\/SocialImage\.astro";/, relPath);
    assert.match(source, /<SocialImage \/>/, relPath);
    assert.match(source, /<meta\s+name="twitter:card"\s+content="summary_large_image"\s*\/>/, relPath);
    assert.doesNotMatch(source, /name="twitter:card"\s+content="summary"\s/, relPath);
  }
});

test("blog posts pass their own card to SocialImage", () => {
  const layout = readSource("src/layouts/BlogPost.astro");
  assert.match(layout, /<SocialImage card=\{cardSlug \? \{ slug: cardSlug, alt: title \} : undefined\} \/>/);
  assert.match(layout, /<meta\s+name="twitter:card"\s+content="summary_large_image"\s*\/>/);
  assert.match(readSource("src/pages/blog/[...slug].astro"), /cardSlug=\{post\.id\}/);
});

test("SocialImage points og:image and twitter:image at an absolute card URL with its real size", () => {
  const source = readSource("src/components/SocialImage.astro");
  assert.match(source, /new URL\(card \? `\/og\/blog\/\$\{card\.slug\}\.png` : "\/og\/default\.png", Astro\.site\)/);
  assert.match(source, /<meta\s+property="og:image"\s+content=\{imageURL\}\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:width"\s+content="1200"\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:height"\s+content="630"\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:alt"\s+content=\{alt\}\s*\/>/);
  assert.match(source, /<meta\s+name="twitter:image"\s+content=\{imageURL\}\s*\/>/);
});

const assertCardSize = (relPath: string) => {
  const png = readFileSync(new URL(`../${relPath}`, import.meta.url));
  assert.equal(png.subarray(1, 4).toString("ascii"), "PNG", relPath);
  assert.equal(png.readUInt32BE(16), 1200, relPath);
  assert.equal(png.readUInt32BE(20), 630, relPath);
};

test("default card PNG exists at 1200x630", () => {
  assertCardSize("public/og/default.png");
});

const howTo = "照 src/og/cards/README.md 畫圖並跑 npm run og，給使用者看過再發布";

test("every blog post has its own drawing and an up-to-date card", () => {
  const editionOf: Record<string, string[]> = editions;
  const renderedTitles: Record<string, string> = rendered;
  for (const { slug, title } of readBlogCorpus(new URL("../src/content/blog", import.meta.url))) {
    assert.ok(Object.hasOwn(drawings, editionOf[slug]?.[0] ?? ""), `${slug} 還沒有分享圖：${howTo}`);
    assert.equal(renderedTitles[slug], title, `${slug} 的分享圖還是舊標題：${howTo}`);
    assertCardSize(`public/og/blog/${slug}.png`);
  }
});

test("no two posts share a drawing", () => {
  const used = Object.values(editions).map(([drawing]) => drawing);
  assert.deepEqual(used.filter((drawing, index) => used.indexOf(drawing) !== index), []);
});
