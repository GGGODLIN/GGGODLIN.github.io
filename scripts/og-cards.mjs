// 產生文章分享圖 public/og/blog/<slug>.png。用法見 src/og/cards/README.md
//   npm run og                補產缺圖或標題改過的文章
//   npm run og -- <slug>…    重產指定文章
//   npm run og -- --all      全部重產
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { render } from "../src/og/cards/card.mjs";
import { editions } from "../src/og/cards/editions.mjs";
import { drawings } from "../src/og/cards/illustration.mjs";
import { readBlogCorpus } from "../tests/support/blog-corpus.ts";

const root = join(import.meta.dirname, "..");
const outDir = join(root, "public/og/blog");
const renderedPath = join(root, "src/og/cards/rendered.json");
const css = readFileSync(join(root, "src/og/cards/card.css"), "utf8");

const posts = readBlogCorpus(join(root, "src/content/blog"));
const rendered = existsSync(renderedPath) ? JSON.parse(readFileSync(renderedPath, "utf8")) : {};
const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== "--all" && !posts.some((post) => post.slug === arg));
if (unknown.length > 0) throw new Error(`找不到文章：${unknown.join("、")}`);

const isStale = ({ slug, title }) => rendered[slug] !== title || !existsSync(join(outDir, `${slug}.png`));
const targets = args.includes("--all") ? posts : args.length > 0 ? posts.filter((post) => args.includes(post.slug)) : posts.filter(isStale);
const undrawn = targets.filter(({ slug }) => !drawings[editions[slug]?.[0]]);
if (undrawn.length > 0) {
  throw new Error(`還沒有畫圖：${undrawn.map((post) => post.slug).join("、")}。照 src/og/cards/README.md 替每篇畫一張新的`);
}

mkdirSync(outDir, { recursive: true });
const workDir = mkdtempSync(join(tmpdir(), "og-cards-"));
const results = targets.map((post) => {
  const html = join(workDir, `${post.slug}.html`);
  const png = join(outDir, `${post.slug}.png`);
  writeFileSync(html, `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>${css}</style></head><body>${render(post)}</body></html>`);
  execFileSync("playwright", ["screenshot", "--channel", "chrome", "--viewport-size=1200,630", pathToFileURL(html).href, png], { stdio: ["ignore", "ignore", "inherit"] });
  return png;
});
rmSync(workDir, { recursive: true });

const nextRendered = Object.fromEntries(
  posts
    .map(({ slug, title }) => [slug, targets.some((post) => post.slug === slug) ? title : rendered[slug]])
    .filter(([, title]) => title !== undefined),
);
writeFileSync(renderedPath, `${JSON.stringify(nextRendered, null, 2)}\n`);
console.log(JSON.stringify({ rendered: results }, null, 2));
