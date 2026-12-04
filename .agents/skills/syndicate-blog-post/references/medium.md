# Medium：Codex 操作流程

下列文字標籤為定位線索；UI 動作須遵守主流程的快照、唯一定位器與條件等待規則。

## 平台硬規則

- 24 小時上限 2 篇；遇限制改留草稿排隊，不繞過。
- 預設手動建新文章，不走 Import a story；發布前必設原站 canonical，發布後須在瀏覽器內實讀驗證（Medium 對命令列抓取不穩定）。

## 建稿、注入與 canonical 硬閘

1. 開 `https://medium.com/new-story`（登入頁則暫停）。用定位器 `fill()` 寫入標題並讀回，等網址升為 `/p/<id>/edit`；失敗最多重開分頁重試一次。
2. 用 `set-html-clipboard.swift` 載入 `paste.html`，點唯一內文區後取新快照，以系統級 `Meta+V` 貼入；等自動存檔後驗內容簽章與錯誤紅條（首段被吸進標題則重建草稿）。以原生程式碼區塊或已拍板條列替換佔位符並重驗。
3. 從三點選單進 `More settings` → 展開 `Advanced Settings` → 勾 `This story was originally published elsewhere` → 若欄位停用先點 `Edit canonical link` → `fill()` 寫入 `canonicalURL` → 點 `Save canonical link`，等成功訊息並讀回欄位值；未成功不進發布。
4. 點 `Publish` 進設定，依 `tags` 選最多 5 個標籤（建議：`Claude`、`Artificial Intelligence`、`Software Development`、`Programming`、`Productivity`），逐個填入按 `Enter` 確認標籤膠囊後，確認 canonical 提示仍在再按最終 `Publish`。

## 公開驗證與紀錄

在公開頁驗證 `link[rel=canonical]` 精確等於原站網址且通過內容硬閘後（不符則回設定修正），立即執行：

```bash
node .claude/skills/medium-syndicate/scripts/syndicate-guard.mjs append \
  --platform medium --slug <slug> --url <MediumURL> --canonical ok --published-at <ISO+08:00>
```

（若因 24 小時上限只建草稿，將草稿網址與待發日期記進 `docs/philip/medium-publish-queue.md`。）
