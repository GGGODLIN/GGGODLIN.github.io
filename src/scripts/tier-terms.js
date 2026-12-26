const glossary = {
  Tier: "依淨題數分級，由 S 到 D 排列：80 題以上是 S，55 題以上是 A，40 題以上是 B，20 題以上是 C，其餘是 D。同級內依淨題由多到少排序。",
  模型: "本輪參賽的模型與版本。點選總榜裡的名稱，就能查看它每一卷的成績與用量。",
  推理檔位: "模型作答時可以想多久的設定，由 low 到 max 依序調高。檔位越高，通常花的時間和用量越多，成績不一定跟著變好。",
  淨題: "命中題數減去回歸錯誤項數，扣完可能是負數。例如命中 10 題、測出 2 項回歸錯誤，淨題就是 8。",
  命中: "一道題要求的隱藏測試全部通過才算命中一次。這個數字尚未扣除回歸錯誤。",
  回歸錯誤:
    "原本正常的功能，修改後卻沒通過檢查。同一卷內同一項功能只扣一次，但同一個 bug 可能牽連好幾項功能。",
  獨家: "這輪只有這一款修對的題數。已包含在命中數內，不會重複加分。",
  增刪行數: "程式碼新增與刪除的行數加總。把一行換成另一行，會算作刪一行、加一行，共兩行。",
  九卷耗時:
    "九卷作答時間的總和，含操作工具與重試，不含判卷或卷間等待。Fable 已扣除可辨識的額度等待，Sonnet 的後端卷有一段按紀錄估算。",
  我的觀察: "根據這輪交卷結果寫的短評，供選用模型時參考，不影響分數或分級。",
  百分制: "淨題 ÷ 177 × 100，四捨五入至小數一位。跟總榜是同一份成績，只是換算成百分制顯示。",
  考卷: "一個真實專案就是一卷。模型自行找出並修復問題，交卷後才執行隱藏測試。",
  題數: "這一卷放進了幾個曾經修好的歷史 bug。每題權重相同，不因測試數量多寡而加分。",
  這卷淨題最高: "這卷扣掉回歸錯誤後，淨題數最多的模型。同分時並列，括號內為淨題數。",
  無人命中: "本輪沒有任何模型通過修復測試的題數，不代表這些題目本身無解。",
  實際會碰到的問題: "每卷列舉一個實際工作情境，方便對照這卷和手上的任務像不像。",
  耗時: "作答所花時間，包含讀檔、改碼、跑測試與重試，不含判卷。標示約數的時間來自作答紀錄估算，或已扣除可辨識的額度等待。",
  單卷中位數: "將九卷作答時間由短到長排列後，取正中間第五卷的時間，而非平均值。",
  參考牌價:
    "將本輪 token 用量按 2026 年 12 月 17 日至 26 日查到的公開牌價換算成美元，未計入訂閱方案、限時折扣或長上下文加價，並非實際帳單。",
  總輸入:
    "模型每輪收到的文字與工具回傳結果，已包含讀取快取的部分，同一段對話可能被重複計算。1M 為 100 萬 token。",
  其中讀快取: "總輸入中直接沿用先前已處理內容的部分。這部分已計入總輸入，不必重複相加。",
  輸出: "作答期間各入口回報的輸出 token 總量，不另外疊加推理用量。1M 為 100 萬 token。",
  模型組合: "將幾款模型各自交卷的結果放在一起統計，這輪並沒有讓它們共同作答。",
  合計命中: "組合內至少有一款修對的不同題數。兩款都修對同一題只算一次，且不扣回歸錯誤。",
  共同命中: "這個組合裡每一款都同時修對的題數，只要其中一款沒通過就不算。",
  這組獨有命中: "僅與目前選取的模型比較。拿掉這一款後，整組會少掉的命中題數，組外其他模型仍可能命中。",
  新增命中: "加入這一款模型後，原本所有成員都沒命中、現在多補出來的題數。",
  再加一款: "保留原先選好的模型，每次只單獨加入列出的這一款，其他列不會一併加入。",
  用幾款: "指定剛好選用幾款模型。每一列都會重新找出這個數量下合計命中最多的組合。",
  最多命中: "限定使用這個數量時，所有可能組合中合計命中的最高題數。",
  比少一款多: "這個數量能達到的最高命中數，減去少一款時的最高命中數，兩組成員不一定相同。",
  兩款獨有: "Carbon 或 Astra 有命中，但 Opus 5.6、Carbon、Fable 三款都沒命中的題數。只比較這兩組。",
  三款獨有: "Opus 5.6、Carbon、Fable 至少一款命中，但 Carbon 和 Astra 都沒命中的題數。只比較這兩組。",
  單卷耗時: "各卷各自計算作答時間，包含使用工具與重試，不含判卷。最短和最長不一定是同一個專案。",
  畫面: "負責畫面和表單的前端專案，共 40 題。這欄是選用哪一款的作答。",
  報表: "彙整資料並產生報表的後端專案，共 26 題。這欄是選用哪一款的作答。",
  專案: "一個專案對應一卷。滑過或點選各列的專案名稱，可以查看工作內容。",
  主力: "指定之後，下方列出的每個最佳組合都一定會包含它，其餘位置仍可自由搭配。",
  我手上的模型: "勾選目前能用的模型。合計只算勾選的成員，其餘各款會分別列出還能多補的題數。",
};
glossary["全場獨家命中"] = glossary["獨家"];
glossary["作答時間"] = glossary["九卷耗時"];
glossary["牌價 USD"] = glossary["參考牌價"];
glossary["合計"] = glossary["合計命中"];
glossary["檔位"] = glossary["推理檔位"];
for (const row of document.querySelectorAll("[data-topic]")) {
  const name = row.dataset.topic;
  const topic = `${row.cells[0].querySelector("span").textContent}，${row.cells[1].textContent}。${row.cells[2].textContent}`;
  glossary[name] = topic;
  glossary[`${name}淨題`] = `這一卷的命中減去回歸錯誤。${topic}`;
}

// 提示文字和按鈕分開，避免對照表讀到欄名以外的內容。
const descriptions = new Map();
export function annotate(node, term = node.textContent.trim(), mobile = false) {
  if (!glossary[term]) return node;
  if (!descriptions.has(term)) {
    const tip = document.createElement("div");
    tip.id = `term-${descriptions.size}`;
    tip.className = "term-tip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    if (tip.showPopover) tip.setAttribute("popover", "manual");
    const heading = document.createElement("strong");
    heading.textContent = term;
    tip.append(heading, glossary[term]);
    document.body.append(tip);
    descriptions.set(term, tip);
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = mobile ? "term-info mobile-info" : "term-info";
  button.dataset.info = term;
  button.setAttribute("aria-label", `說明：${term}`);
  button.setAttribute("aria-describedby", descriptions.get(term).id);
  if (node.matches(".rh-col, .mobile-term, .cell-note [data-term]")) {
    button.textContent = node.textContent;
    node.replaceChildren(button);
  } else node.append(button);
  return node;
}

const rankMetrics = ".net, .hit, .alert, .only";
for (const el of document.querySelectorAll(`.roster-head .rh-col:is(${rankMetrics})`)) annotate(el);
for (const el of document.querySelectorAll(
  "thead th, .costs dt, .paper-table tbody th, .evidence tbody th, [data-term], #teams legend",
)) {
  annotate(el, el.dataset.term ?? el.textContent.trim());
}
annotate(document.getElementById("next-title"), "新增命中");
document.getElementById("locked").before(annotate(document.createElement("span"), "主力"));
// 窄版把欄名移到每款模型裡，不能只在看不到的表頭放按鈕。
for (const cell of document.querySelectorAll(`.model-row .cell-metric:is(${rankMetrics})`)) {
  const label = document.createElement("span");
  label.className = "mobile-term";
  label.textContent = cell.dataset.label;
  cell.prepend(annotate(label));
}
for (const tr of document.querySelectorAll("[data-topic]")) {
  annotate(tr.cells[1], "題數", true);
  annotate(tr.cells[3], "這卷淨題最高", true);
  annotate(tr.cells[4], "無人命中", true);
}

let activeInfo = null;
let closeDelay;
function dismissInfo() {
  clearTimeout(closeDelay);
  if (!activeInfo) return;
  const { button, tip } = activeInfo;
  activeInfo = null;
  button.classList.remove("info-open");
  if (tip.hidePopover && tip.matches(":popover-open")) tip.hidePopover();
  tip.hidden = true;
  if (tip.parentElement !== document.body) document.body.append(tip);
}
function showInfo(button) {
  clearTimeout(closeDelay);
  if (activeInfo?.button === button) return;
  dismissInfo();
  const tip = descriptions.get(button.dataset.info);
  // 原生對話框開啟時，框外內容無法互動或被報讀。
  const dialog = button.closest("dialog");
  if (dialog) dialog.append(tip);
  activeInfo = { button, tip, pinned: false };
  button.classList.add("info-open");
  tip.hidden = false;
  tip.showPopover?.();
  const box = button.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();
  const left = box.left + (box.width - width) / 2;
  // 總榜上方有空間時，別擋住讀者正在比較的分數。
  const above = button.closest(".roster") && box.top >= height + 12;
  const top =
    above || box.bottom + height + 12 > window.innerHeight ? box.top - height - 4 : box.bottom + 4;
  tip.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
  tip.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
}
function infoTarget(event) {
  return event.target.closest?.(".term-info");
}
document.addEventListener("pointerover", (event) => {
  if (event.pointerType === "touch") return;
  const button = infoTarget(event);
  if (button) showInfo(button);
  if (activeInfo?.tip.contains(event.target)) clearTimeout(closeDelay);
});
document.addEventListener("pointerout", (event) => {
  if (!activeInfo || activeInfo.pinned || event.pointerType === "touch") return;
  const { button, tip } = activeInfo;
  if (!button.contains(event.target) && !tip.contains(event.target)) return;
  if (
    button.contains(event.relatedTarget) ||
    tip.contains(event.relatedTarget) ||
    button === document.activeElement
  )
    return;
  // 留出游標從圖示移到說明框的時間。
  closeDelay = setTimeout(dismissInfo, 150);
});
document.addEventListener("focusin", (event) => {
  const button = infoTarget(event);
  if (button) showInfo(button);
  else dismissInfo();
});
document.addEventListener("focusout", (event) => {
  if (activeInfo?.button === event.target) dismissInfo();
});
document.addEventListener("pointerdown", (event) => {
  if (!activeInfo || activeInfo.button.contains(event.target)) return;
  if (activeInfo.tip.contains(event.target)) event.preventDefault();
  else dismissInfo();
});
document.addEventListener("click", (event) => {
  const button = infoTarget(event);
  if (!button) {
    if (!activeInfo?.tip.contains(event.target)) dismissInfo();
    return;
  }
  if (activeInfo?.button === button && activeInfo.pinned) return dismissInfo();
  showInfo(button);
  activeInfo.pinned = true;
});
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Escape" || !activeInfo) return;
    event.preventDefault();
    event.stopPropagation();
    dismissInfo();
  },
  true,
);
document.addEventListener("close", dismissInfo, true);
document.addEventListener(
  "scroll",
  (event) => {
    if (activeInfo && event.target !== activeInfo.tip) dismissInfo();
  },
  true,
);
window.addEventListener("resize", dismissInfo);
