import { createComparison, createTeams, coverageOf, MAX_PINNED_MODELS, togglePinnedModel } from "../data/tier-compare";
import { annotate } from "./tier-terms.js";

const get = (id) => document.getElementById(id);
const patterns = JSON.parse(get("teams").dataset.patterns);
const { hitsOf, commonOf } = createComparison(JSON.parse(get("teams").dataset.comparePatterns));
const questionCount = Number(get("teams").dataset.total);
const members = [...document.querySelectorAll('[name="member"]')];
const labels = members.map((el) => el.parentElement.textContent.trim());
const bits = members.map((el) => Number(el.value));
const namesFor = (mask) => labels.filter((_, i) => mask & bits[i]).join("、");
// 名單裡每一項包成不換行的一段，窄螢幕只在「、」換行，不會把「Fable 5.2」拆成兩行。
function keepTogether(items) {
  const list = document.createDocumentFragment();
  items.forEach((item, i) => {
    const part = document.createElement("span");
    part.className = "name-keep";
    part.textContent = item;
    list.append(...(i ? ["、", part] : [part]));
  });
  return list;
}
const { coverage, countBits, commonTo, bestFor, additionsFor } = createTeams(patterns, members.length);
const lock = get("locked");
const currentTeam = () =>
  members.reduce((mask, el) => (el.checked ? mask | Number(el.value) : mask), 0);
const selectedBits = (ids) => [...ids].reduce((mask, id) => mask | bits[Number(id) - 1], 0);

const drawer = get("tier-compare-drawer");
const body = get("compare-body");
const toggle = get("compare-toggle");
const pins = [...document.querySelectorAll("[data-pin-model]")];
let selected = [];

// 每款目前看的是哪一份成績（推理檔位、harness 或重測）；沒有選單的模型不在裡面，一律用預設成績。
const efforts = new Map();
const openersOf = (id) => [...document.querySelectorAll(`[data-effort-model="${id}"]`)];
const slotOf = (id) => efforts.get(id)?.slot ?? Number(id) - 1;

// 對照欄直接讀取總榜和逐卷表，避免三處各自保留不同批次的成績。
function readColumn(id) {
  const row = get(`model-${id}`);
  const detail = get(`profile-${id}`);
  const fields = [...row.querySelectorAll(".cell-metric:not(.time)")].map((cell) => [
    cell.classList.contains("only") ? "全場獨家命中" : cell.dataset.label,
    cell.querySelector(".cell-val").textContent,
  ]);
  const panel = detail.querySelector("[data-effort-panel]:not([hidden])");
  const effort = efforts.get(id);
  const isHarness = effort && effort.key === effort.harness;
  const tier = row.querySelector(".sr-tier-cell").textContent;
  const resources = [...panel.querySelectorAll(".costs div")].map((item) => [
    item.querySelector("dt").textContent,
    item.querySelector("dd").textContent,
  ]);
  const papers = [...panel.querySelectorAll("[data-paper]")].map((item) => [
    `${item.dataset.paper}淨題`,
    item.querySelector(".net").textContent,
  ]);
  return {
    id,
    name: effort ? `${row.dataset.model}（${effort.round ? `${effort.round} ${effort.effort}` : effort.key}）` : row.dataset.model,
    values: [
      ["Tier", effort && !effort.main ? `${tier}（按 ${isHarness ? row.dataset.rankHarness : row.dataset.rankEffort}）` : tier],
      ...fields,
      ...resources,
      ...papers,
    ],
  };
}

function compare(columns) {
  const table = document.createElement("table");
  table.className = "compare-table";
  table.setAttribute("aria-label", "總榜成績、九卷用量與各卷淨題");
  const head = table.createTHead().insertRow();
  const makeHeader = (tr, label, scope) => {
    const th = document.createElement("th");
    th.scope = scope;
    th.textContent = label;
    tr.append(th);
    return th;
  };
  makeHeader(head, "指標", "col");
  for (const column of columns) {
    const th = makeHeader(head, column.name, "col");
    const remove = document.createElement("button");
    remove.className = "compare-unpin";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `移除 ${column.name}`);
    remove.addEventListener("click", () => {
      select(column.id);
      document.querySelector(`[data-pin-model="${column.id}"]`).focus();
    });
    th.append(remove);
  }
  const tbody = table.createTBody();
  columns[0].values.forEach(([name], i) => {
    const tr = tbody.insertRow();
    if (name === "作答時間" || name === "前端淨題") tr.classList.add("break-row");
    annotate(makeHeader(tr, name, "row"), name);
    for (const column of columns) tr.insertCell().textContent = column.values[i][1];
  });
  return table;
}

function collapse(closed) {
  body.hidden = closed;
  toggle.setAttribute("aria-expanded", String(!closed));
  toggle.textContent = closed ? "展開" : "收合";
}

function redraw() {
  for (const pin of pins) {
    const active = selected.includes(pin.dataset.pinModel);
    pin.disabled = !active && selected.length >= MAX_PINNED_MODELS;
    pin.classList.toggle("is-pinned", active);
    pin.setAttribute("aria-pressed", String(active));
    pin.textContent = active ? "已釘選" : "＋ 對照";
  }
  drawer.hidden = selected.length === 0;
  get("compare-count").textContent = `${selected.length} / ${MAX_PINNED_MODELS}`;
  body.replaceChildren();
  collapse(false);
  if (!selected.length) return;
  const columns = selected.map(readColumn);
  if (columns.length === 1) {
    const prompt = document.createElement("p");
    prompt.className = "compare-hint";
    prompt.textContent = `已選 ${columns[0].name}，再挑一到兩款就能並排比較成績與用量。`;
    body.append(prompt);
  } else {
    const legend = document.createElement("p");
    legend.className = "compare-hint";
    const slots = selected.map(slotOf);
    legend.append(
      annotate(textNode("span", `這 ${selected.length} 款合計命中 ${hitsOf(slots)} 題`), "合計命中"),
      annotate(textNode("span", `，其中 ${commonOf(slots)} 題每款都命中`), "共同命中"),
      "。只合計不同題目，未扣回歸錯誤，也未合併程式碼。",
    );
    for (const column of columns) {
      const own = hitsOf(slots) - hitsOf(slots.filter((slot) => slot !== slotOf(column.id)));
      column.values.splice(6, 0, ["這組獨有命中", String(own)]);
    }
    body.append(legend, compare(columns), textNode("p", "1M＝100 萬 token。參考牌價不代表實際帳單。"));
  }
  const bridge = textNode("button", "看還能補幾題");
  bridge.type = "button";
  bridge.className = "compare-chip";
  bridge.addEventListener("click", () => {
    const team = selectedBits(selected);
    selected = [];
    redraw();
    lock.value = "0";
    drawTeam(team);
    members.find((el) => el.checked).focus({ preventScroll: true });
    get("teams").scrollIntoView({ block: "start" });
  });
  body.prepend(bridge);
  body.scrollTop = 0;
  body.scrollLeft = 0;
}

function select(id) {
  selected = togglePinnedModel(selected, id);
  redraw();
}

// 逐卷表頭黏在標題列下方；名稱較長時標題列會換行變高，所以跟著實際高度走。
const headSize = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const profile = target.closest("dialog");
    profile.style.setProperty("--profile-head", `${profile.querySelector(".compare-head").offsetHeight}px`);
    // 表格比外框寬時（約 280px 以下或系統字放大）改回只讓表格自己橫向捲動，
    // 否則整個彈窗連同關閉鈕會一起橫捲；這時表頭不黏，跟原本一樣。
    for (const wrap of profile.querySelectorAll(".paper-scroll"))
      wrap.classList.toggle("is-wide", wrap.firstElementChild.offsetWidth > wrap.clientWidth);
  }
});
for (const button of document.querySelectorAll("[data-open]")) {
  const profile = get(button.dataset.open);
  headSize.observe(profile.querySelector(".compare-head"));
  for (const table of profile.querySelectorAll(".paper-table")) headSize.observe(table);
  button.addEventListener("click", () => {
    profile.showModal();
    profile.scrollTop = 0;
  });
  profile.addEventListener("click", (event) => {
    if (event.target !== profile) return;
    const box = profile.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      profile.close();
  });
}
// 總榜、詳情和對照欄共用同一份成績，三處不會各看各的。
function setEffort(id, name) {
  const openers = openersOf(id);
  const effort = openers.flatMap((opener) => JSON.parse(opener.dataset.efforts)).find((item) => item.key === name);
  const row = get(`model-${id}`);
  efforts.set(id, effort);
  for (const opener of openers) {
    const { part } = opener.dataset;
    const round = part === "effort" && effort.round;
    opener.querySelector(".effort-now").textContent = round ? `${effort.effort} 重測` : effort[part];
    if (part === "effort") opener.querySelector(".effort-gauge").dataset.level = effort.level;
    opener.classList.toggle("is-changed", Boolean(round) || effort[part] !== row.dataset[part === "effort" ? "rankEffort" : "rankHarness"]);
  }
  for (const [key, value] of Object.entries(effort.cells)) {
    const cell = row.querySelector(`.cell-metric.${key} .cell-val`);
    if (cell.textContent === value) continue;
    cell.textContent = value;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      cell.animate({ opacity: [0.2, 1], transform: ["translateY(4px)", "none"] }, { duration: 220, easing: "ease-out" });
  }
  row.querySelector(".rank-net").hidden = effort.main;
  for (const panel of get(`profile-${id}`).querySelectorAll("[data-effort-panel]"))
    panel.hidden = panel.dataset.effortPanel !== name;
  for (const input of document.querySelectorAll(`[data-effort-picker="${id}"] input`))
    input.checked = input.value === name;
  if (selected.includes(id)) redraw();
}
function placePop(opener, pop) {
  const box = opener.getBoundingClientRect();
  // 讓出淨題下方那行小字，切換時看得到排名用的是幾題。
  const score = opener.closest(".model-row").querySelector(".cell-metric.net").getBoundingClientRect();
  const bottom = Math.max(box.bottom, score.bottom + 14) + 6;
  const { width, height } = pop.getBoundingClientRect();
  // 優先開在下方，右邊正在變的數字才看得到。
  const below = bottom + height <= innerHeight || box.top < height + 8;
  pop.style.left = `${Math.max(8, Math.min(box.left, document.documentElement.clientWidth - width - 8))}px`;
  pop.style.top = `${below ? bottom : box.top - height - 8}px`;
}
for (const opener of document.querySelectorAll("[data-effort-model]")) {
  const pop = get(opener.getAttribute("popovertarget"));
  const follow = () => placePop(opener, pop);
  pop.addEventListener("toggle", (event) => {
    const open = event.newState === "open";
    const change = open ? "addEventListener" : "removeEventListener";
    window[change]("scroll", follow, { passive: true });
    window[change]("resize", follow);
    if (!open) return;
    follow();
    // 正在看別的檔位或 harness 時，這個選單可能沒有選中的項目。
    (pop.querySelector("input:checked") ?? pop.querySelector("input")).focus({ preventScroll: true });
  });
}
for (const input of document.querySelectorAll("[data-effort-picker] input"))
  input.addEventListener("change", () => setEffort(input.closest("[data-effort-picker]").dataset.effortPicker, input.value));
for (const link of document.querySelectorAll('.profile a[href="#effort"]'))
  link.addEventListener("click", () => link.closest("dialog").close());
for (const pin of pins) pin.addEventListener("click", () => select(pin.dataset.pinModel));
toggle.addEventListener("click", () => collapse(!body.hidden));
get("compare-clear").addEventListener("click", () => {
  const first = document.querySelector(".pin-btn.is-pinned");
  selected = [];
  redraw();
  first?.focus({ preventScroll: true });
});

function textNode(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function showLineups() {
  const target = get("lineups");
  const best = bestFor(currentTeam(), Number(lock.value));
  target.replaceChildren();
  if (!best.length) return;
  for (const [index, group] of best.entries()) {
    const item = document.createElement("div");
    const extra = index ? `，多 ${group.total - best[index - 1].total} 題` : "";
    const ties = group.ties > 1 ? `（${group.ties} 組並列，列出一組）` : "";
    const lineup = document.createElement("p");
    lineup.append(keepTogether(labels.filter((_, i) => group.mask & bits[i])), ties);
    item.append(textNode("strong", `${index + 1} 款命中 ${group.total} 題${extra}`), lineup);
    target.append(item);
  }
  target.append(
    textNode("p", "每種款數分開找最佳組合，上一列的模型不一定保留；多幾題是和上一列的最高命中數比較。"),
  );
}

function drawTeam(team) {
  const required = Number(lock.value);
  const summary = get("team-summary");
  const results = get("additions");
  summary.replaceChildren();
  results.replaceChildren();
  for (const el of members) el.checked = Boolean(team & Number(el.value));
  lock.replaceChildren(new Option("不指定", "0"));
  for (const bit of bits) if (team & bit) lock.add(new Option(namesFor(bit), String(bit)));
  if (team & required) lock.value = String(required);
  get("best").hidden = !team;
  showLineups();
  if (!team) {
    summary.textContent = "還沒選模型。";
    results.textContent = "先勾一款，就能看其他模型各自還能補幾題。";
    return;
  }
  summary.append(
    annotate(
      textNode("strong", `${countBits(team)} 款合計命中 ${coverage[team]} / ${questionCount} 題`),
      "合計命中",
    ),
  );
  if (countBits(team) > 1) {
    summary.append(annotate(textNode("p", `共同命中 ${commonTo(team)} 題`), "共同命中"));
    const unique = bits
      .filter((bit) => team & bit)
      .map((bit) => `${namesFor(bit)} ${coverage[team] - coverage[team ^ bit]} 題`);
    const own = annotate(textNode("p", "這組獨有命中"), "這組獨有命中");
    own.append("：", keepTogether(unique), "。");
    summary.append(own);
  }
  const options = additionsFor(team);
  if (!options.length) {
    results.textContent = `已選滿 ${members.length} 款。剩下的 ${questionCount - coverage[team]} 題，這次沒有任何模型命中。`;
    return;
  }
  for (const { bit, extra, total } of options) {
    const entry = document.createElement("div");
    entry.className = "candidate";
    const detail = document.createElement("div");
    const areas = Object.entries(patterns).map(([paper, list]) => [
      paper,
      coverageOf(team | bit, list) - coverageOf(team, list),
    ]);
    const byPaper = areas
      .filter(([, v]) => v)
      .map(([name, v]) => `${name} ${v}`)
      .join("、");
    detail.append(
      textNode("strong", namesFor(bit)),
      textNode("p", byPaper ? `新增分布：${byPaper}` : "命中的題目都已涵蓋。"),
    );
    const delta = textNode("strong", `+${extra}`);
    delta.append(textNode("small", `共 ${total} 題`));
    const add = textNode("button", "加入");
    add.type = "button";
    add.className = "compare-chip";
    add.setAttribute("aria-label", `加入 ${namesFor(bit)}`);
    add.addEventListener("click", () => {
      drawTeam(team | bit);
      get("next-title").focus({ preventScroll: true });
    });
    entry.append(detail, delta, add);
    results.append(entry);
  }
}

for (const member of members) member.addEventListener("change", () => drawTeam(currentTeam()));
for (const btn of document.querySelectorAll("[data-team]"))
  btn.addEventListener("click", () => drawTeam(Number(btn.dataset.team)));
lock.addEventListener("change", showLineups);
get("next-title").tabIndex = -1;
drawTeam(currentTeam());
