# 方格子（vocus）機制參考（2026-06-13 查證）

## 內部發文 API 序列（為何不走程式化）

官方零公開 API 與文件（`api.vocus.cc/api/*` 皆逆向得知）。驗證需 `localStorage` 的會過期 JWT（`Authorization: Bearer <JWT>`），發佈需依序呼叫：點「文章」建 `{id}` → `PATCH /api/articles/{id}/draft`（內容須轉成 Meta Lexical JSON 節點樹，最大成本）→ `PATCH /api/articles/{id}` → `PATCH /api/articles/{id}/mentions` → `PATCH /api/articles/{id}/status/2`（實際發佈）。公開讀取端點（`GET /api/article/{id}`）不回傳整合網址欄位。對小量手動轉發而言，走編輯器自動轉換成本遠低於自維護非官方序列。

## Lexical 編輯器細節

- 入口：右上「創作」→ `creatordesk` →「文章」（`vocus.cc/new-editor/{id}`）；「貼文」為輕量短文不適用。
- 貼上渲染 HTML 可保留 `<a>`、`<h2>` 與段落結構；程式碼與表格須在貼上後用工具列「程式碼」按鈕或獨立表格片段逐塊重建並目視核對。

## 發佈精靈三步欄位與分類清單

進 `vocus.cc/publish-v2/{id}`（右上「準備發佈」／「調整發佈設定」）：

1. **基本設定**：標題、分類（必填）、摘要（自動擷取 150 字內）、縮圖（可選「不使用縮圖」）。
2. **進階設定**：含**啟用整合網址 Beta**（canonical）、自動目錄（預設勾）、標記 AI 輔助等開關。
3. **權限和狀態**：內容收費（免費公開／付費限定）、發佈狀態（公開發佈／私密發佈）。

**完整 31 個分類**（AI／工具／Claude Code 類預設「**軟體開發**」，泛科技選「**科技**」）：
政治與評論、Web3、國際、電影戲劇、投資理財、職場、閱讀書評、創作、ACG 動漫遊戲、文化生活、圖文插畫、旅行美食、音樂藝文、寵物、親子與教育、學習、色格子、運動、設計、美妝保養、BL、小說、百合、健康、商業、**軟體開發**、情感、自我成長、神秘力量、**科技**、烹飪。

## 整合網址（canonical）歷史基準

- 早期（2026-06-13）實測勾選並填原站網址後，即時 `curl` 與 Googlebot 抓取到的 `<link rel="canonical">` 仍自指 `vocus.cc/article/{id}`；使用者知情後仍拍板全文轉發（觸及優先於排名），並照填以保留設定。
- 2026-10 起抽查多篇公開頁 SSR 已開始輸出原站 canonical，但該功能仍標 Beta，發佈後固定以 `curl` 實測並如實記錄 `ok` 或 `vocus-self`。
