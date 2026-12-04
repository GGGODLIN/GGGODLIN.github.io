# 方格子（vocus）：Codex 操作流程

下列文字標籤為定位線索；UI 動作須遵守主流程的快照、唯一定位器與條件等待規則。

## 平台硬規則

- 僅操作已登入的 Chrome 介面，不讀 `localStorage` 權杖或呼叫內部 API。
- 必勾「啟用整合網址 Beta」並填原站網址；公開頁實測若偶發自指（UI 已存整合網址且內容完整）屬已知波動，照實記 `vocus-self`、不重複發布。
- AI／工具類預設分類選 `軟體開發`（泛科技選 `科技`）；無圖文章選 `不使用縮圖`。

## 建稿、注入與佔位符重建

1. 開 `https://vocus.cc/`；遇「註冊/登入」或「創作」後的手機簡訊驗證皆暫停交使用者完成，不代填。
2. 在 `creatordesk` 選 `文章`（勿選 `貼文`；第一下僅 hover 時取新快照最多再點一次），等網址變成 `/new-editor/<id>`。
3. 找 `請輸入文章名稱` 以 `fill()` 寫標題並讀回；用 `set-html-clipboard.swift` 載入 `paste.html`，點唯一 `[contenteditable="true"]` 後取新快照，以系統級 `Meta+V` 貼入並核對內容簽章與絕對連結。
4. 佔位符：刪除單一 `⟦CODE-BLOCK-N⟧` 後用工具列程式碼鈕建立區塊貼入 `code-block-N.txt`；從原站擷取 `<table>` 載入剪貼簿替換單一 `⟦TABLE-N⟧`。貼錯用 `Meta+Z` 復原，禁用連點三下選取；完成後確認無任何 `⟦...⟧`。

## 三步發佈、驗證與紀錄

1. 點 `準備發佈` 進 `/publish-v2/<id>`：基本設定選分類與 `不使用縮圖`（無圖時）→ 進階設定勾 `啟用整合網址 Beta`、`fill()` 原站網址並讀回 → 權限設 `免費公開`＋`公開發佈` → 點 `確認發佈` 等「發佈成功」→ 點 `前往內容頁` 取公開網址。
2. 在公開頁通過內容硬閘，並以 `curl` 下載公開 HTML 到 `/tmp` 核對標題、末段與 `<link rel="canonical">`（精確指回原站記 `ok`，自指記 `vocus-self`），立即執行：

```bash
node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs append \
  --platform vocus --slug <slug> --url <vocusURL> --canonical <ok|vocus-self>
```
