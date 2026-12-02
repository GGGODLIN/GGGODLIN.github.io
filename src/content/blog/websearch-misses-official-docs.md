---
title: "AI 說它查過官方文件，但它沒有"
description: "2026-05-10 實測：同一個查詢，WebSearch 回傳 10 條連結，沒有一條是官方文件專頁。瀏覽器走真實 Google 第一條就是。"
tldr: |
  結果有官方網域連結，不等於 AI 看過功能專頁。因 WebSearch 索引不透明且易漏頁，可靠解法是用瀏覽器讀真實 Google 搜尋結果交叉驗證，並用 hook 強制把關。
pubDate: 2026-05-18
tags: ["claude-code", "websearch", "fact-check", "retrospective", "report-vs-reality"]
---

# AI 說它查過官方文件，但它沒有

2026-05-10，我問 Claude Code 一件事：「現在 computer use 有沒有支援？怎麼用？」

AI 答得很篤定，引用了 Anthropic 官方 X 貼文和 Simon Willison 的直播文字稿，稱之為「官方來源」。我看了一下，覺得怪怪的，追問：「這些是官方文件嗎？你 WebSearch 拿到哪些連結？」

AI 回頭細看那 10 條連結，然後說了一句話，大意是：「你抓到了我打混。校正：那 10 條裡面沒有 `code.claude.com/docs/en/computer-use` 這條。給的官方域名連結是 `/docs/en/desktop`（Desktop app 說明頁，錯頁）和 `support.claude.com release-notes`（說明中心版本摘要）。」

我本來以為只是偶爾失手，後來把它當成查官方文件時需要固定處理的盲點。

---

## WebSearch 不給的，瀏覽器第一條就是

同一個查詢，我讓 AI 用瀏覽器導到 Google，再用 javascript 抽搜尋結果區塊的結構化資料——只取標題、網址、摘要三欄，前十幾條。第一條回來就是 `code.claude.com/docs/en/computer-use`。

WebSearch：10 條，無官方文件專頁。
瀏覽器走真實 Google：第一條就是。

要回答這個功能怎麼用，得先找到能核對用法的那一頁。

我用平常登入的 Chrome 視窗查詢。這次 Google 的排序帶有帳號和地理資訊造成的個人化差異。

我也試過直接抓搜尋結果。WebFetch google.com/search 等了 60 秒就逾時，mcp__fetch 則被 Google robots.txt 的 `Disallow: /search` 擋下，所以我改用瀏覽器讀 Google 搜尋結果。

---

## X 貼文不等於官方文件

查功能用法時，只有官方網域下的功能專頁才算官方文件，例如 `code.claude.com/docs/en/computer-use`。下面這三類就算掛著官方帳號或官方網域，都不算功能專頁，也不能當作 AI 讀過官方文件的依據：

- X/Twitter 貼文（就算是官方帳號發的）
- 說明中心的版本摘要（`support.claude.com`、`release-notes` 這類）
- 部落格文章、教學、直播文字稿（就算是 Simon Willison 寫的）

---

## 為什麼 WebSearch 排序會這樣

我翻了 Anthropic 的官方工具文件（`platform.claude.com`）。文件詳列網路搜尋工具的版本（`web_search_20250305`、`web_search_20260209`）、計價和參數，沒有交代後端搜尋來源，全文也找不到 Brave、Bing、Google、Exa 這些字。

光看這份文件，無法判斷 WebSearch 用的是哪個索引，也無法解釋這次為什麼漏了那一頁。

---

## 驗證 AI 有沒有真的看到官方文件

**用獨立的工具路徑交叉查核。** 我先用 WebSearch 快速取得 URL 清單，再用瀏覽器讀 Google 搜尋結果，擷取結構化資料，核對前幾名有沒有官方功能專頁。兩條路各有可能漏頁，排序也會變。

查官方文件時，漏掉功能專頁是容易反覆發生的問題。我後來加了一個 PreToolUse hook，在觸發 WebSearch 時同步查瀏覽器的搜尋結果，也用一個指令和一個 skill 段落把做法定下來。

如果你在用 Claude Code 或同類工具查官方文件，可以請 AI 貼出它實際讀過的功能專頁 URL，再核對網域和頁面主題。

---

也算是老問題了，只是第一次被我逮到現行的打混過程。
