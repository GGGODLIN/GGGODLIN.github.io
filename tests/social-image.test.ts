import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shareableTemplates = [
  "src/layouts/BlogPost.astro",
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

test("SocialImage points og:image and twitter:image at the absolute default card with its real size", () => {
  const source = readSource("src/components/SocialImage.astro");
  assert.match(source, /new URL\("\/og\/default\.png", Astro\.site\)/);
  assert.match(source, /<meta\s+property="og:image"\s+content=\{imageURL\}\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:width"\s+content="1200"\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:height"\s+content="630"\s*\/>/);
  assert.match(source, /<meta\s+property="og:image:alt"\s+content="[^"]+"\s*\/>/);
  assert.match(source, /<meta\s+name="twitter:image"\s+content=\{imageURL\}\s*\/>/);
});

test("default card PNG exists at 1200x630", () => {
  const png = readFileSync(new URL("../public/og/default.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString("ascii"), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});
