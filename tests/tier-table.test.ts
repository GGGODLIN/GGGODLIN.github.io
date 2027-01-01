import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { buildScoreboard } from "../src/data/tier-compare.ts";
import data from "../src/data/tier-table.json" with { type: "json" };
import insights from "../src/data/tier-insights.json" with { type: "json" };

const page = readFileSync(new URL("../src/pages/tier.astro", import.meta.url), "utf8");
const styles = () => readFileSync(new URL("../src/styles/tier.css", import.meta.url), "utf8");

test("all models take the same nine papers; net scores retain negative runs and approved tiers", () => {
  const { ranking, topics, total } = buildScoreboard(data);
  assert.equal(total, 177);
  assert.equal(new Set(topics.map((p) => p.name)).size, 9);
  assert.equal(new Set(ranking.map((m) => m.name)).size, 24);
  assert.deepEqual(ranking.map((m) => m.net), [103, 100, 98, 93, 87, 79, 75, 74, 72, 65, 64, 50, 49, 45, 45, 44, 38, 31, 31, 29, 23, 19, 10, 7]);
  assert.equal(ranking.map((m) => m.tier).join(""), "SSSSSAAAAAABBBBBCCCCCDDD");
  // 分級看淨題落在哪一段，頁面說明寫的是同一組門檻。
  const tierOf = (net: number) => (net >= 80 ? "S" : net >= 55 ? "A" : net >= 40 ? "B" : net >= 20 ? "C" : "D");
  for (const m of ranking) assert.equal(m.tier, tierOf(m.net), m.name);
  assert.match(page, /80 題以上是 S，55 題以上是 A，40 題以上是 B，20 題以上是 C，其餘是 D/);
  assert.deepEqual(ranking.filter((m) => m.tier === "B").map((m) => m.name), ["Kimi K3.2 Flash", "Kimi K3.1 Pro", "Sol 6.2", "Ergo 1.0", "Terra 6.1"]);
  assert.deepEqual(ranking.filter((m) => m.tier === "D").map((m) => m.name), ["GLM 5.4", "Luna 6", "Hy4.1 flash"]);
  // 淨題相同時，命中多的排前面。
  assert.deepEqual(ranking.slice(13, 15).map((m) => [m.name, m.hits]), [["Sol 6.2", 78], ["Ergo 1.0", 58]]);
  assert.deepEqual(ranking.slice(17, 19).map((m) => [m.name, m.hits]), [["MiniMax M3.1", 40], ["MiMo V2.6 Pro", 34]]);
  const byName = (name: string) => ranking.find((m) => m.name === name)!;
  const sonnet = byName("Sonnet 5.5");
  assert.deepEqual(sonnet.runs.map((r) => r.hits.length), [16, 7, 7, 10, 3, 7, 4, 7, 3]);
  assert.deepEqual([sonnet.regressions, sonnet.lines, sonnet.unique], [0, 671, 0]);
  for (const [name, hits, regressions, lines] of [["Opus 5.6", [28, 17, 12, 19, 5, 9, 5, 9, 4], 5, 2463], ["Sonnet 5.6", [22, 8, 10, 15, 5, 7, 4, 10, 4], 6, 1764]] as const) {
    const model = byName(name);
    assert.deepEqual(model.runs.map((r) => r.hits.length), hits);
    assert.deepEqual([model.regressions, model.lines, model.unique], [regressions, lines, 0]);
  }
  const kimi = byName("Kimi K3.1 Pro");
  assert.deepEqual(kimi.runs.map((r) => r.hits.length), [2, 10, 8, 8, 5, 6, 4, 8, 5]);
  assert.deepEqual([kimi.regressions, kimi.lines, kimi.unique, kimi.time], [7, 2245, 0, "未列"]);
  const flash = byName("Kimi K3.2 Flash");
  assert.deepEqual(flash.runs.map((r) => r.hits.length), [9, 10, 11, 10, 0, 8, 5, 8, 5]);
  assert.deepEqual(flash.runs.map((r) => r.regressions), [10, 0, 2, 0, 0, 2, 0, 0, 2]);
  assert.deepEqual([flash.lines, flash.unique, flash.time], [4716, 0, "14h 33m"]);
  const ergo = byName("Ergo 1.0");
  assert.deepEqual(ergo.runs.map((r) => r.hits.length), [4, 10, 10, 12, 3, 5, 3, 7, 4]);
  assert.deepEqual(ergo.runs.map((r) => r.regressions), [0, 1, 1, 2, 4, 5, 0, 0, 0]);
  assert.deepEqual([ergo.lines, ergo.unique, ergo.time], [3115, 0, "未列"]);
  const glm = byName("GLM 5.4");
  assert.deepEqual(glm.runs.map((r) => r.hits.length), [2, 0, 4, 10, 0, 2, 1, 1, 4]);
  assert.deepEqual([glm.regressions, glm.lines, glm.unique, glm.time], [5, 667, 0, "未列"]);
  const hy = byName("Hy4.1 flash");
  assert.deepEqual(hy.runs.map((r) => r.hits.length), [2, 1, 0, 1, 3, 2, 1, 3, 1]);
  assert.deepEqual([hy.regressions, hy.lines, hy.unique, hy.time], [7, 1017, 1, "2h 45m"]);
  // 商務規則卷整包編譯失敗：命中記 0，編譯失敗算 1 項回歸錯誤。
  for (const name of ["GLM 5.4", "Luna 6"]) {
    const run = byName(name).runs.find((r) => r.paper === "商務規則")!;
    assert.deepEqual([run.hits.length, run.regressions], [0, 1], name);
  }
  assert.deepEqual(["Helium", "Haiku 5.5", "MiMo V2.6 Pro", "Luna 6"].map((n) => byName(n).unique), [0, 0, 0, 0]);
  for (const m of ranking) {
    assert.deepEqual(m.runs.map((r) => r.paper), topics.map((p) => p.name));
    assert.ok(m.review && m.example && m.review !== m.example);
    assert.equal(new URL(m.rateSource).protocol, "https:");
    assert.ok(m.runs.every((r) => Number.isInteger(r.regressions) && r.regressions >= 0));
    assert.equal(m.net, m.runs.reduce((sum, r) => sum + r.hits.length - r.regressions, 0));
  }
  assert.equal(ranking.reduce((sum, m) => sum + m.hits, 0), 1577);
  assert.equal(ranking.reduce((sum, m) => sum + m.regressions, 0), 246);
  assert.equal(ranking.reduce((sum, m) => sum + m.unique, 0), 9);
  assert.equal(topics.reduce((sum, p) => sum + p.missed, 0), 35);
  // 頁面說明裡寫死的兩個數字。
  assert.equal(ranking.reduce((sum, m) => sum + m.compound, 0), 70);
  assert.match(page, /這批 246 項回歸錯誤裡有 70 項來自跨步驟測試/);
  assert.equal(ranking.filter((m) => m.tier === "S").length, 5);
  assert.match(page, />五款 S 級<\/button>/);
});

test("each cross-model story has its own anchor and accompanying evidence", () => {
  assert.deepEqual(insights.map((s) => s.id), [
    "family", "effort", "astra-effort", "marginal", "ceiling-floor", "deepseek-distinct",
    "request-routing", "blind-spots", "regressions", "costs",
  ]);
  assert.equal(new Set(insights.map((s) => s.id)).size, insights.length);
  for (const s of insights) {
    assert.ok(s.title && s.paragraphs.length && s.caption);
    assert.ok(s.paragraphs.every((p) => p.split("**").length % 2 === 1));
    assert.ok(s.rows.length ? s.headers.length > 0 : s.entries.length > 0);
    for (const row of s.rows) assert.equal(row.length, s.headers.length, s.id);
  }
});

test("every model lists the tool, reasoning effort and runtime it answered with", () => {
  const { ranking } = buildScoreboard(data);
  const vendorTool = { Claude: "Claude Code", GPT: "Codex CLI", Gemini: "Antigravity CLI" };
  for (const m of ranking) {
    const family = Object.keys(vendorTool).find((v) => m.display.startsWith(v));
    assert.equal(m.setup.tool, family ? vendorTool[family as keyof typeof vendorTool] : "Claude Code", m.name);
    assert.match(m.setup.effort, /^(high|xhigh|max)/, m.name);
    assert.equal(m.setup.runtime, m.setup.tool === "Antigravity CLI" ? "macOS 沙盒" : "Linux 容器", m.name);
  }
  const profile = readFileSync(new URL("../src/components/TierProfile.astro", import.meta.url), "utf8");
  assert.match(profile, /作答設定：\{score\.tool\}[\s\S]*score\.effort[\s\S]*model\.setup\.runtime/);
  assert.match(page, /<strong>作答設定<\/strong>[^<]*不開子代理[^<]*斷網的容器/);
  assert.doesNotMatch(page, /工具與推理設定不盡相同/);
});

test("effort variants keep the ranking on the default effort and match the effort story", () => {
  const { ranking } = buildScoreboard(data);
  for (const m of ranking) {
    const main = m.variants.filter((v) => v.main);
    assert.equal(main.length, 1, m.name);
    assert.deepEqual([main[0].effort, main[0].net, main[0].unique], [m.setup.effort, m.net, m.unique], m.name);
  }
  const variantsOf = (name: string) => ranking.find((m) => m.name === name)!.variants;
  const solvedBy = (name: string) => variantsOf(name).map((v) => new Set(v.runs.flatMap((r) => r.hits.map((id) => `${r.paper}:${id}`))));
  const variants = variantsOf("Opus 5.6");
  const sonnet = variantsOf("Sonnet 5.6");
  for (const list of [variants, sonnet]) assert.deepEqual(list.map((v) => v.effort), ["low", "medium", "high", "xhigh", "max"]);
  assert.deepEqual(variants.map((v) => v.net), [93, 93, 97, 103, 109]);
  assert.deepEqual(sonnet.map((v) => v.net), [43, 58, 74, 79, 95]);
  const story = insights.find((s) => s.id === "effort")!;
  assert.deepEqual(story.rows, variants.map((v, i) =>
    [v.effort, v.net, v.price.replace("US$", ""), sonnet[i].net, sonnet[i].price.replace("US$", "")].map(String)));

  const solved = solvedBy("Opus 5.6");
  const [low, , , xhigh, max] = solved;
  const shared = (a: Set<string>, b: Set<string>) => [...a].filter((id) => b.has(id)).length;
  assert.deepEqual([low.size, shared(low, max), max.size - shared(low, max)], [98, 96, 19]);
  assert.deepEqual([variants[4].gained, variants[4].lost], [max.size - shared(xhigh, max), xhigh.size - shared(xhigh, max)]);
  assert.equal([...low].filter((id) => solved.every((s) => s.has(id))).length, 80);
  assert.deepEqual([sonnet[0], sonnet[4]].map((v) => v.runs[0].hits.length), [1, 30]);
});

test("Fable's three efforts agree with the hard-question and routing comparisons", () => {
  const { ranking } = buildScoreboard(data);
  const byName = (name: string) => ranking.find((m) => m.name === name)!;
  const solved = (v: { runs: { paper: string; hits: number[] }[] }) => new Set(v.runs.flatMap((r) => r.hits.map((id) => `${r.paper}:${id}`)));
  const { variants } = byName("Fable 5.2");
  assert.deepEqual(variants.map((v) => v.runs.find((r) => r.paper === "請求分流")!.hits.length), [3, 3, 3]);
  const story = insights.find((s) => s.id === "request-routing")!;
  const scores = [variants[1], byName("Carbon").variants[0], variants[2], byName("Opus 5.6").variants[4]];
  assert.deepEqual(story.rows, scores.map((v, i) => {
    const paper = v.runs.find((r) => r.paper === "請求分流")!;
    const net = paper.hits.length - paper.regressions;
    return [`${["Fable", "Carbon", "Fable", "Opus 5.6"][i]} ${v.effort}`, v.net - net, net, v.net].map(String);
  }));
  const [medium, xhigh, max] = variants.map(solved);
  assert.equal(max.size - xhigh.size, 12);
  assert.deepEqual([ranking[0].name, ranking[0].net, ranking[2].name], ["Opus 5.6", 103, "Fable 5.2"]);

  const owners = new Map<string, number>();
  for (const m of ranking) for (const id of solved(m)) owners.set(id, (owners.get(id) ?? 0) + 1);
  const hard = [...owners].filter(([, n]) => n <= 3).map(([id]) => id);
  assert.deepEqual([hard.length, ...[medium, xhigh, max].map((s) => hard.filter((id) => s.has(id)).length)], [24, 0, 1, 11]);
  const elsewhere = new Set(ranking.flatMap((m) => m.variants.filter((v) => !(m.name === "Fable 5.2" && v.effort === "max")).flatMap((v) => [...solved(v)])));
  assert.deepEqual([...max].filter((id) => !elsewhere.has(id)).map((id) => id.split(":")[0]), ["協作工具"]);

  const opus = byName("Opus 5.6").variants;
  const opusMax = opus.find((v) => v.effort === "max")!;
  assert.deepEqual([opusMax.net, opusMax.price, opus[0].net, opus[0].price], [109, "US$367.27", 93, "US$43.90"]);
  const theirs = solved(opusMax);
  const both = [...max].filter((id) => theirs.has(id)).length;
  assert.deepEqual([both, max.size - both, theirs.size - both], [105, 8, 10]);
});

test("the Astra and Fable effort story matches the effort data", () => {
  const { ranking } = buildScoreboard(data);
  const solved = (v: { runs: { paper: string; hits: number[] }[] }) => new Set(v.runs.flatMap((r) => r.hits.map((id) => `${r.paper}:${id}`)));
  const [all, fable] = ["Astra 6.3", "Fable 5.2"].map((name) => ranking.find((m) => m.name === name)!.variants);
  assert.deepEqual(all.map((v) => v.effort), ["low", "medium", "high", "xhigh", "max"]);
  assert.deepEqual(fable.map((v) => v.effort), ["medium", "xhigh", "max"]);
  const astra = all.filter((v) => fable.some((f) => f.effort === v.effort));
  const usd = (price: string) => price.replace("US$", "");
  const story = insights.find((s) => s.id === "astra-effort")!;
  assert.deepEqual(story.rows, all.map((v) => {
    const other = fable.find((f) => f.effort === v.effort);
    return [v.effort, v.net, usd(v.price), other?.net ?? "—", other ? usd(other.price) : "—"].map(String);
  }));
  assert.deepEqual(all.map((v) => [v.hits, v.regressions]), [[76, 21], [92, 17], [109, 23], [110, 23], [113, 27]]);
  assert.deepEqual([fable[0].hits, fable[2].hits, fable[2].regressions], [65, 113, 5]);

  const [quick, , deep] = astra.map(solved);
  const [, , theirs] = fable.map(solved);
  const both = [...deep].filter((id) => theirs.has(id)).length;
  assert.deepEqual([both, deep.size - both, theirs.size - both], [97, 16, 16]);
  const owners = new Map<string, number>();
  for (const m of ranking) for (const id of solved(m)) owners.set(id, (owners.get(id) ?? 0) + 1);
  const hard = [...owners].filter(([, n]) => n <= 3).map(([id]) => id);
  assert.deepEqual([hard.length, ...[quick, theirs].map((s) => hard.filter((id) => s.has(id)).length)], [24, 8, 11]);
  assert.deepEqual(all.map((v) => v.runs.find((r) => r.paper === "資源排隊")!.regressions), [16, 13, 10, 4, 10]);
});

test("Sol and Luna reviews use net results including regressions across efforts", () => {
  const { ranking } = buildScoreboard(data);
  const [astra, sol, luna] = ["Astra 6.3", "Sol 6.2", "Luna 6"].map((name) => ranking.find((m) => m.name === name)!.variants);
  assert.deepEqual(sol.map((v) => [v.hits, v.regressions]), [[65, 34], [71, 29], [80, 22], [78, 33], [93, 42]]);
  assert.deepEqual(luna.map((v) => [v.hits, v.regressions]), [[5, 4], [11, 3], [15, 7], [33, 25], [31, 21]]);
  const on = (v: (typeof sol)[number], paper: string) => v.runs.find((r) => r.paper === paper)!;
  const queue = sol.map((v) => on(v, "資源排隊"));
  assert.deepEqual(queue.map((r) => r.regressions), [20, 12, 9, 22, 25]);
  assert.ok(queue.every((r) => r.regressions > r.hits.length));
  assert.deepEqual(sol.map((v, i) => v.net - queue[i].hits.length + queue[i].regressions), [45, 47, 60, 57, 67]);
  // 商務規則卷：Luna 五份都編譯不過，記 0 題、1 項回歸；另外兩款每檔都有命中。
  assert.ok(luna.every((v) => on(v, "商務規則").hits.length === 0 && on(v, "商務規則").regressions === 1));
  assert.ok([...sol, ...astra].every((v) => on(v, "商務規則").hits.length > 0));
});

test("the Terra review compares additional hits and regressions at max", () => {
  const { ranking } = buildScoreboard(data);
  const variantsOf = (name: string) => ranking.find((m) => m.name === name)!.variants;
  const terra = variantsOf("Terra 6.1");
  const medium = terra.find((v) => v.effort === "medium")!;
  const max = terra.find((v) => v.effort === "max")!;
  assert.deepEqual([max.hits - medium.hits, max.regressions - medium.regressions], [27, 21]);
  assert.deepEqual(terra.map((v) => v.time), ["18m", "22m", "25m", "37m", "4h 09m"]);
  const on = (effort: string, paper: string) => terra.find((v) => v.effort === effort)!.runs.find((r) => r.paper === paper)!;
  assert.deepEqual([on("xhigh", "資源排隊").regressions, on("max", "資源排隊").regressions], [16, 18]);
  assert.deepEqual([on("high", "後端").hits.length, on("high", "後端").regressions], [0, 12]);
  const sol = variantsOf("Sol 6.2").find((v) => v.effort === "high")!;
  assert.deepEqual([sol.net, sol.time, sol.price], [58, "2h 18m", "US$16.06"]);
});

test("stories that count hard and easy bugs or matching answers follow the board", () => {
  const { ranking } = buildScoreboard(data);
  const solved = (m: { runs: { paper: string; hits: number[] }[] }) => new Set(m.runs.flatMap((r) => r.hits.map((id) => `${r.paper}:${id}`)));
  const owners = new Map<string, number>();
  for (const m of ranking) for (const id of solved(m)) owners.set(id, (owners.get(id) ?? 0) + 1);
  const hard = [...owners].filter(([, n]) => n <= 3).map(([id]) => id);
  const easy = [...owners].filter(([, n]) => n >= 21).map(([id]) => id);
  const story = insights.find((s) => s.id === "ceiling-floor")!;
  assert.deepEqual(story.headers, ["模型", "送分題", "一般題", "難題"]);
  assert.deepEqual([easy.length, owners.size - easy.length - hard.length, hard.length], [22, 96, 24]);
  for (const [name, ...counts] of story.rows) {
    const own = solved(ranking.find((m) => m.name === name || m.name.startsWith(`${name} `))!);
    const basic = easy.filter((id) => own.has(id)).length;
    const rare = hard.filter((id) => own.has(id)).length;
    assert.deepEqual(counts, [basic, own.size - basic - rare, rare].map(String), name);
  }

  const pairs = ranking.flatMap((a, i) => ranking.slice(i + 1).flatMap((b) => a.runs.map((r, k) => [r, b.runs[k]])))
    .filter(([a, b]) => a.hits.length === b.hits.length && a.lines !== b.lines)
    .map(([a, b]) => Math.sign(a.regressions - b.regressions) * Math.sign(a.lines - b.lines));
  const count = (sign: number) => pairs.filter((s) => s === sign).length;
  assert.deepEqual([pairs.length, count(1), count(0), count(-1)], [238, 110, 107, 21]);
  assert.match(insights.find((s) => s.id === "regressions")!.paragraphs[2], /238 對.*110 對.*107 對.*21 對/);
});

test("tables that repeat board numbers stay in step with the board", () => {
  const { ranking } = buildScoreboard(data);
  const byName = (name: string) => ranking.find((m) => m.name === name)!;
  const rowsOf = (id: string) => insights.find((s) => s.id === id)!.rows;
  assert.deepEqual(rowsOf("regressions"), ["Kimi K3.1 Pro", "Sol 6.2"].map(byName).map((m) => {
    const counts = m.runs.map((r) => r.regressions);
    return [m.name.replace(" 6.2", ""), counts.filter((n) => n > 0).length, m.regressions, Math.max(...counts)].map(String);
  }));
  // PR Review 頁引用了這個榜的淨題和名次。
  const review = readFileSync(new URL("../src/pages/tier/pr-review.astro", import.meta.url), "utf8");
  assert.deepEqual([ranking[0], ranking[4]].map((m) => [m.name, m.net]), [["Opus 5.6", 103], ["Astra 6.3", 87]]);
  assert.match(review, /Opus 5\.6 扣掉回歸錯誤後還有 103 題，排第一，Astra 6\.3 是 87 題，排第五/);
  const usd = (price: string) => price.replace("US$", "");
  assert.deepEqual(rowsOf("costs"), ["Opus 5.5", "DeepSeek 1214", "Opus 5.6", "Fable 5.2"].map(byName).map((m) =>
    [m.name.replace(" 1214", ""), m.lines.toLocaleString("en-US"), m.time, usd(m.price)]));
});

test("family, DeepSeek and saturation compare distinct hits, not net scores", () => {
  const { ranking, total } = buildScoreboard(data);
  const solved = (m: { runs: { paper: string; hits: number[] }[] }) =>
    new Set(m.runs.flatMap((r) => r.hits.map((id) => `${r.paper}:${id}`)));
  const rowsOf = (id: string) => insights.find((s) => s.id === id)!.rows;
  assert.deepEqual(rowsOf("family"), ["Claude", "Gemini", "GPT"].map((family) => {
    const group = ranking.filter((m) => m.display.startsWith(family));
    const hits = new Set(group.flatMap((m) => [...solved(m)])).size;
    return [family, group[0].hits, hits, hits - group[0].hits].map(String);
  }));
  const answers = new Map(ranking.map((m) => [m.name, solved(m)]));
  for (const [name, peer, fraction] of rowsOf("deepseek-distinct")) {
    const key = name === "DeepSeek" ? "DeepSeek 1214" : name;
    const own = answers.get(key)!;
    const common = (other: string) => [...own].filter((id) => answers.get(other)!.has(id)).length;
    assert.notEqual(key, peer);
    assert.equal(common(peer), Math.max(...[...answers.keys()].filter((n) => n !== key).map(common)));
    assert.equal(fraction, `${common(peer)} / ${own.size}`);
  }
  const variants = ranking.flatMap((m) => m.variants);
  const best = Math.max(...variants.map((v) => v.hits));
  const union = new Set(variants.flatMap((v) => [...solved(v)])).size;
  const parts = insights.find((s) => s.id === "blind-spots")!.entries.map(([label]) => parseInt(label, 10));
  assert.deepEqual(parts, [best, union - best, total - union]);
});

test("one effort picker drives the ranking row and the model details with native radios", () => {
  const picker = readFileSync(new URL("../src/components/EffortPicker.astro", import.meta.url), "utf8");
  const profile = readFileSync(new URL("../src/components/TierProfile.astro", import.meta.url), "utf8");
  const script = readFileSync(new URL("../src/scripts/tier.js", import.meta.url), "utf8");
  assert.match(picker, /type="radio"[\s\S]*aria-label=\{`\$\{v\.effort\}，淨題/);
  assert.match(page, /popover="auto">\s*<EffortPicker model=\{m\} place="row" \/>/);
  assert.match(profile, /<EffortPicker model=\{model\} place="profile" \/>/);
  assert.match(script, /data-effort-picker="\$\{id\}"\] input/);
});

test("harness results stay out of the ranking and the effort ladder", () => {
  const { ranking, comparePatterns } = buildScoreboard(data);
  const tested = ranking.filter((m) => m.harnesses.length > 0);
  assert.deepEqual(tested.map((m) => m.name), ["Astra 6.3", "Sol 6.2"]);
  const [astra, sol] = tested.map((m) => m.harnesses.map((v) => [v.key, v.harness, v.effort, v.hits, v.regressions, v.net]));
  assert.deepEqual(astra, [
    ["xhigh", "Codex", "xhigh", 110, 23, 87], ["Claude Code", "Claude Code", "xhigh", 106, 25, 81], ["pi", "pi", "xhigh", 107, 27, 80],
  ]);
  assert.deepEqual(sol, [
    ["xhigh", "Codex", "xhigh", 78, 33, 45], ["Claude Code", "Claude Code", "xhigh", 75, 43, 32], ["pi", "pi", "xhigh", 86, 42, 44],
  ]);
  for (const m of tested) {
    assert.equal(m.harnesses[0], m.variants.find((v) => v.main));
    assert.equal(m.variants.length, 5);
    assert.ok(m.variants.every((v) => v.harness === "Codex"));
  }
  const slots = ranking.flatMap((m) => [...m.variants, ...m.harnesses.slice(1)]).map((v) => v.slot);
  assert.equal(new Set(slots).size, slots.length);
  const counted = (slot: number) => comparePatterns.reduce((sum, [owners, n]) => sum + ((BigInt(owners) >> BigInt(slot)) & 1n ? n : 0), 0);
  for (const v of tested.flatMap((m) => m.harnesses)) assert.equal(counted(v.slot), v.hits);
  assert.match(page, /popover="auto">\s*<HarnessPicker model=\{m\} place="row" \/>/);
});

test("retests stay out of the ranking and compare against the same effort", () => {
  const { ranking, comparePatterns } = buildScoreboard(data);
  const tested = ranking.filter((m) => m.retests.length > 0);
  assert.deepEqual(tested.map((m) => [m.name, m.net, m.variants.length]), [["Astra 6.3", 87, 5]]);
  const { retests, variants, harnesses } = tested[0];
  assert.deepEqual(retests.map((v) => [v.key, v.before.net, v.hits, v.regressions, v.net]), [
    ["retest-low", 55, 87, 7, 80], ["retest-medium", 75, 97, 18, 79], ["retest-high", 86, 112, 31, 81], ["retest-xhigh", 87, 107, 32, 75], ["retest-max", 86, 111, 26, 85],
  ]);
  for (const v of retests) assert.equal(v.hits - v.before.hits, v.gained - v.lost);
  const slots = [...variants, ...harnesses.slice(1), ...retests].map((v) => v.slot);
  assert.equal(new Set(slots).size, slots.length);
  const counted = (slot: number) => comparePatterns.reduce((sum, [owners, n]) => sum + ((BigInt(owners) >> BigInt(slot)) & 1n ? n : 0), 0);
  for (const v of retests) assert.equal(counted(v.slot), v.hits);
});

// 題目與環境取自私有工作專案，公開資料檔不能帶回這些字
test("tier data stays free of private project identifiers", () => {
  const raw = JSON.stringify([data, insights]).replace("https://docs.devin.ai/desktop/models", "");
  for (const word of ["Calyx", "watchdogs", "hv-clone", "akocommerce", "網友", "Devin", "M4"]) {
    assert.equal(raw.toLowerCase().includes(word.toLowerCase()), false, word);
  }
  assert.doesNotMatch(raw, /#\d{3,}|bh\d{2}-|\/Users\/|\/private\//i);
});

test("narrow laptop reviews wrap under scores, mobile reviews span the full card", () => {
  const css = styles();
  assert.match(css, /@media \(min-width: 769px\) and \(max-width: 1179px\)[\s\S]*\.cols-total \.cell-note\s*\{[^}]*grid-column:\s*2 \/ -1;/);
  assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cell-note\s*\{[^}]*grid-column:\s*1 \/ -1;/);
  assert.match(css, /@media print\s*\{[\s\S]*break-inside:\s*avoid;/);
});

test("mobile syllabus cards let the work context span the full card instead of the 920px column width", () => {
  const css = styles();
  assert.match(
    css,
    /@media \(max-width: 768px\)[\s\S]*\.tier-wide \.syllabus tr > :nth-child\(3\)\s*\{[^}]*grid-column:\s*1\/-1;[^}]*width:\s*auto;/,
  );
});

test("model names and their bracketed notes stay together when narrow columns wrap", () => {
  assert.match(page, /<span class="name-keep">\{part\}<\/span>/);
  assert.match(page, /<span class="name-keep">\{name\}\{i === topic\.leaders\.length - 1 && `（\$\{topic\.best\}）`\}<\/span>/);
  assert.match(styles(), /\.tier-wide \.name-keep\s*\{[^}]*white-space:\s*nowrap;/);
});

test("team summary and best-lineup lists wrap only between names, never inside one", () => {
  const script = readFileSync(new URL("../src/scripts/tier.js", import.meta.url), "utf8");
  assert.match(script, /function keepTogether\(items\)[\s\S]*part\.className = "name-keep";/);
  assert.match(script, /own\.append\("：", keepTogether\(unique\), "。"\);/);
  assert.match(script, /lineup\.append\(keepTogether\(labels\.filter\(\(_, i\) => group\.mask & bits\[i\]\)\), ties\);/);
});

test("only empty info icons use negative margins, not inline words in reviews", () => {
  const css = styles();
  const iconMargins = /\.tier-wide :is\(\[data-term\], #team-summary\) \.term-info:empty,\s*\.compare-drawer \.compare-hint \.term-info:empty\s*\{[^}]*margin-inline:\s*-2px -4px;/;
  assert.ok(iconMargins.test(css), "inline words must not overlap the following character");
  assert.match(css, /\.cell-note \[data-term\] \.term-info\s*\{[^}]*margin:\s*0;/);
});

test("table row names and narrow table headers use a dotted underline instead of a separate info icon", () => {
  const css = styles();
  assert.match(css, /:is\(\.tier-wide, \.compare-drawer\) \.compare-table tbody th > \.term-info::before\s*\{[^}]*content:\s*none;/);
  assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.tier-wide \.profile \.paper-table thead th > \.term-info::before\s*\{[^}]*content:\s*none;/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*\.tier-wide \.evidence \.compare-table thead th > \.term-info::before\s*\{[^}]*content:\s*none;/);
  assert.doesNotMatch(css, /\.paper-table tbody th \.term-info\s*\{\s*display:\s*none;/);
});

test("keyboard focus on an underlined row name outlines the whole cell, not the zero-width button", () => {
  const css = styles();
  assert.match(css, /:is\(\.tier-wide, \.compare-drawer\) \.compare-table tbody th:has\(> \.term-info:focus-visible\)\s*\{[^}]*outline:\s*2px solid/);
  assert.match(css, /:is\(\.tier-wide, \.compare-drawer\) \.compare-table tbody th > \.term-info:focus-visible\s*\{\s*outline:\s*none;/);
  assert.doesNotMatch(css, /\.compare-table th:has\(> \.term-info:is\(:hover, \.info-open\)\)/);
});

test("dark mode renders native checkboxes, selects and scrollbars dark inside the tier page", () => {
  assert.match(styles(), /\[data-mode="dark"\] \.tier-wide,\s*\[data-mode="dark"\] \.compare-drawer\s*\{[^}]*color-scheme:\s*dark;/);
});

test("the best-lineup disclosure uses the same bordered toggle as the other two", () => {
  assert.match(
    page,
    /<details class="reading-guide" id="best">\s*<summary><span>[^<]+<\/span><span class="guide-toggle" aria-hidden="true"><\/span><\/summary>/,
  );
  assert.doesNotMatch(styles(), /#best summary\s*\{/);
});

test("model profile keeps the paper table header pinned under the title bar while scrolling", () => {
  const css = styles();
  const script = readFileSync(new URL("../src/scripts/tier.js", import.meta.url), "utf8");
  assert.match(css, /\.tier-wide \.profile \.paper-table thead th\s*\{[^}]*position:\s*sticky;[^}]*top:\s*var\(--profile-head, 0px\);/);
  // 外框一旦自己橫向捲動，表頭只會黏在外框裡。
  assert.doesNotMatch(css, /\.paper-scroll\s*\{[^}]*overflow/);
  assert.match(script, /new ResizeObserver[\s\S]*--profile-head[\s\S]*headSize\.observe\(profile\.querySelector\("\.compare-head"\)\)/);
});

test("on wide screens the site header's left edge lines up with the wide tier content", () => {
  const breakout = "max(calc(50% - 660px), calc(50% - 50vw + 24px))";
  assert.ok(styles().includes(`margin-inline: ${breakout};`));
  const pageStyle = page.slice(page.indexOf("<style>"));
  assert.match(pageStyle, /@media \(min-width: 769px\)\s*\{\s*\.site-header\s*\{\s*margin-inline:\s*max\(calc\(50% - 660px\), calc\(50% - 50vw \+ 24px\)\);/);
  assert.match(pageStyle, /\.header-row\s*\{\s*max-width:\s*var\(--content-width\);/);
});

test("a profile table too wide for its frame scrolls on its own instead of the whole dialog", () => {
  const script = readFileSync(new URL("../src/scripts/tier.js", import.meta.url), "utf8");
  assert.match(styles(), /\.tier-wide \.profile \.paper-scroll\.is-wide\s*\{\s*overflow-x:\s*auto;/);
  assert.match(script, /wrap\.classList\.toggle\("is-wide", wrap\.firstElementChild\.offsetWidth > wrap\.clientWidth\);/);
  assert.match(script, /for \(const table of profile\.querySelectorAll\("\.paper-table"\)\) headSize\.observe\(table\);/);
});

test("links that already draw a text underline drop the site-wide hover border so only one line shows", () => {
  const css = styles();
  assert.match(css, /\.story-menu nav a\s*\{[^}]*border-bottom:\s*0;/);
  assert.match(css, /\.tier-wide \.profile \.explain a\s*\{[^}]*border-bottom:\s*0;/);
});

test("tier page preserves valid ARIA table structure, rowheader cells, time tag, and avoids static tabindex traps", () => {
  assert.match(page, /class="rh-cols cols-total"\s+role="none"/);
  assert.match(page, /class="tier-pillar"\s+aria-hidden="true"/);
  assert.match(page, /class="sr-tier-cell"\s+role="cell"/);
  assert.match(page, /class="cell-model"\s+role="rowheader"/);
  assert.doesNotMatch(page, /<div[^>]*role="row"[^>]*tabindex="0"/);
  assert.match(page, /<time datetime=\{data\.updated\}>\{data\.updated\}<\/time>/);
});

test("tier page connects the guide, syllabus, stories and team picker to the ranking", () => {
  assert.match(page, /<details class="reading-guide" id="guide">/);
  for (const id of ["rank", "papers", "report", "teams"]) {
    assert.ok(page.includes(`href="#${id}"`), id);
  }
  assert.match(page, /<label for="locked">一定要用的主力<\/label>/);
  assert.match(page, /<header class="page-head">[\s\S]*<ThemeSwitcher \/>[\s\S]*<\/header>/);
});

test("tier page keeps the cross-model analysis without the related blog section", () => {
  assert.match(page, /<TierInsights \/>/);
  assert.doesNotMatch(page, /related-reading|這張表背後的方法論與實戰文章/);
});

test("tier page enforces drawer CSS token scope, accessible accent ink, and ThemeSwitcher print hiding", () => {
  const css = styles();
  assert.match(css, /\.tier-wide,\s*\.compare-drawer\s*\{[^}]*--accent-ink:/);
  assert.match(css, /\.compare-table th,\s*\.compare-table td\s*\{[^}]*text-transform:\s*none;/);
  assert.match(css, /@media print\s*\{[\s\S]*\.ts-trigger,\s*\.ts-panel\s*\{[^}]*display:\s*none/);
});
