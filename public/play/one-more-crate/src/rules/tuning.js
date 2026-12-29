// 這個檔案只放「原版沒公開」或「為了三分鐘一趟而改」的數字。
// 每一項的理由寫在 docs/tuning.md。原版公式本身在其他檔案，不在這裡。

/** 即時制換算：原版 100 time units = 1 tick。 */
export const TIME = {
  tickSeconds: 0.5,
  tuPerTick: 100,
  /** 冷卻與連段以「一次基準行動」為 1 turn。 */
  turnSeconds: 0.5,
};

/** 起始角色。原版初始六維沒有公開。 */
export const START = {
  attrs: { STR: 10, DEX: 8, AGI: 8, END: 10, INT: 5, WIS: 6 },
  prof: { oneHand: 0, twoHand: 0, light: 0, heavy: 0 },
};

/** 自動配點權重：優先補「目前值 / 權重」最低的那一項。 */
export const AUTO_ALLOC = { STR: 1.0, DEX: 0.82, END: 0.95, AGI: 0.66, WIS: 0.5 };

/** 舊表的百分比機率換成 0.91 對抗評分的倍率。 */
export const RATING = { parry: 5, block: 5, evade: 5, resist: 2.5, critDmg: 2 };

/** 怪物命中評分：原版沒有公開公式。 */
export const MONSTER_ACC = { base: 20, perLevel: 1 };

/** 武器固有特效機率：10% + 平均骰 / 200 × 15%，上限 25%。 */
export const PROC = { base: 0.10, perRoll: 0.15, cap: 0.25 };
/** 元素前綴的附加打擊比例：10%～25%，看平均骰。 */
export const STRIKE = { base: 0.10, perRoll: 0.15 };

/** 熟練度：每次命中或受擊的增量。落後上限越多補得越快。 */
export const PROF_GAIN = { floor: 0.03, span: 0.34, armor: 0.75 };
/** 三招武技的熟練門檻。原版是 0 / 50 / 100。 */
export const SKILL_GATES = [0, 8, 18];
/** 這段開頭的熟練度走得比原版快：原版 100 的地方，這裡是 18。依熟練度計算的格擋、招架用這個比例換回原版尺度。 */
export const PROF_PACE = 100 / 18;

/**
 * 雙手武器的招架與格擋。0.91 的裝備表只標了傾向（招架 ●；格擋：鉤篙、槳刃、錨錘 ▲▲，鋸條刀 ▼▼），沒有公開數值，
 * 改版前的數值表也沒有這兩欄。這裡照傾向自訂，寫法同 data/ranges.js：[roll_min, roll_max, multiplier]。
 */
export const TWO_HAND_GUARD = {
  Longsword: { parry: { base: [50, 140, 0.0894] }, block: { base: [50, 140, 0.0894] } },
  Mace: { parry: { base: [50, 140, 0.0894] }, block: { base: [50, 140, 0.0894] } },
  Estoc: { parry: { base: [50, 140, 0.0894] }, block: { base: [50, 140, 0.0894] } },
  Katana: { parry: { base: [50, 140, 0.0894] }, block: { base: [15, 42, 0.0894] } },
};

/** 近身出手時間（秒）與手感相關的即時制數字。 */
export const SWING = {
  oneHand: 0.46, twoHand: 0.5,
  /** 單手武器揮過其他敵人的傷害比例；原版單手只打一個目標。 */
  oneHandSplash: 0.5,
};

/** 趟中生命不會自己回，只有這兩種補法。原版 Health Potion 是 100% 基礎生命，這裡砍半，才會一路盤算還剩多少。 */
export const POTION = { charges: 2, healBase: 0.5, cooldownTurns: 16 };
export const WATER = { healBase: 0.22 };

/** 挨打之後多少秒內不會再被打中。原版一次行動每隻怪各打一下；即時制如果全擠在同一瞬間，連按急救包的機會都沒有。 */
export const MERCY = { light: 0.3, heavy: 0.6 };

/** 品質權重（依區域），原版沒有完整機率表。順序同 QUALITIES。 */
export const QUALITY_WEIGHTS = {
  //            破爛 堪用 普通 精良 稀有 史詩 傳說 無雙
  1: [10, 26, 44, 18, 2, 0, 0, 0],
  2: [2, 16, 42, 32, 7.5, 0.5, 0, 0],
  3: [0, 6, 30, 42, 19, 3, 0, 0],
  4: [0, 0, 20, 42, 29, 8.6, 0.4, 0],
  5: [0, 0, 8, 36, 38, 16, 1.95, 0.05],
};

/** 每隻怪掉裝備的機率。原版約 0.25%。大宗在箱子裡，怪身上只是零頭。 */
export const DROP = {
  equipNormal: 0.05, equipElite: 1, water: 0.05, parts: 0.4,
  /** 砸爛路邊雜物的掉落。 */
  boxParts: 0.6, boxWater: 0.08,
  /** 原版類別權重是 1H 9 / 2H 3 / 盾 3 / 輕 15 / 重 15。 */
  category: { oneHand: 8, twoHand: 6, shield: 5, light: 13, heavy: 13 },
  /** 稀有材質（防砂布、動力骨架）在該類別中的占比，依品質。 */
  rareTier: [0, 0, 0.02, 0.06, 0.14, 0.22, 0.3, 0.35],
  forceShield: [0, 0, 0.02, 0.05, 0.1, 0.18, 0.25, 0.3],
  /** 前綴機率依品質（傳說以上必有）。 */
  prefix: [0, 0, 0, 0.28, 0.5, 0.75, 1, 1],
  /** 後綴機率依品質（精良以上必有）。 */
  suffix: [0, 0, 0.3, 1, 1, 1, 1, 1],
};

/** 經驗基數，再乘上這一段的難度倍率。原版公式的總倍率由體力、難度、競技場等相乘而來，最高可到數百倍。 */
export const EXP_RATE = 2.6;

/** 強化：每級效果照原版（攻擊 +2%，其他 +1%），花費自訂。 */
export const FORGE = {
  cost: (level, qualityIndex) => Math.round((2 + qualityIndex) * (1 + level * 0.55)),
  salvage: [1, 1, 2, 4, 7, 12, 20, 35],
  /** 原版各品質的強化上限。 */
  cap: [10, 10, 10, 10, 15, 20, 25, 30],
};

/**
 * 船上四段（貨櫃灘、甲板、船艙、輪機艙）。
 * 怪物等級取「這一段的基準」和「出發時的等級 + offset」較高的那個：練得再高，深處還是危險。
 */
export const SHIP = {
  level: [2, 3, 5, 7], offset: [0, 1, 3, 5],
  /** 越深等於難度越高：直接用原版難度表 Normal / Hard / Nightmare / Hell 的倍率。 */
  rank: [
    { hp: 1, dmg: 1, exp: 1, quality: 1 }, { hp: 1.1, dmg: 1.2, exp: 2, quality: 1.5 },
    { hp: 1.2, dmg: 1.4, exp: 3, quality: 2 }, { hp: 1.4, dmg: 1.6, exp: 5, quality: 2.5 },
  ],
  /** 即時制補正：玩家躲得掉大半的攻擊，趟中又不會自己回血，所以打中一下要夠痛；cap 是單獨一下最多打掉最大生命的幾成。 */
  real: { hp: 1.4, dmg: 8, cap: 0.45, ease: 0.03, easeFrom: 5 },
  /** 守在箱子旁邊的怪。budget 是總分，cost 是每種怪幾分；箱子每比 base 好一級多 packPerGrade 分。 */
  packs: [
    { base: 1, budget: 2.8, lead: [['crab', 5], ['vulture', 3], ['hyena', 2]], fill: [['crab', 6], ['vulture', 3]] },
    { base: 2, budget: 3.8, lead: [['hyena', 5], ['crab', 3], ['vulture', 3], ['devil', 3]], fill: [['hyena', 4], ['crab', 3], ['devil', 2], ['vulture', 2]] },
    { base: 3, budget: 4.4, lead: [['loader', 5], ['hyena', 3], ['devil', 3]], fill: [['crab', 4], ['hyena', 4], ['devil', 3]] },
    { base: 4, budget: 3.8, lead: [['loader', 5], ['devil', 3]], fill: [['hyena', 3], ['devil', 3], ['crab', 3]] },
  ],
  cost: { crab: 1, vulture: 0.9, hyena: 1.3, devil: 1.3, loader: 2.6, hermit: 4.5 },
  packPerGrade: 0.7, eliteCost: 3,
  /** 守保險箱的是一隻頭目（重型裝卸機或大沙捲），旁邊再帶幾分的小怪。 */
  safeHelp: 1.2,
  /** 甲板上有一個貨櫃其實是活的，這種事發生的機率。 */
  hermit: 0.45,
  /** 叼寶狐：每翻完一箱冒出來的機率，一趟最多一隻。 */
  fennec: 0.16,
  /**
   * 連續撤離：每多活著回來一次，下一趟就多 boxPerStreak 個箱子升一級，怪也兇一級，最多算 luckCap 次；倒下就歸零。
   * 兇一級：怪物等級加 heat（依區域），生命多 heatHp。超過 heatFloor 的部分，每一級守衛再多 hotPack 分、每一下再痛 hotDmg。
   * 裝備長得比怪快，不這樣加，會玩的人從第四趟起就只剩時間壓力，不用再猶豫。
   */
  boxPerStreak: 1, luckCap: 6, heat: [1, 1.5, 1.5, 1.5], heatHp: 0.2, hotPack: 0.4, hotDmg: 0.1,
  /**
   * 倒下之後箱子的加成歸零，但怪不會退回新手的樣子：帶過幾趟東西回來，至少就兇幾級，最多 heatFloor。
   * 少了這條，死一次之後的兩趟會輕鬆到不用猶豫。連續倒下從第二次起，每次放軟一級。
   */
  heatFloor: 2,
};

/** 箱子。等級就是壓在最底下那件的品質，越上層越普通。 */
export const CRATE = {
  grades: [
    [[1, 45], [2, 42], [3, 13]],
    [[2, 45], [3, 40], [4, 15]],
    [[3, 40], [4, 44], [5, 16]],
    [[4, 45], [5, 47], [6, 8]],
  ],
  /** 船長保險箱：保底傳說。 */
  safe: [[6, 90], [7, 10]],
  /** 依等級分幾層。 */
  layers: [1, 2, 2, 3, 3, 4, 4, 4], safeLayers: 4,
  /** 翻每一層要幾秒、聲音傳多遠（單位和場景相同，角色身高約 1.8）。 */
  time: [0.8, 1.3, 2.0, 2.8], noise: [5, 8.5, 12, 16],
};

/** 沙暴。原版沒有這種東西，全部自訂。 */
export const STORM = {
  /** 幾秒後蓋到吉普車；從多遠的地方開始看得到。 */
  eta: [158, 172], from: 58,
  /** 過了吉普車之後，每秒往船裡推進多少。 */
  speed: 0.85,
  /** 在沙暴裡每秒扣最大生命的比例，之後每秒再加 grow，最多 max。吃風沙減傷。 */
  dps: 0.012, grow: 0.0003, max: 0.06,
  /** 沙暴把沙漠裡的東西趕進船：第幾秒、幾分的怪、有沒有頭目。之後每 every 秒一批；怪每兇一級，分數多 perHeat。 */
  waves: [[46, 2.2], [84, 3.2], [118, 4.2], [148, 5, true]], every: 24, perHeat: 0.15,
  kinds: [['hyena', 5], ['crab', 4], ['vulture', 2], ['devil', 3]],
};

/**
 * 怪打人的倍率。怪的傷害照 hv-data 隨等級長，長得比這裡幾趟內拿得到的防具快；
 * 照出發時的角色等級打折，同一段路每一下痛的程度才會差不多，換了好裝也才感覺得出變耐打。
 */
export const hurtScale = (charLevel) => SHIP.real.dmg / (1 + SHIP.real.ease * Math.max(0, charLevel - SHIP.real.easeFrom));
