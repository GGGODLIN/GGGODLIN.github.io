// 背景執行緒：在標題畫面就把所有音效算好，遊戲中不會因此頓住。
import { SOUNDS } from './synth.js';
onmessage = (e) => { for (const k of e.data) { const d = SOUNDS[k][0](); postMessage([k, d], [d.buffer]); } };
