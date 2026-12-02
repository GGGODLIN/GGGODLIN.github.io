---
title: "下架八個月的惡意 extension 還躺在我硬碟，bumblebee 抓到了"
description: "一個下架八個月的 GlassWorm 惡意 extension 還躺在我硬碟上，被 bumblebee 掃出來。市集下架、編輯器自動更新、傳統掃描型工具都擋不住，只有掃磁碟實際安裝狀態才抓得到。"
tldr: |
  市集移除、自動更新與依賴掃描，都管不到早已凍結在本機的惡意擴充套件。這篇介紹 [bumblebee](https://github.com/perplexityai/bumblebee) 掃描磁碟狀態比對威脅目錄的機制，並釐清情報時差與輪換 token 的能力邊界。
pubDate: 2026-06-07
tags: ["security", "supply-chain", "vscode-extension", "bumblebee", "tool-adoption", "trial-review"]
---

# 下架八個月的惡意 extension 還躺在我硬碟，bumblebee 抓到了

今天例行跑本機分析，[bumblebee](https://github.com/perplexityai/bumblebee) 跳出兩個 critical 命中，同一顆 extension、VS Code 跟 Cursor 各一路徑。

命中的是 sissel.shopify-liquid 這個 Shopify Liquid 語法的 VS Code extension，我平常在寫 Shopify 主題模板時會用到。一查才知道，這是 [GlassWorm](https://www.koi.ai/blog/glassworm-first-self-propagating-worm-using-invisible-code-hits-openvsx-marketplace) 首波受害的七個 extension 之一，2025 年 10 月就被點名，算起來在我硬碟上大概躺了八個月左右。

沒想到一個「我以為上次掃沒問題」的 extension，在今天的 catalog 更新後直接跳 critical。

## 先說 GlassWorm 是什麼

它是 VS Code 生態第一個會自我傳播的蠕蟲，Koi Security 2025 年 10 月命名。攻擊邏輯不複雜，但藏得很深：惡意碼藏在人眼看起來像空行的不可見 Unicode 字元裡，JavaScript 解譯器照樣執行，靜態分析卻看不到。

真正棘手的是它會擴散。extension 裝進去之後，它會偷 NPM、GitHub、Git 的認證憑證，加上四十幾種加密貨幣錢包 extension 的資料，然後用偷來的憑證去感染這個開發者發佈的其他 extension，一個傳一個地傳下去。

首波最後牽到七個 extension、累計約三萬五千次下載，之後又有第二波、第三波繼續演化。

## 三個反直覺的地方

第一，市集下架只阻止新安裝。VS Code 跟 Cursor 會保留已安裝的本機副本。

第二，VS Code 的自動更新只往版號更高的方向走，不會自動降版。sissel.shopify-liquid 的情況是，本機這顆 4.0.1 被多個公開來源列為惡意版本，而它的版號又高於 registry 目前現存的最高合法版。編輯器看到版號「已是最新」，就不動了。孤兒版就這樣凍在硬碟上。

第三，常見的掃描型工具，像 npm audit、Snyk、OSV、Dependabot 這類，它們掃的是依賴清單比對 CVE 資料庫。一顆已安裝、但資料庫還沒收進惡意版本紀錄的 extension，它們基本上看不到。加上不可見 Unicode 讓靜態分析也視為空白。結果就是，市集端防禦和傳統掃描工具一起失效，惡意 extension 靜置在硬碟上幾個月都沒有訊號。

這三個洞疊在一起，我才真的懂為什麼非得掃磁碟不可。

## bumblebee 補的就是這個盲區

它掃描本機磁碟，把實際安裝的項目拿去和威脅情報 catalog 比對。「生態＋名稱＋版本」三個欄位都吻合才算命中。

早已下架、卡在本機的版本，只要進了 catalog，掃一次就找得到。

可以跨的生態不只 VS Code extension，npm、PyPI、Go、RubyGems、Packagist 都掃，也支援 MCP 跟瀏覽器 extension。目前的 catalog 有 931 條威脅情報，涵蓋 npm 蠕蟲、偽造套件名（typosquat）、認證憑證竊取、加密貨幣竊取、RubyGems 與 Packagist 惡意套件、編輯器 extension 蠕蟲，光 GlassWorm 一家就列了兩百多條惡意版本紀錄（每條以「生態＋名稱＋版本」為單位）。

## 接進每日分析的這兩週

我是在五月底把 bumblebee 接進每日本機分析，當成裡頭的一個偵測頻道。

三次掃描的數字放出來比較直觀：五月二十四日啟動那天，catalog 626 條，掃過約六萬七千個套件，0 findings。五月三十一日，catalog 654 條，掃過約六萬七千個套件，還是 0 findings。六月七日今天，catalog 931 條，掃過約六萬六千個套件，跑了四秒，2 findings，全部 critical。

這兩週，catalog 從 626 條增到 931 條。

## 那「之前掃都沒問題」是真的嗎

前兩次掃描的 0 findings 都是假陰性。GlassWorm 首波在 2025 年 10 月就曝光，這個惡意版本也早就在我硬碟上。這次 catalog 收進相關紀錄，掃描才抓到它。

掃描多早能抓到惡意版本，取決於 catalog 何時收錄。bumblebee 的掃描結果只反映安裝狀態與已收錄情報的比對，程式行為和網路流量要另外查。

## 抓到之後，還有一個說不準的地方

命中當下的處置：用編輯器指令把 extension 標為要移除，再手動物理刪掉兩個路徑下的目錄，因為 CLI 的 uninstall 只標記 .obsolete，編輯器不跑的話不會真的清掉。之後掃 LaunchAgents、Daemons、監聽 port、hosts 檔、認證憑證、C2 連線紀錄，全部乾淨。

CrowdStrike、Google、Shadowserver 在 2026 年 5 月 26 日聯合查抄 GlassWorm 的 C2 基礎設施，原 C2 可能已失聯。這次檢查沒有發現活躍後門的跡象。extension 執行期間是否曾外傳認證憑證，仍無法確認，所以我建議預防性輪換 token。

## 所以，磁碟掃描值得跑一次

試用期到今天正好拍板 KEEP，留在每日例行裡繼續跑。

這個工具在我評估過的一堆「裝了沒用、最後否決」的工具裡頭，是少數在試用期內真的命中、而且正好打中我日常工作場景（Shopify Liquid 開發）的。它值不值得，要等真的派上用場那天才有感。

如果你也長期裝著一堆 VS Code extension，不用一開始就排程每天跑，先掃一次，把這種沒人會注意到的孤兒版本清掉再說。
