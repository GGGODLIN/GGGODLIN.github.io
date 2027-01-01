import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  extractDigestMeta,
  injectDailyNav,
  publicDigestDate,
  redactDigestHtml,
} from "../src/data/daily-digest.ts";

test("only digests from the first public date onward are published", () => {
  assert.equal(publicDigestDate("digest-2026-11-22.html"), null);
  assert.equal(publicDigestDate("digest-2026-11-23.html"), "2026-11-23");
  assert.equal(publicDigestDate("digest-2026-12-13.html"), "2026-12-13");
  assert.equal(publicDigestDate("2026-12-13.md"), null);
  assert.equal(publicDigestDate("digest-2026-12-13.html.bak"), null);
});

test("redaction replaces note links, memory file names, and home paths but keeps inline JS arrays", () => {
  const html = [
    "<p>對照 <code>[[llm-model-landscape]]</code> 與 project_acme_worker_dispatch_2026_09_10.md</p>",
    "<p>/Users/someone/code/social-info/reports/2026-05-20.md</p>",
    "<p>~/.claude/projects/-Users-someone-Desktop-projects/memory</p>",
    "<script>for (const [d, l] of [[-1, '← 前一日'], [1, '後一日 →']]) {}</script>",
    "<p>user_id 欄位</p>",
  ].join("");
  const out = redactDigestHtml(html);
  assert.doesNotMatch(out, /llm-model-landscape|acme|someone/);
  assert.match(out, /個人筆記/);
  assert.match(out, /~\/code\/social-info/);
  assert.match(out, /-Users-me-Desktop/);
  assert.match(out, /\[\[-1, '← 前一日'\]/);
  assert.match(out, /user_id/);
});

test("metadata prefers 今日判讀 highlights and falls back to numbered themes", () => {
  const withJudgement = [
    "<h2>🟣 Anthropic / Claude 動態 <span class=\"tag\">固定段</span></h2>",
    "<h2>1. 模型發布 &amp; 社群分歧 <span class=\"tag\">19 key URLs</span></h2>",
    "<h2>2. 資安攻防 <span class=\"tag\">21 key URLs</span></h2>",
    "<h2>研究選題雷達</h2>",
    "<p>1,527 則訊號從 105 個活躍來源彙整。<strong>今日判讀：</strong><strong>OpenAI 發布新模型</strong>，細節；<strong>學者連署</strong>，細節。</p>",
    "<p><strong>不屬於判讀</strong></p>",
  ].join("");
  const meta = extractDigestMeta(withJudgement, "2026-12-13");
  assert.equal(meta.weekday, "日");
  assert.equal(meta.headline, "OpenAI 發布新模型");
  assert.deepEqual(meta.highlights, ["OpenAI 發布新模型", "學者連署"]);
  assert.deepEqual(meta.themes, ["模型發布 & 社群分歧", "資安攻防"]);
  assert.equal(meta.signals, 1527);

  const themesOnly = extractDigestMeta("<h2>1. Agent 工程 <span class=\"tag\">9 個 key URL</span></h2>", "2026-12-09");
  assert.equal(themesOnly.headline, "Agent 工程");
  assert.deepEqual(themesOnly.highlights, []);
  assert.equal(themesOnly.signals, null);
});

test("daily nav bar is inserted right after <body> with list and neighbour links", () => {
  const out = injectDailyNav("<html><body class=\"x\"><h1>t</h1></body></html>", {
    prev: "2026-12-12",
    next: null,
  });
  assert.match(out, /<body class="x"><nav aria-label="每日話題導覽"/);
  assert.match(out, /href="\/daily\/"/);
  assert.match(out, /href="\/daily\/digest-2026-12-12\.html"/);
  assert.doesNotMatch(out, /後一期/);
});

test("deploy workflow pulls digests from the public radar repo and requires them", () => {
  const workflow = readFileSync(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");
  assert.match(workflow, /repository:\s*GGGODLIN\/daily-topic-radar/);
  assert.match(workflow, /DIGEST_REQUIRED:\s*"1"/);
  assert.match(workflow, /schedule:/);
});

test("every issue uses the street layout and falls back to the original when it breaks", () => {
  const root = mkdtempSync(join(tmpdir(), "daily-"));
  const reports = join(root, "src", "reports");
  const tool = join(root, "src", "tools", "digest-street");
  const page = (date: string) => `<html><body><h2>1. 主題 ${date}</h2><p>/Users/someone/x</p></body></html>`;
  const sync = () => {
    const run = spawnSync(process.execPath, ["--experimental-strip-types", resolve("scripts/sync-daily-digests.ts")], {
      cwd: root,
      env: { ...process.env, DIGEST_SOURCE: reports, DIGEST_REQUIRED: "1" },
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    return ["2027-01-01", "2027-01-02"].map((date) => readFileSync(join(root, "public", "daily", `digest-${date}.html`), "utf8"));
  };
  const writeTool = (body: string, problems = "[]") => {
    mkdirSync(join(tool, "lib"), { recursive: true });
    writeFileSync(join(tool, "transform.mjs"), `export const transform = (html) => { ${body} };`);
    writeFileSync(join(tool, "lib", "compare.mjs"), `export const compare = () => ({ problems: ${problems} });`);
  };
  try {
    mkdirSync(reports, { recursive: true });
    for (const date of ["2027-01-01", "2027-01-02"]) writeFileSync(join(reports, `digest-${date}.html`), page(date));
    const [oldPlain, newPlain] = sync();
    assert.match(newPlain, /主題 2027-01-02/);

    writeTool('return html.replace("<body>", "<body><b>street</b>")');
    const [oldStreet, newStreet] = sync();
    assert.notEqual(oldStreet, oldPlain);
    assert.match(oldStreet, /<b>street<\/b>/);
    assert.match(newStreet, /<body><nav[\s\S]*<b>street<\/b>/);
    assert.doesNotMatch(newStreet, /someone/);
    assert.match(readFileSync(join(root, "public", "daily", "index.json"), "utf8"), /主題 2027-01-02/);

    writeTool('throw new Error("broken")');
    assert.equal(sync()[1], newPlain);
    writeTool("return html", '["lost text"]');
    assert.equal(sync()[1], newPlain);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
