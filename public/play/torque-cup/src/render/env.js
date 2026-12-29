// 光線環境。只有兩種：晴天的擂台、採光很好的工坊。光都來自太陽與天空。
import { v3 } from './math.js';

export const ARENA_ENV = {
  sun: v3.norm([0.46, 0.8, 0.52]), sunCol: [1.36, 1.24, 1.04],
  skyTop: [0.17, 0.47, 0.93], skyHor: [0.72, 0.89, 1.0], ground: [0.55, 0.49, 0.4],
  viewTop: [0.08, 0.42, 1.05], viewHor: [0.56, 0.90, 1.16],
  fog: 0.0065, fogCol: [0.62, 0.88, 1.08], exposure: 0.88, sat: 1.12,
};
export const WORKSHOP_ENV = {
  sun: v3.norm([0.55, 0.78, 0.6]), sunCol: [1.16, 1.1, 0.98],
  skyTop: [0.62, 0.79, 0.95], skyHor: [0.93, 0.95, 0.97], ground: [0.62, 0.56, 0.48],
  viewTop: [0.12, 0.48, 1.05], viewHor: [0.60, 0.92, 1.16],
  fog: 0, exposure: 0.88, sat: 1.1, studio: 1,
};
