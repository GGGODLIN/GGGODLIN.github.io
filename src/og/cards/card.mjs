import { editions } from './editions.mjs';
import { layout } from './title.mjs';
import { illustration } from './illustration.mjs';

const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const escape = text => text.replace(/[&<>"']/g, c => entities[c]);

const signature = `<div class="signature">
  <svg viewBox="0 0 60 50" aria-hidden="true">
    <path d="M1 12 Q15 11 28 22 V48 Q14 38 1 38 Z M33 22 Q46 11 59 12 V38 Q45 38 33 48 Z"/>
    <path d="M30 18 Q24 10 15 7 V2 Q27 6 32 13 Q36 8 44 5 L44 10 Q37 12 30 18Z"/>
  </svg>gggodlin</div>`;

export function render(post) {
  const [drawing,...cuts] = editions[post.slug];
  const {lines,size,scales,measure,wide} = layout(post.title,cuts);
  const space = wide ? 'wide' : measure < 525 ? 'short' : measure < 615 ? 'roomy' : '';
  const heading = lines.map((line,i) =>
    `<span style="transform:scaleX(${scales[i]})">${escape(line)}</span>`).join('');
  return `<main class="card ${space}">${signature}
    <h1 class="title" style="font-size:${size}px">${heading}</h1>
    ${illustration(drawing)}
  </main>`;
}
