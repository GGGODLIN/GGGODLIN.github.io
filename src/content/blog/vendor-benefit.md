---
title: Claude Code 換第三方模型，換到的是有條件的韌性
description: 換掉 Claude Code 的模型供應商，真正換到的是額度韌性。但這個韌性的備用方案會踩到中國模型的內容審查、靜默降級成 200K 的舊模型而爆炸——有條件的韌性。
tldr: |
  跨供應商切換的真正價值不是省錢，而是主力撞額度時有備援接手，並把研究外包給低價模型。但審查拒答常觸發靜默降級成舊版弱模型，得靠鎖死切換目標與工程防護才能守住品質。
pubDate: 2026-07-08
tags: ["claude-code", "vendor-swap", "llm"]
---

# Claude Code 換第三方模型，換到的是有條件的韌性

上一篇[代價篇](https://gggodlin.github.io/blog/cc-vendor-swap/)列了一堆坑：WebSearch 四死法、協議／功能／生態三層代價、中介層破口。讀者自然的追問是，那到底為什麼還換？

表面答案是省錢。我在 [threads 早期五模型評測](https://www.threads.com/@gggodlin/post/DYJ3TRdgdm0)寫過省流排序：deepseek V4 pro >> GLM 5.1 >= Kimi 2.6 > mimo > MiniMax 2.7，總結「年初中國模型撐不起 agent，才到年中放進調教很久的 claude code cli 裡都撐得起大部分場景了，重點是便宜到不行」。那份排名是 GLM 5.1／200K 世代的結果，本篇談的是 GLM 5.2／1M 世代。我現在做深度研究，反而是以 MiMo 為主。

## 行為透露的偏好

我另外花了工程時間，監控備用供應商的服務狀況。

我願意多做這一步，是因為主力額度用完時還有備援能接手。省錢是副產品。

## 額度用完不會死的實際場景

Anthropic 官方端點的 5h 額度（每 5 小時滾動用量上限）用完時，備用供應商可以接手，讓長 workflow 繼續跑。官方偶爾在服務吃緊時改由較弱的模型回應，這時中國模型也能撐住原本要的品質。

## 但備用方案自己也會死

額度韌性的備用方案是 CN 模型。CN 模型容易因關鍵字或政治因素觸發內容審查被拒答。我在 [threads 公開寫過](https://www.threads.com/@gggodlin/post/DYMccP8gfhw)：「終究是渾身 G 點的牆國模型，我猜是台灣國觸發了關鍵字被拒答了，真有你的 mimo🤣」。

## 審查的紅利與代價一體兩面

同一個中國模型會因敏感內容拒答，也會接下某些灰色地帶的任務。以某個付費開發工具為例，即使加錢，Claude 也拒絕協助繞過授權，中國模型則能做。這是中國模型最難被取代的一類任務。

## 靜默降級瀑布

拒答之後，備用方案還可能悄悄換成舊模型繼續回應。

這是我從送出的封包和收到的回應整理出的過程。背後的因果關係是我根據這次觀察做的推論。

1. 我叫 Claude Code 用 glm-5.2（1M context 版本，才裝得下多篇 raw 內容）去讀兩篇台灣關鍵字的 threads 正文
2. z.ai 回 HTTP 400 [1301]「偵測到潛在不安全／敏感內容」，明顯是內容審查觸發
3. 這時 Claude Code 換了一個模型名稱（`claude-opus-4-7`）重送，看起來是備援邏輯忽略了我設定的環境變數
4. z.ai 收到它不認識的 `claude-opus-4-7` 沒報錯、直接用一個舊版 GLM（`glm-4.7`）服務。glm-4.7 是同 vendor 200K context 的舊 flagship（GLM-5.2 是同系列 1M 的新 flagship，z.ai 官方有 migrate guide 從 4.7 遷到 5.2）
5. 我原本累積的 context 快接近 200K，加上系統與工具開銷超過 glm-4.7 的 200K，畫面就跳出「context window limit」
6. 每次重試走同一條路，session 就永久卡死

**「買了 1M context 卻只給 200K」**，就是我這次遇到的落差。能不能用到 1M，還得看請求會不會觸發內容審查。

如果換成舊模型後 context 超過上限，session 就會報錯。較短的 session 仍可能收到看起來正常的回應，使用者很難發現背後已經換成較弱的舊模型。

修復很土。我把重送時用的模型也鎖在同一個 GLM 版本（[cc-vendor-bridge commit 6c5dbbc](https://github.com/GGGODLIN/cc-vendor-bridge/commit/6c5dbbc)）。

這次觸發審查的是 Claude Code 即時抓取那兩篇 threads 正文。我把論述直接貼進 prompt，glm-5.2 就能正常讀寫。這篇文章就是 GLM 寫的。

## GLM 套 voice 後潤色贏 Opus 4.7

我現在用 GLM 套上自己的文體規格寫部落格，潤色和語感比 Opus 4.7 好一點。

這跟 [steal-determinism-layer](https://gggodlin.github.io/blog/steal-determinism-layer/) 那次形成反轉。那次我讓 GLM 也套上同一份文體規格跟 Claude 對打，Claude 勝在語感精準。GLM 模仿作者語氣的能力意外強，但寫出來會夾帶一些中國用語習慣（本體／配置／對口）。

後來我用 [sysprog21/zhtw-mcp](https://github.com/sysprog21/zhtw-mcp) 這個台灣用語檢測工具（教育部 1100+ 詞庫）清掉這些用語。套上文體規格、清掉中國用語後，GLM 的潤色表現才超過 Opus。

## 深度研究外包給便宜模型

我現在把大量深度研究外包給 [MiMo](https://mimo.mi.com/)（小米的 API 服務）。便宜非常多，深度研究這條線的實際體感跟 Opus 幾乎沒差，workflow 執行也穩。

用 Claude Max 20x 訂閱跑一次深度研究 workflow，會吃掉可觀比例的 5 小時額度。同一份研究外包給 MiMo，成本幾乎可以忽略，也能把訂閱額度留給貴模型該做的事。

## 有條件的韌性

換供應商讓我在主力額度用完時還能繼續做事。這份韌性的代價，在於備援觸發內容審查時，可能跟著發生靜默降級。
