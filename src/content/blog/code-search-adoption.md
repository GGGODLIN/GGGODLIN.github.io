---
title: "裝了一堆 codebase 搜尋工具，agent 幾乎都不用"
description: "兩個月在一個 codebase 上前後評估了 8 個程式碼搜尋工具，前 7 個 agent 幾乎都不主動用。工具有沒有能力，跟它會不會被 agent 用起來，是兩件不同的事。"
tldr: |
  有能力不等於會被選用，agent 對陌生 MCP 工具預設保守。這篇拆解採用、脈絡效率與工具效能三軸框架，說明如何用專案指令配輕量工具打破僵局，並附實測過關的 [semble](https://github.com/MinishLab/semble)。
pubDate: 2026-05-31
tags: ["claude-code", "mcp", "code-search", "tool-adoption"]
---

# 裝了一堆 codebase 搜尋工具，agent 幾乎都不用

兩個月，一個工作 repo，我前後評估了 7 個程式碼搜尋 / 探索 MCP 工具。其中 3 個真的裝起來跑過，另外 4 個評估完就否決了。

裝起來的那幾個，索引都建好了、功能也正常。但 agent 幾乎都沒在用。它退回 grep（內建的關鍵字搜尋）的次數，比動用這些工具還多。

我一開始覺得是工具不行。後來我才把焦點轉到 agent 怎麼選工具。

---

## 三戰三敗，然後我才搞清楚問題在哪

真的裝起來、不給任何提示裸測的，有三個：

**claude-context**（[zilliztech/claude-context](https://github.com/zilliztech/claude-context)，走向量語意搜尋）：翻過 1206 個對話的紀錄，索引建好了（489 個檔案、5566 個程式碼片段），搜尋功能總共被呼叫 23 次，23 次全回「找不到結果」，命中率 0%。我後來把它移除了。

**context-mode**（[mksglu/context-mode](https://github.com/mksglu/context-mode)，沙盒執行 + 全文檢索 + 輸出壓縮）：裝了 5 天、132 個對話，真正被用到 0 次。還附帶一個事故：它留下 18 個沒收乾淨的背景行程，其中兩組卡進無窮迴圈、分別吃掉 98%、99% 的 CPU，整台機器負載飆高，移除之後系統負載直接砍半。工具沒裝成，倒是多除了一輪錯 🤣

**codegraph**（[colbymchenry/codegraph](https://github.com/colbymchenry/codegraph)，走 AST 語法樹圖譜路線）：不給任何提示時，3 個對話裡 64 次操作 0 次用它。後來我加了引導提示叫它優先用，最好的場景也只爬到大約 14%（8/55），ClojureScript 那邊仍是 0/16。

三戰三敗，沒一個真的派上用場。

這時候我的第一反應是：「演算法選錯了吧，換個範式試試？」

---

## 問題不是工具爛，是 agent 對不熟的工具天生保守

codegraph 加了引導，選用率最高到 14%，agent 只用了基本的符號搜尋。

codegraph 官方主打「省 92% 操作次數」，這個數字全部來自進階關係查詢（找呼叫者、被呼叫者、影響範圍）。這些查詢在我的測試裡被用了 0 次。

在這個 repo 的測試裡，面對陌生的 MCP 工具，agent 多半沿用熟悉的 grep 和直接讀檔。

剩下 4 個（[code-review-graph](https://github.com/tirth8205/code-review-graph)、[repomix](https://github.com/yamadashy/repomix)、[codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp)、[repowise](https://github.com/repowise-dev/repowise)）我在評估階段就否決了。理由各不同，有的功能和內建工具重疊，有的程式本身不穩，有的試跑時發現主打功能在這個 repo 沒有資料。看過前三個的結果，我也懷疑光換演算法能不能改變 agent 選工具的習慣。

這 7 個工具評估下來，我還沒找到一個能在日常工作裡被 agent 自然用起來的。

---

## 採用率才是 agent 工具的真跑分，但主流跑分都沒在量

到這裡，我才發現自己其實量錯了東西。

主流的程式碼搜尋評測，像 CodeSearchNet、[CoIR](https://arxiv.org/abs/2407.02883)，比的是檢索品質（recall、MRR、NDCG 那些指標），看的是「找得準不準」；另一類 agent 工具呼叫的評測，像 BFCL、τ-bench，比的是「呼叫對不對、任務完不完成」。2026 年 5 月還有一篇論文叫 [Is Grep All You Need?](https://arxiv.org/abs/2605.15184)，比的也是 grep 跟向量搜尋的品質差距。

這兩類跑分都沒量「一個可選的工具，agent 到底會不會主動拿起來用」。semble 對外主打的則是「比 grep 省 98% token」。

社群裡也常看到 agent 對陌生 MCP 工具保守、退回 grep 或 CLI 的現象：[ast-grep 的維護者](https://ast-grep.github.io/blog/ast-grep-agent.html)記錄過 Gemini 寧可自己編 CLI 指令、也不用它提供的 MCP 工具；[Hacker News](https://news.ycombinator.com/item?id=47715000) 上也吵過 MCP 跟 CLI 工具到底該怎麼選；上面那篇論文同樣談這件事。根因大致兩個：模型對 grep 這種老工具太熟，加上沒有明確指令叫它換工具（工具一多，光把每個工具的說明塞進對話，就開始拖累判斷）。

我真正卡住的是「agent 會不會先想到要用它」。要回答這個問題，得量採用率。

---

## 第 8 個工具：semble 怎麼突破的

semble（[MinishLab/semble](https://github.com/MinishLab/semble)，用一種輕量的靜態語意嵌入模型）是第 8 個工具，也是第一個真的被用起來的。

全期被呼叫 33 次（其中 32 次是搜尋），跨 8 個對話。把刻意做的對照測試扣掉之後，真正日常工作裡自然用到的是 25 次、跨 6 個對話（5/22 到 5/28）。這 6 個對話裡，有 2 次它是 agent 第一個動手就拿的工具，而且沒有一個對話完全忽略它。這是前 7 個工具從來沒出現過的數字。

有一次我靠它找到相關檔案，改好一個橫跨前後端的篩選 bug。PR 合併進主線，修改也上線了。

這次能用起來，有兩個條件同時成立。前 7 個工具的評估讓我看清楚這一點。

一個是工具本身夠好用：靜態語意嵌入，純 CPU 就能跑、不用另外架服務，檢索品質到了夠用的門檻。

另一個是採用槓桿：在這個 repo 的 `CLAUDE.local.md`（Claude Code 會自動讀、但不進版控的本機指令檔）裡寫一句話，叫 agent 優先用 semble 取代 grep 做概念搜尋。

我原本三招一起上（工具本身 + 指令 + 再包一層 subagent），結果 subagent 那條 0 次派工，砍了。最後留下來的是「工具 + 指令」。

---

## 誠實面對 token 數字

以讀入整個檔案為基準，semble 的儀表板回報省了 96% token，累計大約 140 萬。

我早期做過一組對照實測：用 semble 的那組花 $4.06，沒用的那組 $5.93，費用省了大約 32%。

semble 對外標語講的「比 grep 省 98%」用的是第三個基準，和 grep 比。

我留下 semble，主要是因為它能用同一個概念跨語言找程式碼。

這個 repo 是後端 ClojureScript、前端 TypeScript 的混合 codebase。我用一句自然語言描述概念去查，semble 一次就撈到跨兩個語言的相關檔；換成 grep，得先知道確切的函式或變數名稱，還要分語言各搜一次。

舉幾個實際的：有一次要找一個「延遲後重試」的背景任務，它的檔名裡根本沒有「retry」這個字，grep 搜不到，semble 靠語意就命中了。還有一次問某個功能在哪，它直接同時點出前端的元件和後端的對應檔。連中英混著查都行（中文描述操作 + 英文 API 名混在一起）。

---

## 評這類工具，我現在會把三件事分開

評估過 7 個工具之後，現在再看這類工具，我會拆成三個獨立的軸：

**採用軸**：agent 會不會自發選用。在我測的情境裡，agent 很少自己選陌生工具。專案指令檔（`CLAUDE.md` / `AGENTS.md`）裡的一句明確指令，可以引導它優先選用。

**脈絡效率軸**：搜尋過程的中間結果會不會塞爆主對話。解法是用一個 subagent 包起來，中間結果留在 subagent 那邊，主對話只拿回一份摘要。

**工具效能軸**：檢索品質、速度、索引成本。槓桿是工具本身的設計。

subagent 能減輕主對話的負擔，採用仍取決於 agent 會不會派工。派 subagent 和用 MCP 工具一樣，agent 得先看說明再決定。派出去又收不回來，面對陌生的 subagent，派工門檻更高。semble 那條 subagent 的派工次數是 0。

官方頁面的檢索品質和 token 節省數字，量的是工具效能。前面 7 個工具的評估讓我明白，要看 agent 會不會用，得另外看選用紀錄。

---

## 我自己設計這個實驗時，也犯了同一個錯

我在設計 semble 這輪測試時，第一版的對照組本身就掉進了整篇在講的坑：我只「把工具裝著、開好」就開始測，沒有寫那句叫 agent 優先用它的指令。

前面三個工具已經各測過一次。有的 0 次選用，有的每次查詢都落空。後來被提醒，我才把明確指令加進測試，觀察 agent 加了指令之後會不會用它。

---

## 收斂成兩件事

我最後留下的組合是夠輕、檢索品質過關的工具，再加一句明確的專案指令叫 agent 優先用它。

裝了工具就等 agent 自己去用，這事通常不會發生。

供大家參考。

