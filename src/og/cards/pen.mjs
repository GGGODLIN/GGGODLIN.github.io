// A 360-unit square. Broad outlines, hairlines for engraving, paper as an
// opaque fill when one part of an object passes in front of another.
export const p = (d,style='') => `<path class="${style}" d="${d}"/>`;
export const f = d => p(d,'fine');
export const a = d => p(d,'accent');
export const c = (x,y,r,style='') => `<circle class="${style}" cx="${x}" cy="${y}" r="${r}"/>`;
export const e = (x,y,rx,ry,style='') => `<ellipse class="${style}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
export const r = (x,y,w,h,rx=0,style='paper') => `<rect class="${style}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
export const g = (transform,content) => `<g transform="${transform}">${content}</g>`;
export const turn = (angle,x,y,content) => g(`rotate(${angle} ${x} ${y})`,content);
export const times = (count,draw) => Array.from({length:count},(_,i) => draw(i)).join('');
export const foot = (y=315,x=180,w=114) => f(`M${x-w-18} ${y}h9m9 0h${w*2}m8 0h21M${x-w*.62} ${y+8}h${w}m9 0h14`);
export const glint = (x,y,s=1) => g(`translate(${x} ${y}) scale(${s})`,p('M0 -17 Q1 -1 13 0 Q1 1 0 17 Q-1 1 -13 0 Q-1 -1 0 -17Z','rust accent'));
export const tick = (x,y,s=1) => g(`translate(${x} ${y}) scale(${s})`,p('M-15 0l11 12 24 -30','accent heavy'));
export const cross = (x,y,s=1) => g(`translate(${x} ${y}) scale(${s})`,p('M-13 -13l26 26m-26 0l26 -26','accent heavy'));
export const bolt = (x,y) => c(x,y,5,'paper')+f(`M${x-2} ${y+2}l4 -4`);
export const lines = (x,y,w,n,step=17) => times(n,i => f(`M${x} ${y+step*i}h${w*(i===n-1 ? .66 : 1)}`));
