// 本作自己定的數字，全部集中在這裡。理由寫在 docs/tuning.md。
// hv-data 有明文的數字在 hv.js 與 ranges.js，不在這裡重寫。
export const T = {
  level: 60,              // 全員固定等級
  maxTicks: 60,           // 超過就判負（計時結束）
  startPressure: 40,      // 開場壓力
  pressureScale: 0.8,     // 命中得到的壓力打八折（原版一場打一群怪，本作只有一個對手）
  profStart: 60,          // 熟練起始值
  profGain: 6,            // 每場用到的手臂類型加多少
  profAcc: 0.2,           // 每點熟練加的命中
  accPerDex: 0.5,         // hv 兩處寫 0.5 與 0.05，取 0.5
  accPerWis: 0.5,
  magAccBase: 40,         // 模組命中的底：原版靠法杖和法袍補，本作沒有那些裝備
  offhandScale: 0.76,     // 副手傷害在原版懲罰之外再打的折：雙持在單挑會太快結束
  offhandParry: 1,        // 換來兩把武器都能架招
  offhandPressure: 2,     // 副手每次命中的壓力（原版 5）
  counterStun: 0.12,
  dualMult: 0.86,         // 雙持每下的傷害倍率：兩手都打、壓力又賺得快，單挑會太快結束
  twoHandMult: 1.3,       // 雙臂的傷害倍率：原版雙手武器一次掃一排怪，本作只有一個對手，改成單下更重
  twoHandPerProf: 0.001,  // 熟練每多 10 點，上面的倍率多 1 個百分點（沿用原版掃擊隨熟練變重的幅度）
  stunImmune: 5,          // 當機結束後幾回合內不會再被當機（原版沒有；單挑時不加會無限當機）
  strikeFraction: 0.3,    // 塗層附打比例（取 hv 低階附打 30%）
  procByQuality: { q1: 0.14, q2: 0.165, q3: 0.19, q4: 0.22, q5: 0.25 },
  critDmgScale: 2.5,        // hv 舊「暴擊率加成」改算成暴擊傷害時的換算
  bleedTickScale: 1,      // 漏油每回合傷害 = 基礎傷害 × 層數/100 × 這個
  poisonTick: 0.12, poisonTicks: 20, poisonChance: 0.5,
  acidPerStack: 0.011, acidMax: 5, acidTicks: 8,
  regenFrac: 0.03, regenTicks: 14,
  cureFrac: 0.35,
  flurryHits: 5, flurryMult: 2.4, // 原版對單一對手 10–20 下、每下 3 倍
  protection: 0.25, protectionTicks: 15,
  haste: 0.25, hasteTicks: 10,
  weaken: 0.25, weakenTicks: 10,
  imperil: 0.4, imperilElem: 10, imperilTicks: 10, // hv 是 25%，能力點滿到 50%，取中間
  glueTicks: 10, glueSlow: 0.25,
  silenceTicks: 10,
  blindTicks: 20, blindAcc: 0.25,
  sparkHp: 0.25,
  frenzyTicks: 50,
  qualityUp1: 0.4, qualityUp2: 0.12, // 獎品比保底高一級、再高一級的機率
  prepFrom: 3,            // 從第幾戰起（0 起算），一次就打贏的人，下一個對手會針對他的打法改裝；冠軍一定會
  prepShare: 0.35,        // 同一套打法佔總傷害多少，才算是主要打法
  prepStun: 15,           // 避震圈：當機結束後幾回合內不會再當機
  prepBlind: 5,           // 雨刷：鏡頭被遮幾回合就刷乾淨
  prepCap: 0.12,          // 輪胎：一下最多打掉它幾成耐久
  prepLeak: 0.4,          // 膠帶：漏油、漏電剩幾成傷害
  prepRes: 0.25,          // 護板：看不出主要打法時，改防打最多的傷害類型
  loseGifts: 2,           // 對同一個對手，前幾次輸有補給可挑（手上還沒有贏得了的配法時不受限）
  elemPrefixScale: 0.5,   // 元素護甲前綴：整套五件疊滿會接近免疫，折半
};
