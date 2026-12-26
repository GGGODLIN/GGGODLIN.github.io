import { MAX_PINNED_MODELS, togglePinnedModel } from "../data/tier-compare";

const get = (id) => document.getElementById(id);
const board = document.querySelector(".pr-roster");
const make = (tag, className, text = "") => {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
};

// 欄名說明。滑過、聚焦或點一下都會打開。
const terms = {
  得分: "明顯的問題每個 4 分，輕微的每個 1 分，再減去倒扣。",
  明顯: "平常使用就會遇到，而且重試之後仍有損失，或是默默出錯、沒人知道要補救。",
  輕微: "後果嚴重但很少發生，或是常發生但重試、重新整理就好。",
  倒扣: "說錯一條扣 4 分。兩位評審都覺得太瑣碎的，一個扣 1 分。",
  獨家: "只有這一款抓到的問題數，不含太瑣碎的。已經算在得分裡，不會多給分。",
  "有命中的 PR": "29 份 PR 裡，至少抓到一個明顯或輕微問題的份數。其中一份目前沒有已知問題，所以最多是 28。",
};
const tip = make("div", "term-tip");
tip.id = "pr-term-tip";
tip.setAttribute("role", "tooltip");
tip.setAttribute("popover", "manual");
document.body.append(tip);
let tipOwner = null;
function hideTip() {
  tipOwner?.classList.remove("info-open");
  tipOwner = null;
  if (tip.matches(":popover-open")) tip.hidePopover();
}
function showTip(button) {
  if (tipOwner === button) return;
  hideTip();
  tipOwner = button;
  button.classList.add("info-open");
  tip.replaceChildren(make("strong", "", button.dataset.info), terms[button.dataset.info]);
  tip.showPopover();
  const box = button.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();
  const left = box.left + (box.width - width) / 2;
  tip.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
  tip.style.top = `${box.top >= height + 12 ? box.top - height - 4 : box.bottom + 4}px`;
}
function addTerm(node, term) {
  const button = make("button", "term-info", term);
  button.type = "button";
  button.dataset.info = term;
  button.setAttribute("aria-label", `說明：${term}`);
  button.setAttribute("aria-describedby", tip.id);
  button.addEventListener("pointerenter", (event) => event.pointerType !== "touch" && showTip(button));
  button.addEventListener("pointerleave", (event) => event.pointerType !== "touch" && hideTip());
  button.addEventListener("focus", () => showTip(button));
  button.addEventListener("blur", hideTip);
  button.addEventListener("click", () => showTip(button));
  node.replaceChildren(button);
}
for (const head of board.querySelectorAll("[data-pr-term]")) addTerm(head, head.dataset.prTerm);
// 窄版看不到表頭，欄名改放進每一格。
for (const cell of board.querySelectorAll(".cell-metric:not(.diff, .time)")) {
  const label = make("span", "mobile-term");
  addTerm(label, cell.dataset.label);
  cell.prepend(label);
}
addEventListener("scroll", hideTip, { passive: true, capture: true });
addEventListener("keydown", (event) => event.key === "Escape" && hideTip());

const pins = [...board.querySelectorAll("[data-pr-pin]")];
const drawer = get("pr-compare");
const body = get("pr-compare-body");
const toggle = get("pr-compare-toggle");
let selected = [];

function readColumn(id) {
  const row = get(`pr-model-${id}`);
  return {
    id,
    name: row.dataset.model,
    values: [
      ["名次", row.querySelector(".place").textContent],
      ...[...row.querySelectorAll(".cell-metric")].map((cell) => [cell.dataset.label, cell.querySelector(".cell-val").textContent]),
      ...[...get(`pr-profile-${id}`).querySelectorAll("[data-paper]")].map((sheet) => [
        `${sheet.dataset.paper}得分`,
        sheet.querySelector(".net").textContent,
      ]),
    ],
  };
}

function compare(columns) {
  const table = make("table", "compare-table");
  table.setAttribute("aria-label", "得分與各組 PR 的成績");
  const header = (tr, label, scope) => {
    const th = make("th", "", label);
    th.scope = scope;
    tr.append(th);
    return th;
  };
  const head = table.createTHead().insertRow();
  header(head, "指標", "col");
  for (const column of columns) {
    const remove = make("button", "compare-unpin", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", `移除 ${column.name}`);
    remove.addEventListener("click", () => {
      select(column.id);
      board.querySelector(`[data-pr-pin="${column.id}"]`).focus();
    });
    header(head, column.name, "col").append(remove);
  }
  const rows = table.createTBody();
  columns[0].values.forEach(([name], i) => {
    const tr = rows.insertRow();
    if (name === "我的專案得分") tr.classList.add("break-row");
    header(tr, name, "row");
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
    const active = selected.includes(pin.dataset.prPin);
    pin.disabled = !active && selected.length >= MAX_PINNED_MODELS;
    pin.classList.toggle("is-pinned", active);
    pin.setAttribute("aria-pressed", String(active));
    pin.textContent = active ? "已釘選" : "＋ 對照";
  }
  drawer.hidden = selected.length === 0;
  get("pr-compare-count").textContent = `${selected.length} / ${MAX_PINNED_MODELS}`;
  collapse(false);
  const columns = selected.map(readColumn);
  if (columns.length > 1) body.replaceChildren(compare(columns));
  else body.replaceChildren(...columns.map(({ name }) => make("p", "compare-hint", `已選 ${name}，再挑一到兩款就能並排比較。`)));
}

function select(id) {
  selected = togglePinnedModel(selected, id);
  redraw();
}

for (const button of board.querySelectorAll("[data-pr-open]")) {
  const profile = get(button.dataset.prOpen);
  button.addEventListener("click", () => {
    profile.showModal();
    profile.style.setProperty("--profile-head", `${profile.querySelector(".compare-head").offsetHeight}px`);
    profile.scrollTop = 0;
    if (button.matches(".effort-link")) profile.querySelector(".effort-trial").scrollIntoView({ block: "nearest" });
  });
}
for (const profile of document.querySelectorAll('[id^="pr-profile-"]')) {
  profile.addEventListener("click", (event) => {
    if (event.target !== profile) return;
    const box = profile.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      profile.close();
  });
}
for (const pin of pins) pin.addEventListener("click", () => select(pin.dataset.prPin));
toggle.addEventListener("click", () => collapse(!body.hidden));
get("pr-compare-clear").addEventListener("click", () => {
  const first = board.querySelector(".pin-btn.is-pinned");
  selected = [];
  redraw();
  first?.focus({ preventScroll: true });
});
