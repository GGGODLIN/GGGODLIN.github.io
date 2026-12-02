---
title: "省 token 工具說能省多少，扣掉暖機費後才算數"
description: "評估省 token 的 proxy 工具時，先扣除新 session 的暖機費，再看工具最後能省下多少，以及 session 規模能否跨過回本門檻。"
tldr: |
  透過中繼代理開啟新 session，首回合就可能背上一筆未命中快取的進場成本。這篇說明為何不能只看總量降幅，而應依快取計價換算 prompt 成本、先扣進場門檻再算回本率。
pubDate: "2026-08-25"
tags: ["claude-code", "token-optimization", "prompt-caching", "proxy", "cost-analysis"]
---

# 省 token 工具說能省多少，扣掉暖機費後才算數

我這次先算一件容易被忽略的事：把 Claude Code 指到自訂 base URL 的 proxy 後，每一場新 session 可能會先背一筆進場成本。

在這組對照裡，我把這筆進場成本稱為暖機費。工具實際省下的量不夠高，或 session 太短，整場工作到結束都可能還在填這筆費用。

> **省流**
>
> - 拿 [Headroom](https://github.com/chopratejas/headroom) 本機試跑量到的 15.6% token 縮減比例做假設，成功回本的 session，其回本點中位數是累積處理約 323.5K context tokens；541 個 sessions 中有 66.5% 回本。
> - 如果 [pxpipe](https://github.com/teamchong/pxpipe) README 宣稱的 59%／70% 能等比例轉成 prompt 成本節省，回本點中位數約為 103K／76K，約 96% 的 sessions 回本。

## 這組測試的暖機費從哪裡來

這組三回合對照使用同一個帳號和同一台機器，比較 Claude Code 2.1.241 搭配 Sonnet 5 時，直連與純轉發 proxy 的用量。

先前實測 Headroom v0.36.4 時，它的 proxy 與關閉壓縮的純轉發模式都重現了同類首回合成本。兩種模式的用量與成本相同，差異出現在走自訂 base URL 的路徑時。

本文的 0.0951 美元取自下方的純轉發對照。那次 Headroom 試跑沒有做同一 session 的三回合對照，我也沒有實測 pxpipe。

同一個 session 連續送出三次請求，API 用量裡的 `input_tokens` 是：

- 直連：`2 → 2 → 2`
- Proxy：`15,003 → 47 → 47`

這個欄位記錄每次請求中未命中快取的輸入量。約 15K 的未快取輸入集中在首回合。完整用量也顯示，第二回合有一次快取寫入，第三回合進入穩定狀態。

三回合合計後，直連按 Sonnet 5 API 牌價換算的 prompt 成本約為 0.2401 美元，proxy 約為 0.3352 美元，差額約 0.0951 美元。依照 2026-08-25 的 [Anthropic 牌價](https://platform.claude.com/docs/en/about-claude/pricing)，一般輸入每百萬 token 2 美元、快取讀取 0.20 美元、5 分鐘快取寫入 2.50 美元、1 小時快取寫入 4 美元。這筆 API 等值估算只計 prompt 成本。

在這組對照裡，工具後續省下的 prompt 成本，要先超過這 0.0951 美元才有淨節省。

## 我自己的 session 有多少能回本

我從自己過去 30 天的紀錄中，篩出 541 個符合條件的 session：至少有三次請求、相鄰中斷不超過一小時、沒有 context 重置，而且快取欄位足以計價。

每次請求的輸入與快取用量先依 Sonnet 5 牌價換成 prompt 成本，再假設工具能等比例省下其中一部分。我用純轉發對照的 0.0951 美元作為 541 個 session 共用的暖機費，每個 session 扣一次。累積省下的成本第一次達到或超過暖機費時，就是回本點。

第一個假設來自 Headroom 基礎函式庫的本機試跑。這次試跑涵蓋 47 筆工具輸出，共壓掉 15.6% token。我再假設這 541 個 session 都能省下 15.6% 的 prompt 成本。

在這個情境中，360／541，也就是 66.5% 的 session 能在結束前回本。這 360 個回本的 session，其回本點中位數約為累積 323.5K prompt tokens。一半較早回本，一半較晚，另外 181 個 session 到結束仍沒回本。

第二個假設來自 pxpipe README 自報的端到端省幅。若 59% 能等比例轉成 prompt 成本節省，96.3% 的 session 回本，回本 sessions 的累積 prompt token 中位數約 103K；若省幅是 70%，回本比例為 96.7%，中位數約 76K。

Headroom 本機試跑的比例以工具輸出為分母，pxpipe README 宣稱的比例則涵蓋端到端用量。把這兩組比例放進同一個模型，可以看出不同假設省幅下，暖機費如何影響回本門檻。

## 先扣暖機費，再看最後省多少

先算工具實際省下多少 prompt 成本，再扣掉接 proxy 多花的暖機費。同一段 context 可能被重讀多次，一般輸入、快取讀取與快取寫入的價格也不同，所以要依用量類型分開計價。

工具寫省多少，使用者要算扣完暖機費後還剩多少。
