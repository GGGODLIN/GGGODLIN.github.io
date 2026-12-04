# gggodlin-blog

個人技術部落格的寫作工作區與 Astro 6 網站本體，正式站位於 `https://blog.gggodlin.com`（不含主站 `gggodlin.com`）。

## 目錄結構

| 目錄 | 用途 |
|---|---|
| `src/` | Astro 6 網站本體與正式發佈文章（`src/content/blog/<slug>.md`） |
| `tests/` | 契約測試與編輯規則檢查（`npm test`、`npm run check`） |
| `style/` | Voice 蒸餾語料與風格基準檔 |
| `inventory/` | 歷史選題盤點報告 |
| `posts/`、`docs/philip/` | 個人草稿、素材與私人帳本（`.gitignore` 排除，不進公開庫） |
