import assert from "node:assert/strict";
import test from "node:test";
import {
  LEGACY_COLON_TITLE_SLUGS,
  LEGACY_LONG_TITLE_SLUGS,
  LEGACY_MAINLAND_TERM_SLUGS,
  LEGACY_PANZHUN_SLUGS,
  LEGACY_PITFALL_WORD_SLUGS,
  extractFirstH1,
  extractFrontmatterField,
  extractMarkdownBody,
  validateEditorialProse,
  validateNoInternalFrontmatterSource,
  validatePublishedArticle,
  validateTitle,
  validateTldr,
} from "../src/data/editorial-rules.ts";
import { readBlogCorpus } from "./support/blog-corpus.ts";

const BLOG_DIR = new URL("../src/content/blog/", import.meta.url);

test("validateTldr accepts benchmark TL;DR and rejects length, digit, em-dash, emoji, cliche, and link violations", () => {
  const valid =
    "不看公開跑分，改拿真實私有 PR 當考卷，並把「模型能力」「判官漂移」「供應壽命」分開量。這篇拆完整評測與考場校準方法，附開源工具 [repo-to-bench](https://github.com/GGGODLIN/repo-to-bench) 與公開[模型 Tier 表](https://blog.gggodlin.com/tier/)。";
  assert.deepEqual(validateTldr(valid), []);

  assert.ok(validateTldr(undefined).some((v) => v.rule === "tldr-required"));
  assert.ok(validateTldr("太短了。").some((v) => v.rule === "tldr-length"));
  assert.ok(
    validateTldr("第一句先講結論。\n\n第二段不該分成兩段，因為站台頂部摘要只容許單一段落呈現方法論骨架。").some(
      (v) => v.rule === "tldr-single-paragraph",
    ),
  );
  assert.ok(
    validateTldr("第一句。第二句。第三句加進去就會超過兩句限制，即便總字數剛好落在範圍內也會被拒絕。").some(
      (v) => v.rule === "tldr-sentence-count",
    ),
  );
  assert.ok(
    validateTldr("這篇整理自動化測試的方法論骨架——而且不該用破折號來串句子，否則會觸發規則檢查直接失敗。").some(
      (v) => v.rule === "tldr-no-emdash",
    ),
  );
  assert.ok(
    validateTldr("這篇整理自動化測試的方法論骨架，並用對照實驗驗證哪些文字值得留在脈絡裡，結果很清楚 🚀。").some(
      (v) => v.rule === "tldr-no-emoji",
    ),
  );
  assert.ok(
    validateTldr("本文將整理自動化測試的方法論骨架，並透過對照實驗說明如何把規則寫進工具與測試管線裡面。").some(
      (v) => v.rule === "tldr-no-cliche",
    ),
  );
  assert.ok(
    validateTldr("這篇用 3 組對照實驗驗證把規則搬進測試的效果，並說明為何把散文改成可執行檢查才不會漂移。").some(
      (v) => v.rule === "tldr-no-digits",
    ),
  );
  assert.ok(
    validateTldr(
      "這篇把規則搬進測試並整理參考連結 [一](https://example.com/a) 與 [二](https://example.com/b) 與 [三](https://example.com/c)，藉此確認連結上限真的能攔住多餘外連。",
    ).some((v) => v.rule === "tldr-max-links"),
  );
});

test("validateTitle enforces frontmatter/H1 parity, max length, and no colon subtitle on new posts", () => {
  assert.deepEqual(validateTitle("把規則寫成測試而不是散文", "把規則寫成測試而不是散文", "brand-new-post"), []);

  assert.ok(
    validateTitle("正面標題", "不同標題", "brand-new-post").some((v) => v.rule === "title-matches-h1"),
  );
  assert.ok(
    validateTitle("這個新文章的標題故意寫超過二十五個字來測試自動攔截機制", null, "brand-new-post").some(
      (v) => v.rule === "title-max-length",
    ),
  );
  assert.ok(
    validateTitle("新文章：不該帶冒號副標", null, "brand-new-post").some(
      (v) => v.rule === "title-no-colon-subtitle",
    ),
  );
});

test("validateEditorialProse catches pitfall tropes, panzhun, mainland terms, and disclaimer headings outside code blocks", () => {
  const cleanBody = [
    "# 標題",
    "",
    "這篇以對照實驗說明如何把規則改寫成可執行檢查。",
    "",
    "```ts",
    "// code blocks may mention 踩坑 / 質量 / 判準 as literal fixtures",
    'const sample = "數據庫 軟件 踩坑 判準";',
    "```",
  ].join("\n");
  assert.deepEqual(validateEditorialProse(cleanBody, "brand-new-post"), []);

  assert.ok(
    validateEditorialProse("這是一篇踩坑紀錄。", "brand-new-post").some((v) => v.rule === "prose-no-pitfall-trope"),
  );
  assert.ok(
    validateEditorialProse("我們先定義這套判準。", "brand-new-post").some((v) => v.rule === "prose-no-panzhun"),
  );
  assert.ok(
    validateEditorialProse("這套軟件的數據庫質量很好。", "brand-new-post").some((v) => v.rule === "prose-taiwan-locale"),
  );
  assert.ok(
    validateEditorialProse("## 還沒驗證的事\n\n這段不該立成獨立免責段落。", "brand-new-post").some(
      (v) => v.rule === "prose-no-disclaimer-heading",
    ),
  );
  assert.ok(
    validateEditorialProse("這篇參考 repo-to-bench 的設計卻忘了附連結。", "brand-new-post").some(
      (v) => v.rule === "prose-managed-tool-link",
    ),
  );
  assert.deepEqual(
    validateEditorialProse(
      "這篇參考 [repo-to-bench](https://github.com/GGGODLIN/repo-to-bench) 的設計並附上連結。",
      "brand-new-post",
    ),
    [],
  );
  assert.ok(
    validateNoInternalFrontmatterSource("---\ntitle: t\nsource: posts/x-MATERIAL.md\n---\n").some(
      (v) => v.rule === "frontmatter-no-internal-source",
    ),
  );
});

test("every published article passes editorial lint and legacy exemptions contain no stale slugs", () => {
  const articles = readBlogCorpus(BLOG_DIR);
  const allSlugs = new Set(articles.map((article) => article.slug));
  const failures: string[] = [];

  for (const article of articles) {
    const tldr = extractFrontmatterField(article.source, "tldr");
    const body = extractMarkdownBody(article.source);
    const firstH1 = extractFirstH1(body);
    const violations = [
      ...validateNoInternalFrontmatterSource(article.source),
      ...validatePublishedArticle({
        slug: article.slug,
        title: article.title,
        firstH1,
        tldr,
        body,
      }),
    ];
    for (const violation of violations) {
      failures.push(`${article.slug} [${violation.rule}]: ${violation.message}`);
    }
  }

  assert.deepEqual(failures, [], `Editorial lint failures:\n${failures.join("\n")}`);

  for (const [label, set] of [
    ["LEGACY_LONG_TITLE_SLUGS", LEGACY_LONG_TITLE_SLUGS],
    ["LEGACY_COLON_TITLE_SLUGS", LEGACY_COLON_TITLE_SLUGS],
    ["LEGACY_PITFALL_WORD_SLUGS", LEGACY_PITFALL_WORD_SLUGS],
    ["LEGACY_PANZHUN_SLUGS", LEGACY_PANZHUN_SLUGS],
    ["LEGACY_MAINLAND_TERM_SLUGS", LEGACY_MAINLAND_TERM_SLUGS],
  ] as const) {
    for (const slug of set) {
      assert.ok(allSlugs.has(slug), `${label} contains unknown slug: ${slug}`);
    }
  }
});
