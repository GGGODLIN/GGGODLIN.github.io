import assert from "node:assert/strict";
import test from "node:test";
import {
  appendEntryToSection,
  checkSyndicationState,
  extractCanonicalHref,
  extractPastePayload,
  formatSyndicationEntry,
  removeSlugFromQueue,
} from "../src/data/syndication-tools.ts";

test("extractPastePayload verifies self-canonical, absolutises links/images, replaces blocks, and returns contentSignature", () => {
  const sampleHtml = `<!doctype html>
<html>
  <head>
    <link rel="canonical" href="https://blog.gggodlin.com/blog/demo-post/" />
  </head>
  <body>
    <article>
      <header><h1>示範標題</h1></header>
      <aside class="article-tldr"><p class="article-tldr-label">先講結論</p><div><p>摘要內容看 <a href="/tier/">Tier 表</a>。</p></div></aside>
      <p>第一段正文連到 <a href="https://github.com/GGGODLIN/repo-to-bench">repo</a> 與 <a href="/blog/other/">站內文</a>。</p>
      <img src="/images/demo.png" alt="demo" />
      <pre><code>const x = 1;</code></pre>
      <table><tr><td>cell</td></tr></table>
      <p>最後一段收尾文字。</p>
      <footer>footer</footer>
    </article>
  </body>
</html>`;

  assert.equal(extractCanonicalHref(sampleHtml), "https://blog.gggodlin.com/blog/demo-post/");

  const { html, stats } = extractPastePayload(sampleHtml, {
    slug: "demo-post",
    site: "https://blog.gggodlin.com",
  });

  assert.equal(stats.selfCanonicalVerified, true);
  assert.equal(stats.codeBlockPlaceholders, 1);
  assert.equal(stats.tablePlaceholders, 1);
  assert.equal(stats.relativeLinksAbsolutised, 2);
  assert.equal(stats.relativeImagesAbsolutised, 1);
  assert.match(html, /href="https:\/\/blog\.gggodlin\.com\/tier\/"/);
  assert.match(html, /src="https:\/\/blog\.gggodlin\.com\/images\/demo\.png"/);
  assert.match(html, /⟦CODE-BLOCK-1⟧/);
  assert.match(html, /⟦TABLE-1⟧/);
  assert.equal(stats.contentSignature.externalLinks, 3);
  assert.match(stats.contentSignature.firstParagraph, /先講結論/);
  assert.equal(stats.contentSignature.lastParagraph, "最後一段收尾文字。");

  assert.throws(
    () =>
      extractPastePayload(sampleHtml.replace("demo-post", "wrong-slug"), {
        slug: "demo-post",
        site: "https://blog.gggodlin.com",
      }),
    /canonical mismatch/,
  );
});

test("syndicate-guard checks duplicate publish, queue state, and Medium 24h 2-post cooldown accurately", () => {
  const log = [
    "# Syndication Log",
    "",
    "## Medium",
    "- 2026-12-03 | post-a | https://medium.com/a | canonical=ok | publishedAt=2026-12-03T10:00:00Z",
    "- 2026-12-03 | post-b | https://medium.com/b | canonical=ok | publishedAt=2026-12-03T18:00:00Z",
    "",
    "## 方格子（vocus）",
    "- 2026-12-03 | post-a | https://vocus.cc/article/1 | canonical=ok",
  ].join("\n");

  const queue = "- 2026-12-04 | queued-post | https://medium.com/p/123/edit\n";
  const now = new Date("2026-12-04T08:00:00Z");

  assert.equal(
    checkSyndicationState({ platform: "medium", slug: "post-a", logContent: log, now }).status,
    "PUBLISHED",
  );
  assert.equal(
    checkSyndicationState({ platform: "vocus", slug: "post-b", logContent: log, now }).status,
    "NEW",
  );

  const cooldown = checkSyndicationState({
    platform: "medium",
    slug: "post-c",
    logContent: log,
    queueContent: queue,
    now,
  });
  assert.equal(cooldown.status, "MEDIUM_COOLDOWN");
  assert.equal(cooldown.recentMedium24hCount, 2);
  assert.equal(cooldown.cooldownUntil, "2026-12-04T10:00:00.000Z");

  const queued = checkSyndicationState({
    platform: "medium",
    slug: "queued-post",
    logContent: log,
    queueContent: queue,
    now,
  });
  assert.equal(queued.status, "QUEUED_DRAFT");

  const afterCooldown = checkSyndicationState({
    platform: "medium",
    slug: "post-c",
    logContent: log,
    now: new Date("2026-12-04T11:00:00Z"),
  });
  assert.equal(afterCooldown.status, "NEW");
  assert.equal(afterCooldown.recentMedium24hCount, 1);
});

test("syndicate-guard formats canonical log entries (requiring publishedAt for Medium) and cleans queue", () => {
  assert.throws(
    () =>
      formatSyndicationEntry({
        platform: "medium",
        date: "2026-12-04",
        slug: "post-c",
        url: "https://medium.com/c",
        canonical: "ok",
      }),
    /published-at/,
  );

  const entry = formatSyndicationEntry({
    platform: "medium",
    date: "2026-12-04",
    slug: "post-c",
    url: "https://medium.com/c",
    canonical: "ok",
    publishedAt: "2026-12-04T11:30:00Z",
    meta: "topics=AI,Testing",
  });
  assert.equal(
    entry,
    "- 2026-12-04 | post-c | https://medium.com/c | canonical=ok | publishedAt=2026-12-04T11:30:00Z | topics=AI,Testing",
  );

  const updated = appendEntryToSection("# Log\n\n## Medium\n- old\n\n## 方格子（vocus）\n- v\n", "medium", entry);
  assert.ok(updated.indexOf(entry) < updated.indexOf("## 方格子（vocus）"));

  const cleanedQueue = removeSlugFromQueue("- 2026-12-04 | post-c | draft\n- 2026-12-04 | post-d | draft\n", "post-c");
  assert.doesNotMatch(cleanedQueue, /post-c/);
  assert.match(cleanedQueue, /post-d/);
});
