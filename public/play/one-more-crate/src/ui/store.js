// 存檔與設定，放在 localStorage。壞掉或版本不合就當作沒有，不讓遊戲打不開。
const SAVE = 'zaisouyixiang.save', SET = 'zaisouyixiang.settings';
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式或空間不足：照玩，只是不存 */ } };
const DEFAULTS = { music: 0.6, sfx: 0.8, quality: 'auto', shake: 1 };
export const store = {
  load() { const s = get(SAVE); return s && s.v === 1 && s.char?.equip?.main ? s : null; },
  save(s) { put(SAVE, s); },
  clear() { try { localStorage.removeItem(SAVE); } catch { /* 同上 */ } },
  settings() { return { ...DEFAULTS, ...(get(SET) ?? {}) }; },
  saveSettings(s) { put(SET, s); },
};
