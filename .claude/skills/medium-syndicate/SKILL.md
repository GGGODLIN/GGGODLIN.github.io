---
name: medium-syndicate
description: 把 gggodlin-blog 已在原站上線的文章「全文轉發」到 Medium 的代發標準流程——agent 從貼稿到按 Publish 全程操作，使用者只需必要時登入一次與發布後驗收（含 canonical 防護與轉發紀錄）。Trigger：使用者要把原站已上線的文章全文轉發到 Medium（含 `/medium-syndicate` 帶 slug）。Do not use for：分享層貼文（LinkedIn / Threads / FB 只貼摘要＋連結，不是全文轉發）、轉發到 Medium 以外的平台（方格子 / dev.to 另案）、文章尚未在原站發布（先走正常發布流程）、修改已轉發的 Medium 文章。
---

# Medium 轉發標準流程

## 核心邊界

- **代發授權**：Medium API 自 2025 起停發新整合 token，流程改走本地準備＋日常 Chrome（`mcp__lcu__js`）代發。使用者已授權代發含按 Publish（2026-06-13），僅未登入與發布後驗收需使用者出現。
- **預設手動貼上＋手動設 canonical**：不用 Import a story（會回溯原文日期並損壞程式碼區塊）；比對與推薦標籤見 [medium-mechanics.md](references/medium-mechanics.md)。
- **canonical 為硬閘**：未設好原站 `rel="canonical"` 絕不按發布。
- **`slug` 定義**：對應 `src/content/blog/<slug>.md`（非 `posts/`），對不上先 `ls src/content/blog/` 確認。

## 流程

1. **防重複與 24 小時配額檢查**：執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs check --platform medium --slug <slug>`。
   - `PUBLISHED` → 停下回報既有網址。
   - `QUEUED_DRAFT` → 草稿已備妥，跳至 Step 6 對既有草稿續做。
   - `MEDIUM_COOLDOWN` → 24 小時內已發布滿 2 篇；停下回報 `cooldownUntil`。若改走批次草稿模式（建草稿無 24 小時限制，只做到 Step 5 後記進 `docs/philip/medium-publish-queue.md`），須先請使用者確認。
   - `NEW` → 接續下一步。

2. **本地準備與原站上線確認**：
   - `node .claude/skills/medium-syndicate/scripts/medium-prep.mjs <slug>`：輸出中繼 JSON（`title`、`tags`、`canonicalURL`、`outDir`、`risks`）與程式碼檔。
   - `node .claude/skills/medium-syndicate/scripts/medium-paste-html.mjs <slug>`：自動驗證原站 HTTP 200 與自我 `rel="canonical"`、轉絕對連結／圖片、轉 TL;DR、置換佔位符並輸出 `<outDir>/paste.html` 與 `contentSignature`。原站未上線即停（`outDir` 在 `/tmp`，若隔夜被清重跑即可）。

3. **風險處置（開瀏覽器前完成）**：
   - `risks.tableLines > 0` → Medium 不支援表格；把表格改寫為條列或段落貼給使用者**拍板後**才繼續，定稿存 `<outDir>/table-rewrites.md`。
   - `risks.images` 或 `risks.codeBlocks` 非空 → 列出待上傳圖片與待重建程式碼編號及語言。
4. **開啟編輯器與注入內文**：
   - 開 `https://medium.com/new-story`；遇登入頁交使用者手動登入後再續（不代填帳密）。
   - 取 `tab.capabilities.get("cdp")`，在 `cua_repl` 直接 `fs.readFileSync` 讀 `<outDir>/paste.html`（禁模型手貼長字串或 base64）。
   - 用 CDP `Runtime.evaluate` 對 `.graf--title` 派發 `ClipboardEvent('paste')` 寫標題（等約 2.5 秒），再對 `.postArticle-content` 首個 `.graf--p` 同時帶 `text/html` 與 `text/plain` 派發 `ClipboardEvent('paste')`（禁用 `execCommand('insertHTML')`，會觸發 `"Something is wrong"` 紅條；`dispatched: false` 代表 draft-js 已接手並升為 `/p/<id>/edit`，等約 3.5 秒自動存檔）。出現紅條立即重載，紅條後編輯不會存檔。
   - **逐塊比對**：在瀏覽器內用 `DOMParser` 展開 `paste.html` 頂層區塊（含 `UL`/`OL` 各 `li`）與編輯器內所有非標題 `.graf` 文字逐塊比對，確認 `mismatchCount === 0`、外連數吻合且無錯誤紅條。45 塊以上長文偶發尾段壓縮時，選取最後一個錯合 `.graf` 補貼尾段 HTML 並重驗。

5. **佔位符重建**：無 `⟦CODE-BLOCK-N⟧`／`⟦TABLE-N⟧` 則跳過。純文字程式碼可在 `paste.html` 預先換成 `<pre>` 一併貼入；需語法高亮或表格改寫稿時，選取佔位符節點替換，並重驗 0 個 `⟦` 殘留與末段完整。

6. **canonical 硬閘（發布前必做）**：
   - 前往 `https://medium.com/p/<id>/settings` → 點 `#advanced_settings button` 展開（未展開前 DOM 無子節點）→ 勾選 `#advanced_settings input[type="checkbox"]`。
   - 若出現「Edit canonical link」按鈕先點擊（欄位預設停用）→ 鎖定 `#advanced_settings input[placeholder*="canonical" i]`（避開單選鈕），以 React 原生輸入框 setter 寫入 `canonicalURL`＋派發 `input`／`change` → 點「Save canonical link」。
   - 等 2 秒回讀 `input.value` 與 `input.disabled`，確認精確等於 `canonicalURL` 且已鎖定；不符即停，絕不進發布。

7. **填入標籤與發布**：
   - 回到 `/p/<id>/edit` 點右上 `Publish` → 依 `tags` 用 `await tab.playwright.locator('input[placeholder*="topic" i]').fill(topic)` 逐一填入最多 5 個主題標籤（LCU 拒原生 CDP `Input.insertText`），每次點選下拉建議或按 `Enter` 成標籤後再填下一個。
   - 點最終 `Publish`，等約 7 秒跳至公開文章頁。
8. **公開頁驗證與寫入紀錄**：
   - Medium 對外部 `curl` 一律回 403，直接在公開頁透過 CDP 讀 `document.querySelector('link[rel="canonical"]')?.href` 與乾淨網址（去 `?postPublishedType=initial`），確認精確指回原站 `canonicalURL`（同輪緊接轉方格子時可保留該分頁續用）。
   - 執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs append --platform medium --slug <slug> --url <MediumURL> --canonical ok --published-at <ISO+08:00> --meta "title=<標題> | content=<區塊統計> | topics=<標籤>"` 落檔並回讀驗證，最後向使用者回報公開網址、canonical 與逐塊比對結果。
