# Medium 轉發機制參考（2026-06-13 查證）

詳情記錄於 `docs/philip/factcheck-log.md` FC-055～061。

## 兩條路徑對照

| 面向 | 手動貼上（預設） | Import a story |
|---|---|---|
| canonical | 手動設（進階設定） | 自動設 |
| 發布日期 | 當天 | 回溯為原文日期 |
| 平台分發 | 正常 | 吃虧（演算法偏好新文） |
| 程式碼區塊 | 可控重建 | 第三方解析易變形 |
| 入口 | `medium.com/new-story` | Stories 右上 Import a story |

僅使用者指定匯入時才走右欄；預設一律手動貼上。

## 已查證事實基準

- **API 停發**：自 2025 起停發新整合 token，不收新整合（[API Importing](https://help.medium.com/hc/en-us/articles/213480228-API-Importing)）。
- **Import 副作用**：自動設定 canonical 並回溯原文日期（[Importing a post](https://help.medium.com/hc/en-us/articles/214550207-Importing-a-post-to-Medium)）；第三方解析可能失敗導致空白頁（[Trouble importing](https://help.medium.com/hc/en-us/articles/360033931713-Trouble-importing-content-using-the-import-tool)）。
- **手動 canonical 路徑**：[Set a canonical link](https://help.medium.com/hc/en-us/articles/360033930293-Set-a-canonical-link)（新版「Customize canonical link」、舊版「More settings → Advanced Settings」）。
- **原生程式碼與表格**：原生程式碼區塊支援主流語法高亮（` ``` ` 觸發），不支援表格（須轉條列、段落或截圖）。`<pre>` 貼上自動轉換行為不穩，實作以編輯器重建為準。

## 標籤對照建議

依文章內容從 prep 輸出的 `tags` 對應挑選，上限 5 個。常用高觸及英文標籤：`Claude`（或 `AI`）、`Programming`、`Artificial Intelligence`、`Software Development`、`Productivity`（英文標籤分發池明顯大於中文）。
