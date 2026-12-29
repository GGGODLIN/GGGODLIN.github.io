import { resolveFight, refreshReasons } from './resolve.js';
self.onmessage = (e) => {
  const { id, state, after } = e.data; // 有 after：補給後重算輸因；沒有：結算一場
  try { self.postMessage({ id, ok: true, out: after ? refreshReasons(state, after) : resolveFight(state) }); } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.stack || err) }); }
};
