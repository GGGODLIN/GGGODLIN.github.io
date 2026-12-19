# gggodlin-blog 專案規則

> 個人技術部落格＋voice 蒸餾專案，產出物本質是繁體中文寫作，中文品質是第一級正確性。
> 可機械驗證的規則（`tldr` 長度／句數／禁數字／禁套話、標題長度與禁冒號、正文禁踩坑詞／「判準」／19 組陸語／免責小標、canonical tag、系列連通與文章總數契約）已由 `src/content.config.ts` 與 `npm test`（`tests/editorial-lint.test.ts` 等）強制執行；本檔只保留無法機械判定的原則與人工授權停點。

## 中文品質與反晶晶體（硬閘）

- 正式定義見全域 `~/.claude/output-styles/Explanatory.md` 的「不翻清單」與「反晶晶體」，本專案將其升級為硬閘：任何產出的 `.md` 單句內出現三個以上該翻沒翻的英文詞即重寫，交付前反問「能翻嗎？翻了更自然嗎？」。
- 派出去的每個 subagent prompt 必須把反晶晶體原文規則塊嵌進去（不可假設 subagent 繼承全域規則）。

## Voice 語料邊界

- `style/voice-profile.md` 是 blog 主基準；`style/voice-profile-cc.md` 與 `style/voice-profile-line.md` 僅作語域目錄查核語感真實性，**不可直接搬進 blog**。
- `style/reference/` 為外部對照組，不可覆蓋使用者自己的 voice；要求「從原始資料」重蒸時從 `style/*-raw/` 重做，不從既有 `voice-profile*.md` 疊加。

## 選題、查核與校稿隔離

- **選題白話簡介**：對話層提候選與在 `docs/philip/blog-candidates-*.md` 新增條目（`> **白話**：...`）時，附 2–3 句圈外人也聽得懂的白話說明（講清發生什麼事、為何值得寫）。
- **事實查核與校稿帳本**：Phase 1 查證即時寫入 `docs/philip/factcheck-log.md`（宣稱／判定／來源／日期）；Phase 1.5 純 AI 校稿的事實修正記 `factcheck-log.md`、編輯語氣修正記 `docs/philip/proofread-log.md`，兩者同步折回 `posts/<slug>-MATERIAL.md`。Phase 2 voice 版只讀校正後 `MATERIAL`，**永不讀純 AI 校稿稿**（純 AI 版保持原樣作 Phase 3 對照標本）。

## 無法機械判定的編輯與敘事判斷

- **標題與 `tldr` 語意邊界**：數據與背景限定放 `description` 與首段，不塞進大標；`tldr` 只寫核心理念與方法論骨架，不復讀大標、不寫個案細節或除錯過程。
- **正面選題與冷靜實證敘事**：選題推薦、大綱、開場與正文優先正面方法論、架構演進與工程取捨，走「待驗問題 → 方法 → 對照結果 → 決策邊界」，不推也不把內容寫成「自打臉／裝了又拆／戲劇化反轉／踩坑」故事；單次小除錯不進大綱與 `MATERIAL §3`。
- **去無意義防禦**：採正向主動敘事，避免連續否定與中途疊甲。未量測／不宣稱的項目視為 `MATERIAL §3.1 禁止主張`（不宣稱即合規，不另立免責段）；僅影響既有主張適用邊界的 `範圍修正` 壓成一句或集中文末交代。
- **工具首次具名附連結**：發佈正稿首次具名提及具體專案／套件／工具／repo 時，附已查證的完整公開連結 `[name](URL)`（後續再提不重複，歸檔版不回溯補）。

## Tier 頁文案

- **寫成第一次推出**：Tier 頁（`src/pages/tier.astro` 與 `src/data/tier-*.json`）的所有文案（短評、解讀、說明）都寫成像第一次推出：不用「新加入、前 N 款、接替、換代、舊版」這類字；加模型時，只能靠新舊比較才成立的解讀就不放。
- **不寫讀者用不到的後台處理過程**：例如交卷檔案出狀況、補考怎麼處理；會影響讀者解讀數字的計分規則照留。模型名稱裡的版本號不算後台細節，例如 DeepSeek 用發布日期當版本號，名稱裡的「1214」要保留。

## 站台鎖定決策

- 視覺鎖定 `anthropic-warm`，不提改版；Theme switcher 永久留站當展示；舊 2020 骨架的 `master` 分支保留不刪。Astro 6 發佈陷阱查記憶 `feedback_astro6_publishing_traps_2026_05_17`。

## 人工授權停點與發布接續

- **新 tag 核准**：若文章需要 `src/data/tag-registry.ts` 尚未收錄的新 tag，先停止發布，向 top-level user 說明 ID、label、維度、意思與邊界，取得當回合明確核准後才改 registry 與文章 frontmatter（先改 registry 過測試不算同意）。
- **發布前驗證**：新文章放進 `src/content/blog/` 後，依 `npm test` 失敗清單同步更新契約與 `src/data/series-catalog.ts`，跑 `npm test && npm run check` 全綠再提交。
- **原站放行與雙平台轉發**：原站 `git push` 與後續全文轉發（GitHub Pages → Medium → 方格子）一律在 localhost gate 過目放行後才執行，不得偷跑。原站上線驗過後主動接續 `medium-syndicate` 與 `vocus-syndicate`（單次指令明說只推原站則跳過）；防重複、Medium 24h 上限（2 篇，滿額進草稿佇列）與落檔交由 `syndicate-guard.mjs` 執行。
