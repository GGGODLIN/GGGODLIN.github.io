---
name: syndicate-blog-post
description: Publish an already-live gggodlin-blog article as a full-text cross-post to Medium, vocus, or both through the user's authenticated Chrome, then verify canonical and content integrity and update docs/philip/syndication-log.md. Use when the user says 分發, 轉發, 同步到 Medium or 方格子, cross-post, or invokes $syndicate-blog-post after the GitHub Pages original is live. Do not use for initial publication, social-summary posts, editing an existing cross-post, or without current-turn authorization to publish externally.
---

# 部落格全文分發

把已在原站上線的文章全文分發到 Medium、方格子或兩者。這是 Codex 的執行版本；僅共用 `.claude/skills/medium-syndicate/scripts/` 下腳本，不把 `.claude/**/SKILL.md` 當作本流程指令。

## 授權與渠道

- 僅於使用者本回合明確要求分發或同意發布時執行外部寫入；純問答或可行性詢問維持唯讀。
- 單指某平台則只做該平台；籠統說「分發／都發」時按 Medium → 方格子依序執行。
- 不修改原站文章、不改發社群摘要貼文、不走 Import a story（除非使用者明文改指）。

## 1. 解析目標與防重複

1. 確認 `<slug>` 對應 `src/content/blog/<slug>.md`（資訊不足時先核對正式文章與近期 commit，不猜測）。
2. 各平台開工前執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs check --platform <medium|vocus> --slug <slug>`：
   - `PUBLISHED` → 回報既有網址，跳過該平台。
   - `QUEUED_DRAFT` → 跳至該草稿的 canonical 與發布步驟。
   - `MEDIUM_COOLDOWN` → 24 小時內 Medium 已發滿 2 篇，回報 `cooldownUntil` 並停止 Medium（不連帶取消方格子）。
3. 執行準備腳本（若沙盒網路阻斷，依權限規則提權重試，勿誤判原站下線）：
   - `node .claude/skills/medium-syndicate/scripts/medium-prep.mjs <slug>`：取得 `title`、`tags`、`canonicalURL`、`outDir` 與 `risks`。
   - `node .claude/skills/medium-syndicate/scripts/medium-paste-html.mjs <slug>`：自動確認原站 HTTP 200 與自我 canonical、轉絕對連結與圖片、換佔位符並輸出 `<outDir>/paste.html` 與 `contentSignature`。任一上線檢查失敗即停，不先建草稿。
4. 風險處置：Medium 含表格時須先將條列／段落改寫稿交使用者**拍板**；有程式碼、表格或圖片時說明後續重建或上傳項目；平台專用暫存只放 `/tmp`，不改原 Markdown。
5. 載入剪貼簿優先用 `swift .agents/skills/syndicate-blog-post/scripts/set-html-clipboard.swift <outDir>/paste.html`（若不可用才退回 `bash .claude/skills/medium-syndicate/scripts/clipboard-html.sh <outDir>/paste.html`）。

## 2. Chrome 執行契約

1. 使用 `chrome:control-chrome` 建立或重用 Chrome 連線；禁改用內建瀏覽器、獨立 Playwright 伺服器、Chrome DevTools MCP 或讀 cookie／`localStorage`。
2. 開始前提醒使用者暫停操作 Chrome 與剪貼簿；遇登入、驗證碼或簡訊驗證即停下交使用者完成，不代填。
3. 每次點擊、填寫或鍵盤操作前須取最新 DOM 快照、建立唯一定位器（`count() === 1`）才動作；一般欄位用定位器 `fill()` 並立即讀回驗證；富文字內文才點唯一編輯區、取新快照並以系統級 `Meta+V` 貼上（勿用 `locator.press("Meta+V")`）。
4. 導航與發布須等待網址、成功訊息或按鈕狀態變更；僅用頁面端唯讀腳本檢查內容，不模擬 UI 寫入。

## 3. 內容完整性硬閘與平台流程

編輯器內與公開頁皆須通過 `contentSignature` 比對：標題、頂層區塊數、標題層級數、外連數與首尾段一致，所有站內連結指回原站，無殘留 `⟦CODE-BLOCK-N⟧`／`⟦TABLE-N⟧` 與存檔錯誤（Medium 自動將數字範圍改為短破折號等純排版正規化可於驗證結果說明；內容缺漏修不好則保留草稿並停止）。

- 執行 Medium 詳讀 [medium.md](references/medium.md)（canonical 為發布硬閘）。
- 執行方格子詳讀 [vocus.md](references/vocus.md)（`啟用整合網址 Beta` 必勾填，但公開頁偶發自指屬已知波動、不構成阻斷）。
- 預期暫停登入前，先於進度紀錄記下平台、`slug`、草稿網址／編號與最後完成步驟；跨回合續接須重列分頁並重跑 `syndicate-guard.mjs check`。

## 4. 紀錄、收尾與回報

每個平台公開驗證通過後，立即執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs append ...` 寫入 `docs/philip/syndication-log.md`（不暫存、commit 或 push 個人紀錄檔），完成全部瀏覽器驗證後保留公開文章分頁並執行分頁清理，最後回報原站與各平台網址、實測 canonical 值、內容驗證結果、跳過／暫停項目與紀錄寫入狀態。
