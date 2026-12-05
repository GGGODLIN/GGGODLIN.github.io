---
name: vocus-syndicate
description: 把 gggodlin-blog 已在原站上線的文章「全文轉發」到方格子（vocus，vocus.cc）的瀏覽器代發流程。Trigger：「轉發到方格子」「同步到 vocus」「把這篇或某 slug 發到方格子」「cross-post to vocus」，或 /vocus-syndicate 帶 slug。Do not use for：轉發到 Medium（走 medium-syndicate）、分享層貼文（LinkedIn / Threads / FB 只貼摘要＋連結）、文章尚未在原站發布（先走正常發布流程）、修改已轉發的 vocus 文章。
---

# 方格子（vocus）轉發標準流程

## 核心邊界

- **代發路徑**：官方零公開發文 API，內部呼叫需過期 JWT＋Lexical JSON 轉換（細節見 [vocus-mechanics.md](references/vocus-mechanics.md)），改走本地準備＋日常 Chrome（`mcp__lcu__js`）代發（使用者已授權，2026-06-13）。
- **共用準備腳本**：直接呼叫 `.claude/skills/medium-syndicate/scripts/` 下腳本，不另複製。
- **「啟用整合網址」Beta 誠實紀錄**：固定勾選並填入原站 URL；公開頁實測若指回原站記 `canonical=ok`，若退回自指 `vocus.cc`（已知 Beta 波動）照實記 `vocus-self`、不因此卡死。
- **`slug` 定義**：對應 `src/content/blog/<slug>.md`（非 `posts/`），對不上先 `ls src/content/blog/` 確認。

## 流程

1. **防重複**：執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs check --platform vocus --slug <slug>`。`PUBLISHED` → 停下回報既有網址；`NEW` → 繼續。

2. **本地準備與原站上線確認**：
   - 若 `<outDir>/paste.html` 尚未產出（`outDir` 在 `/tmp` 可能被清），跑 `node .claude/skills/medium-syndicate/scripts/medium-prep.mjs <slug>` 與 `node .claude/skills/medium-syndicate/scripts/medium-paste-html.mjs <slug>`（自動驗原站 HTTP 200 與自我 canonical、轉絕對連結避免 Lexical 解析成 `vocus.cc/blog/...`、產出 `contentSignature`）。原站未上線即停。
   - 若 `risks.tableLines > 0` 或 `risks.codeBlocks` 非空，先列出待重建區塊編號。

3. **開啟編輯器**：
   - 開 `https://vocus.cc/`（同輪剛跑完 Medium 可直接複用該分頁導航）。
   - 未登入或點右上「創作」後跳出「請完成手機驗證」彈窗 → 停下交使用者手動完成後再續（不代填帳密或簡訊碼）。
   - 取 `tab.capabilities.get("cdp")`（跨網域導航後須重取）。點擊頂欄右上角「創作」`button`（勿點導往 `/composition` 的 `<a>`，且冷導航直連 `/creatordesk` 常被導回首頁）→ 對含「文章」與「完整的編輯功能」的卡片連點兩下（第一下僅 hover）進 `vocus.cc/new-editor/{id}`。

4. **內容注入與逐塊比對**：
   - **標題**：以 `await tab.playwright.locator('textarea[placeholder="請輸入文章名稱"]').fill(TITLE)` 寫入（僅改 React 屬性不會觸發自動儲存；LCU 拒原生 CDP `Input.insertText`），等約 3.5 秒並確認 `document.title` 更新。
   - **內文**：在 `cua_repl` 用 `fs.readFileSync("<outDir>/paste.html", "utf8")` 讀取（禁手貼長 base64），聚焦 `.ContentEditable__root` 收合選區後派發同時帶 `text/html` 與 `text/plain` 的 `ClipboardEvent('paste')`（`dispatched: false` 代表 Lexical 已接手），等約 5 秒解析存檔。
   - **逐塊比對**：用 `DOMParser` 比對 `paste.html` 與 `.ContentEditable__root` 的所有 `p, h2, li` 文字及 `a[href]` 連結數，確認 `mismatchCount === 0` 且無 `vocus.cc/blog/...` 殘留。

5. **佔位符重建**：若有 `⟦CODE-BLOCK-N⟧`／`⟦TABLE-N⟧`，依 [vocus-mechanics.md](references/vocus-mechanics.md) 逐塊重建並重驗無 `⟦` 殘留。

6. **重載驗存檔與三步發佈精靈**：
   - **重載驗證（不可省）**：頂欄「已自動儲存」字樣在開新篇時即顯示、非實存證據。點「準備發佈」前先重新導航目前 `new-editor/{id}`，重取 `cdp` handle 後讀回標題與重跑逐塊比對；標題或內文變空就回 Step 4 重注，絕不進精靈。
   - 點右上「準備發佈」（已發過顯示「調整發佈設定」）進 `vocus.cc/publish-v2/{id}`：
     1. **基本設定**：無圖時點 `#coverSource-clear`（不使用縮圖）並讀回 `checked`（`true`/`false`/`unknown`）；對分類 combobox 外層容器依序派發 `mousedown → mouseup → click`（單純 `.click()` 不展開），滾動並點選「軟體開發」（技術／AI 類預設）或「科技」→「下一步」。
     2. **進階設定**：勾 `#openCanonical`（啟用整合網址 Beta），用 React 原生輸入框 setter＋`input`／`change` 事件寫入原站 `canonicalURL` →「下一步」。
     3. **權限和狀態**：維持「免費公開」，勾 `#publishMethod-public`（公開發佈）→ 底部鈕會改名為「確認發佈」。

7. **發佈與雙重驗證**：
   - 點「確認發佈」，等約 8–10 秒出現「前往內容頁」連結。
   - 開啟 `https://vocus.cc/article/<id>`，呼叫 `await tab.markDeliverable()` 保留成品分頁，讀 `__NEXT_DATA__` 確認 `status === 2`。
   - 終端機跑 `curl -sI` 與 `curl -s "<vocus URL>" | command grep -o '<link[^>]*rel="canonical"[^>]*>'` 實測 HTTP 200 與伺服器端 HTML `canonical`（精確指回原站記 `ok`，指回 `vocus.cc` 記 `vocus-self`）。

8. **寫入紀錄**：
   - 執行 `node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs append --platform vocus --slug <slug> --url <vocusURL> --canonical <ok|vocus-self> --meta "title=<標題> | content=<區塊統計> | 分類=<分類> | 縮圖=<狀態>"` 落檔並回讀驗證，最後向使用者回報公開網址、內容比對與伺服器端 HTML canonical 實測結果。
