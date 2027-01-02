import { essays } from './drawings/essays.mjs';
import { records } from './drawings/records.mjs';
import { tests } from './drawings/tests.mjs';
import { models } from './drawings/models.mjs';
import { tools } from './drawings/tools.mjs';

export const drawings = {...essays,...records,...tests,...models,...tools};

export function illustration(key) {
  return `<svg class="plate" aria-hidden="true" viewBox="0 0 360 360">
    <defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="7" height="7">
      <rect width="7" height="7" class="paper" stroke="none"/>
      <path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" class="fine"/>
    </pattern></defs>
    <g class="drawing">${drawings[key]()}</g>
  </svg>`;
}
