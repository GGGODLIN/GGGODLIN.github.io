---
name: material-first-writing-core
description: Manually run a material-first Traditional Chinese article workflow that creates a neutral evidence skeleton, obtains author approval, produces isolated style variants, compares them locally, and gives the selected draft a fresh-reader review. Use only when the user explicitly invokes `$material-first-writing-core` for a substantial article or multi-voice comparison; do not use for publishing, syndication, minor copyedits, translation, or formatting-only work.
---

<!-- 本檔在契約測試底下：.claude/skills/material-first-writing/scripts/tests/publication-boundary.test.sh -->

# Material-First Writing Core

以語氣中性的 MATERIAL 作為唯一內容真相源，各自從 MATERIAL 生成隔離的文體版本；禁止拿已發布文章、舊稿、校稿稿或任一文體版當作另一版的寫作來源。

## 核心邊界

- 只處理目前專案與使用者明確指定的本機來源，不讀寫 Claude memory、session、wiki 或隱藏個人紀錄。
- 只產出素材、草稿、比較頁、審閱結果與本機預覽；禁止發布、轉貼、commit、push、建 PR 或更動外部服務。
- 產物只寫進使用者指定或既有草稿目錄（路徑不明先確認），不自行移動或刪除既有文章。
- 禁複製來源文章散文句；獲准參考舊稿時只抽取可追溯事實、決策與論證結構；隨時間變動且未重驗的主張須標日期與「未重驗」。

## 1. 建立中性 MATERIAL

盤點授權來源並依 [MATERIAL-template.md](assets/MATERIAL-template.md) 分開記錄已驗證事實、作者陳述、推論與缺口（有文風或成稿節奏的句子一律改回條列素材）；缺動機、取捨或體感時先訪問作者並覆述確認。後續新事實與決定須先回填 MATERIAL，再改草稿。

## 2. 作者審查閘門

將素材充足度、未驗證／矛盾／敏感主張、待答問題、跨版共通取捨、版本數與各版文體規格呈報使用者，**取得明確放行**並把拍板寫入 MATERIAL「0. 共通定調」後，才進入寫稿（未放行前絕不試寫）。

## 3. 產生隔離文體版本

每版必使用**使用者指定的該版本完整文體規格**（不自行精簡或衍生），並派發獨立的全新 Codex subagent（不釘固定模型），只傳入完整 MATERIAL、該版完整規格與輸出路徑，禁止讀取舊稿、其他版本或中性可讀稿；須獨立覆蓋核心論證且不新增事實。若無法啟用隔離 subagent，須先告知隔離強度下降再逐版獨立撰寫。

## 4. 本機比較與選版

呼叫 `scripts/build_review_html.py`（只依賴 Python 標準函式庫且無外部網路／CDN，輸入文章須在專案根目錄內）生成離線比較 HTML，交使用者選定單一版本或明確混合方式，不代為定案。

## 5. 新讀者盲審與最終預覽

使用者選版後，派全新 Codex subagent 唯讀審閱（僅讀選定稿，隔離 MATERIAL、文體規格、其他版本與專案背景），依目標讀者輪廓列出看不懂、因果模糊、順序不順或前後矛盾處（附短片段與疑問，不直接重寫）。主 agent 逐項核對 MATERIAL 與授權來源，缺依據就問作者，成立的新事實先回填 MATERIAL 再依授權修訂選定稿，並更新比較頁並列選定稿與修訂稿（專案預覽指令僅於使用者要求時執行）。

## 交付

回報 MATERIAL、各版本、比較頁與選定稿路徑，以及審查閘門拍板、盲審問題處置與未驗證主張；明確確認未執行發布、外部貼文、commit、push 或 Claude memory／session 寫入。
