---
title: "我以為 Opus 沒遇到麻煩，後來發現是它根本沒在報"
description: "換 Opus 一個多月沒看到 agent 回報摩擦點，我以為沒問題。grep 一下才發現，是它根本沒在報。"
tldr: |
  沒收到問題回報不等於一切正常，仰賴自律的文字規範常在切換模型後靜默失效。這篇區分哪些常駐指示綁定模型特性，並說明如何用 hook 把請求升級為 harness 層的提醒與稽核。
pubDate: "2026-06-27"
tags: ["claude-code", "hook", "model-behavior", "report-vs-reality"]
---

# 我以為 Opus 沒遇到麻煩，後來發現是它根本沒在報

前陣子 Fable 上線，我發現它很強，拿來改進 harness。但 Fable 很快被禁用，我換回 Opus——換回來一個多月，一直沒再看到 agent 回報摩擦點，我以為沒問題。

後來 grep 了一下 session 紀錄，才發現根本不是沒問題，是它沒在報。

## 「沒撞到摩擦點」這個判斷是錯的

先說背景。我在主力工作專案的 CLAUDE.local.md 寫了一條常駐指示（cascading instruction——寫進設定檔、每個 session 自動載入、靠 agent 自律執行）：每個 turn 結束前，agent 要自檢這個 session 對工作流或 harness 有沒有踩到摩擦點，有的話記進清單，等我有空一次處理。Fable 期那陣子，對談裡看得到回報、清單也在累積，我一直以為這條指示「寫了就成立」。

6/13 Fable 被禁用，我換回 Opus。到 6/18 中期 review，我回頭 grep 這段時間的 session jsonl：12 個 Opus session，0 個 turn 末尾報過清單條數。清單從 6/12 之後就 0 新增。

我先前據此判過「Opus 沒撞到摩擦點」。這個判斷是錯的，實際是「Opus 不報」。沒回報不等於沒問題，只是沒人告訴你。

## 同一份指示，不同 model 遵循度天差地別

CLAUDE.local.md 沒改、repo 沒換、harness 還是同一套，我能確認的主要變因是 model。Fable 期有回報，也有漏記。到了 Opus 期，12 個 session 全 0。

這條指示靠 agent 自己記得做，也沒有機制檢查有沒有做。在這組使用情境裡，換模型後，原本看得到的回報就停了。

## 那到底有沒有摩擦點

這裡的摩擦點指的是 agent 跑一跑讓任務變慢、變錯、需要人救場或改流程的具體卡點。為了確認「沒回報 ≠ 沒問題」到底是哪一邊，我後來跑了一輪 Stage 2 LLM finder 複查：28 個 session 跑 finder、每個發現走 3 vote 對抗式驗證，最後確認 52 條摩擦點、否決 27 條，52 條按根因歸併成 10 個 cluster。這 10 個 cluster 是：默默繞過、Bitbucket auth、CWD 持久化、write-needs-read、codex-rescue、CODEMAPS 重寫、worktree gap、STATE drift、小細節這些。

摩擦點一直都在，只是 Opus 沒報。原判「Opus 沒撞到摩擦點」就此推翻成「Opus 不報」。

## 不是所有常駐指示都失效

容易漏做的是那些寫進 CLAUDE.md 後，得靠 agent 在整個 session 裡自己記得做的事，像是每 turn 報告條數、自我審計、主動記錄摩擦點。

UserPromptSubmit hook 在每輪開頭插入提醒，Stop hook 用 grep 檢查當輪 assistant text，再寫進稽核紀錄。hook、cron 排程和人工檢查都能在 agent 沒回報時照常執行。

## hook 化把「請求」變回「指令」

我在 harness 加了提醒與稽核。一支 UserPromptSubmit hook 每 turn 開頭注入軟提醒，一支 Stop hook 不阻塞地 grep 當輪 assistant text，把「報了沒、報了幾條」附加進稽核紀錄。

兩支 hook 都有退場機制：trial 結案剪掉 active.md 對應條目時，hook 會自動停。regex 先對基準 session 跟模擬紀錄都 dry-run 過才上線。

上線後的稽核數字長這樣（以 Stop hook 的 regex 判定）：hook 前 Opus 12 session「0 個報告」，hook 上線後 14 個 Opus session 有 10 個出現報告、163 個 turn 裡 61 個可判定為已回報，大概 37%。

就 Opus 的紀錄來看，可觀測回報率從 0% 到約 37%，上線後仍有約 63% 的 turn 未被判定為已回報。稽核在 6/18 上線，Fable 期沒有同口徑的對照資料。

hook 負責提醒和稽核，回報仍要靠 agent 開口。

## 這是「沒訊號 ≠ 沒事」家族的另一個場景

這篇跟之前寫過的 [exit-0-illusion](/blog/exit-0-illusion) 是同一家族。那篇講「exit 0 不等於做對」（報告層成功、結果層另一回事）；這篇講「沒回報不等於沒問題」（觀察層無訊號、實際層有狀況）：沒訊號不代表沒事（absence of signal ≠ signal of absence）。

把「有沒有摩擦點紀錄」當「有沒有問題」的替代指標，前提是「回報指示有被遵守」。agent 不遵守回報指示時，這個替代指標直接失效，而且失效得無聲無息：沒錯誤、沒警告，清單就是不再長新條目。

這篇跟另一篇講 hook 架構的文章不同：那篇打架構反共識（本地勝雲端），這篇打認知謬誤（這套約定跟 model 綁定）。

## 帶走的東西

如果寫進 CLAUDE.md / CLAUDE.local.md 的指示靠 agent 自律，遵循度就可能隨模型改變。把提醒和檢查交給 hook、工具或外部稽核，換模型後還有機制盯著。清單沒動靜時，先查 agent 有沒有在回報。

也算是老問題了。
