---
title: "嘴上說想要，但 agent 根本沒在用"
description: "量 revealed adoption 的方法：為什麼口頭意願不能當投資依據，怎麼從 session log 數出真實的自發採用率，還有量法本身踩過的坑。"
tldr: |
  別靠口頭意願或概念對口決定投資，改從 session 紀錄量出真實自發採用率。這篇拆解如何排除人為點名與名稱污染、用主力對照校驗量測盲點，把增強落在有流量的 agent 路徑。
pubDate: "2026-06-20"
tags: ["claude-code", "tool-adoption", "subagent", "methodology", "revealed-preference"]
---

# 嘴上說想要，但 agent 根本沒在用

前幾個月，我在一份 memory 裡白紙黑字寫過：「只生純 md 對人類不是很友善，想要 DeepWiki 風格的互動 wiki。」2026-05-02，這是我本人的口頭意願。

然後我去量了一下我的 agent 在主力工作 repo 六週內自發讀 codemap 幾次。

數字出來是 0。

---

要判斷某個 artifact、agent 或工具值不值得投資改造，我會量 **revealed preference（行為偏好）**。我自己的 **stated preference（口頭偏好）** 和工具宣稱「我可以做 X」，都得拿實際使用紀錄來對照。

---

## 從「取代」改口成「補強」

事情要從 [graphify](https://github.com/safishamsi/graphify) 說起。它是近 7 萬星的 AST 結構圖工具（2026-06-20 核對），可以把整個程式碼庫解析成互動呼叫流程圖。

我的 CC 一開始很樂觀，主張 graphify 的 AST 結構可以取代 Explore subagent。聽起來合理，視覺化 codebase 結構嘛。

然後我要求 verify。

Explore subagent 要辨識 HTTP 路由、追蹤設定欄位、理解業務語意，還要依範圍過濾結果。這四件事都超出純 AST 的能力。graphify 可以讀到 `# WHY:` 這類手寫註解，業務規則和不變量仍然抽不出來。

結論從「取代」改成「補強」，後來那個互動圖借鑑的方向也就剩一個軸：把 pre-curated 的 codemap 文件包成互動版，讓人讀起來更友善。

這條路看起來有道理，尤其我記憶裡真的寫過「想要 DeepWiki 風格」。

---

## codemap 被讀了 8 次，自發採用是 0

在認真評估「要不要把 codemap 包成互動圖」之前，先去量行為數據。

主力工作 repo，45 個活躍 session，211 個 commit，讀取 codemap 的次數：8 次，佔全部 Read 工具呼叫 1298 次的 0.62%。

拆開看這 8 次是怎麼來的。

4 個 session 有讀 codemap：
- 1 個是生成 codemap 本身（有 Write/Edit，不算採用）
- 3 個是我在對話裡明確點名要 CC 讀（每則使用者訊息都點名 CODEMAPS，2 次、3 次、2 次）

排掉生成 session，再排掉我主動要求的 session：CC **自發採用 codemap = 0**。

這 0.62% 都來自生成或點名。我本人 2026-05-02 說想要互動版，接下來六週，agent 一次都沒自己讀過 codemap。

把 codemap 包成互動圖，改的是走到這一步之後的閱讀體驗。貼再漂亮的互動皮，沒人走的路還是沒人走。

所以我量 artifact 採用率時，從 session 紀錄數的是 CC 自發讀取的次數。

---

## 要把增強放哪，靠 spawn 數說話

同一個方法，用在 [brooks-lint](https://github.com/hyhmrright/brooks-lint) 上（1,118 星，2026-06-20 核對）。

brooks-lint 把程式碼衰退風險分成不同類型，能偵測 TODO 炸彈、吞掉例外、魔術數字等模式。我要決定把這項檢查加進哪個 reviewer agent。

直覺上最對口的是 architecture-critic，畢竟衰退模式聽起來是架構問題。

然後去量各 agent 的 spawn 數（快照時間點：2026-06-09）：

| agent | 被派次數 |
|---|---|
| code-reviewer | 88 |
| typescript-reviewer | 41 |
| architecture-critic | 2 |
| tdd-guide | 0 |

architecture-critic 被派 2 次，而且那 2 次都在 review 設計文件，根本沒碰 code。tdd-guide 0 次，死碼。

把檢查加進 architecture-critic，等於把它冷藏。要看的是 agent 平常有沒有接到程式碼審查。

決定落在 code-reviewer 和 typescript-reviewer，這兩條路徑加起來 129 次，才是真正有在跑的通道。

---

## 差點數出全是 0 的假數字

好，方法論確立了，但這個方法本身也會出錯。

我在量 subagent spawn 數的時候，第一版 filter 用的工具名是 `Task`。session log 裡每一行都回 0。

問題是，連主力的 general-purpose agent 也回 0，它明明被派了 875 次。這顯然不對。

在這台機器的 CC 版本裡，spawn 記在 `Agent`。用 `Task` 篩，結果就全是 0。

差點把這個假數字當成真結果給出去：「你的 agent 沒有被人派過」。

修正之後，general-purpose 875、code-reviewer 88，數字才正常。

量行為資料之前，先拿已知有使用紀錄的主力 agent 驗一次。如果它回 0，就回頭查解析邏輯。

---

## 量法紀律

總結下來，想把採用率量準，有幾條需要注意：

**工具名陷阱**：spawn 的工具名取決於 CC 版本和環境。篩錯名字，全部回 0 就會是假陰性。

**雙重驗證**：先 grep 字串（快），再逐筆解析實際的工具呼叫。兩者差很多可能是對話內容提到那個名字、memory 被讀進來等情況。本次 grep 88 == strict 88，確認無污染。

**對照組檢查**：先拿主力 agent 驗一次。如果已知有派過卻回 0，就檢查解析邏輯。

**拆層級看 description**：code-reviewer 88 次拆開來是 plan-task review 70 次 / pr-review 14 次 / 其他 4 次，可以看出 agent 真正在做什麼。

**試用工具另算**：量試用工具的真實使用時，grep 工具名字串幾乎一定高估。以 plannotator 為例，grep 命中 127 個 session，逐筆解析後，實際使用是 0。工具名可能來自 trial-review hook 在每個 session 注入的提醒、讀進 context 的清單檔，或量測指令本身。實際使用以執行檔的 atime 和逐筆解析的 Bash 命令呼叫為準。

---

## 可複用的判斷標準

把 codemap、brooks-lint、plannotator 這三個量測案例抽象出來，做法很簡單。

要替工具美化介面、做成互動版或加功能，先從 session 紀錄量它的自發採用率。如果自發採用 = 0，先查 agent 平常會不會走到這條路。就算是我自己說「我想要 X 的互動版」，也得回到使用紀錄確認需求。

agent 或 skill 的增強要放在經常被派到相關任務的路徑。看到一個 agent 有定義、能派用，再查它實際接過哪些任務。0 次 spawn 就表示這次的紀錄裡沒派過。

系列裡的另一篇[〈裝了一堆 codebase 搜尋工具，agent 幾乎都不用〉](https://gggodlin.github.io/blog/code-search-adoption/)談「為什麼採用率才是真跑分」，總綱 [check-my-stack](https://github.com/GGGODLIN/check-my-stack) 談為什麼熱門工具對一個已有深度 stack 的使用者幾乎都負分。

也算是老問題了：工具推薦的時候看的是工具能做什麼，實際上要看的是 agent 有沒有在用它。
