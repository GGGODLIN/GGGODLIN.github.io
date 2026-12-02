---
title: "官方 deep-research workflow，我用 Opus 跑一次掛一次"
description: "拿官方 deep-research workflow 密集跑研究，75 個 verify agent 一次湧入、直接頂破 Anthropic 的 acceleration limit。撞名、撞限、自己 fork 一支批次節流版的復盤。"
tldr: |
  並行驗證若觸發伺服器限流，失敗的查核 agent 會被誤判為已反駁，刷掉正確結論。這篇解釋限流取決於供應端政策，並示範以批次節流壓低尖峰併發，不降品質就保住研究完整性。
pubDate: 2026-06-03
tags: ["claude-code", "workflow", "deep-research"]
---

# 官方 deep-research workflow，我用 Opus 跑一次掛一次

最近把 [dynamic workflows](https://claude.com/blog/introducing-dynamic-workflows-in-claude-code)（2026-05-28 GA）拿來密集跑研究任務，功能怎麼運作我在另一篇「[ultracode workflow，別跑完就丟](https://gggodlin.github.io/blog/workflow-vs-skill/)」講過了，這篇聚焦一個我親身踩到的坑：官方 `deep-research` workflow 在 Opus 4.8 server 上跑，撞了 server-side burst 限流，75 個 verify agent 擠在同一波送出去，整支 workflow 直接 fail。

---

## 先踩的不是限流，是撞名

一開始根本不知道有撞限這回事，因為更早踩了另一個坑。

我自己寫過一支 `deep-research` skill（`~/.claude/skills/deep-research`），8 個階段的研究 pipeline，有 citation 追蹤、可以出 PDF 交付報告。Claude Code 二進位裡也有一支官方的 `deep-research` named workflow，是內建進去的，檔案系統找不到，只能用名字呼叫。

這兩個撞名了，但兩條通道完全獨立、互不感知——Skill tool 走 skill、Workflow tool 走 named workflow。我以為在叫官方版，實際上叫到哪一支要看怎麼設定。解法是在自己的 skill 裡加一道判斷，呼叫的時候先確認要走自寫的 skill 還是官方的 workflow，再往下跑。撞名問題修掉後，才正式開始密集用官方版，然後撞到真正的牆。

---

## 官方 deep-research 一次會展開多少 agent

先說架構。CC 內建的官方 deep-research workflow，跑起來大概是這個結構：

- Scope 階段：1 個 agent 分析研究範圍
- Search 階段：5 個 agent 並行搜尋
- Fetch 階段：15 個 agent 抓取內容
- Verify 階段：每個研究對象 25 個待驗 claim，每個 claim 3 票驗證，一次全部湧入，75 個 agent
- Synthesize 階段：1 個 agent 彙整

第一次用 Opus 4.8 跑官方 deep-research workflow，我逐一核對了 agent 的執行結果。

- 單題 agent 總數 101 個
- Verify 階段 75 個 agent 一次湧入
- 我這台 15 核機器，引擎並發上限 = 13
- 撞 429 的 agent：64 / 101
- 撞限集中在約 13 秒內爆發
- 整支 workflow fail，燒了約 2.09M token

限流訊息很直白：「temporarily limiting requests, not your usage limit」。這是 Anthropic 的 acceleration limit，組織用量陡增觸發的獨立 429 類別，不是一般的 RPM 或 ITPM 額度耗盡。

---

## 反直覺：撞不撞看你連哪家 server，不是腳本

官方腳本裡面 0 個 model override，所有 subagent 全部繼承 session 主模型。也就是說，在 Opus session 下跑，75 個 verify agent 全部打 Anthropic 的 Opus server。

同一支腳本、同一個題目，換到另一家公司的伺服器（mimo），跑了 66 分鐘、0 撞限。Opus session 版則在 7 分鐘後以失敗結束。

兩家的限流政策不同。Anthropic 的 acceleration limit 會在用量陡增時觸發，這支腳本同時展開大量 agent，就撞上了這道限制。

同題跑了第二次當對照（fork paced 前的原版）：約 50/107 agent 撞、46 個 verify subagent 全滅、只跑完 2/7 研究對象。這個併發問題在兩次同題測試都出現，撞限的 agent 數在 50 到 64 之間。

---

## 撞限之後，「已反駁」的 claim 都是錯的嗎

Verify 階段的邏輯：每個 claim 3 個 verify agent 投票，沒搜到反證就支持，找到反證就反駁。撞限的 agent 直接 fail，得票數歸零，claim 預設被當成「已反駁」。

我做的那份研究（LLM 評估框架七方對比）裡，Phoenix v16.3.0 的版本資訊、Braintrust Pro 方案 249 美元的定價、Ragas v0.4.3 的架構說明，都被歸成「已反駁」。paced 版重跑後，這三條全部證實為真。原版的「已反駁」清單因此混進了因限流而沒驗完的正確主張。

---

## fork 一支批次節流版

我 fork 了一支 `deep-research-paced`，只改 Verify 階段的排程。原版用 parallel(75) 一次送出，我改成每批 2 個 claim，依序跑完各批，峰值併發從 13 降到 6。兩版沿用同一個模型、同一份 prompt 和同樣的驗證票數，schema 也逐字一致。

同題、同一個 Opus 4.8 server 重跑 paced 版，結果：

- 撞限次數：0
- 25/25 claim 全票完成
- findings 數量：11（原版因為大量假死只跑出 8）
- 研究對象完成率：7/7（原版 2/7）
- 時間代價：約 20 分鐘，原版約 8 分鐘，2.5 倍左右
- token 代價：相對同題原版，在這個 session 觀察到約 1.85 倍

每批 2 個 claim 讓這次重跑避開了限流。換伺服器時，批次大小可以依各家的限流政策調整。

後來我固定用這支 paced 跨夜跑大型研究，結果又撞上另一道牆：5 小時額度。怎麼讓它自動暫停、跨段 resume 跑完，而且連額度不大的帳號也扛得起，寫在[另一篇](https://gggodlin.github.io/blog/unattended-workflow-resume/)。

---

## 為什麼從自寫 skill 轉向官方 workflow

我自己寫的 deep-research skill 有 8 個階段，會追蹤引文，也可以出 PDF。它只走一條驗證流程，找到支持證據就通過。

在官方 deep-research workflow 裡，每個 verify agent 會確認支持證據，也會用 WebSearch 找反證。3 票裡只要有一票找到夠強的反證，這條主張就被砍掉。約六成的 claim 在這個過程中被過濾，留下來的才進 findings。

我改用官方 workflow 當主力，因為**對抗式驗證的品質更高**。批次節流版保留了這個設計，重跑時也順利避開限流。兩支工具裡，只有我自寫的 skill 能輸出可追溯的 PDF，所以需要交付 PDF 時，我就用它。

---

## 附帶：自己寫 workflow 的坑

如果你想自己寫 workflow 腳本，順便附帶提一下幾個會踩到的地方：

Determinism 檢查是字串級靜態掃描，prompt 字串只要字面上含有 `Date.now` 或 `Math.random` 就被攔，不是執行時才攔。Budget 迴圈如果沒加 `budget.total &&` guard，`remaining()` 在沒有目標時會回 Infinity，有機會跑到 1000 agent 上限。Parallel 和 pipeline 的結果記得先篩 null，不篩的話後面的邏輯會在邊界 case 出問題。Meta 欄位必須是純文字常量，不能動態運算。

---

## 最後

腳本確定性是 dynamic workflows 的賣點，但一次展開多少 agent 由腳本決定之後，burst 密度問題也跟著進來了。官方設計的 75 個 agent 一次湧入，落到有 acceleration limit 的 Anthropic server，就從一個編排問題變成了 server burst 問題。

批次節流把尖峰攤到較長的執行時間，保留原有的 claim 數和驗證票數。

功能現在還是 research preview（2026-05-28 GA、2026-06-03 測試），生產可用，但要自備限流處理。這也是 Claude 內部用無限 token 驅動的功能、直接放出來的經典坑：內部開發時不會撞的限流，端到外部就現形了。
