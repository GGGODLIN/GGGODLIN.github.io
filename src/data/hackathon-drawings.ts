// 沒有封面的作品用線稿代替；畫的是作品在做什麼，不是介面截圖。顏色跟著主題變數走。
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join("");
const seal = (x: number, y: number) => `<g transform="translate(${x} ${y})" stroke="var(--spot)">
  <circle r="20" fill="var(--paper)"/><circle r="16" fill="var(--wash)"/>
  <path d="M-8 0l6 6 11 -13" stroke-width="2.5"/></g>`;

function tower(x: number, floors: number, damper: number) {
  const h = floors * 18;
  return `<g transform="translate(${x} 147)">
    <path d="M0 0v-${h}l18 -10h44v${h}l-18 10Z" fill="var(--paper)"/>
    <path d="M44 0v-${h}l18 -10v${h}Z" fill="url(#catalog-hatch)"/>
    <path d="M0 -${h}h44M4 0v-${h}M40 0v-${h}"/>
    ${repeat(floors, i => `<g transform="translate(0 -${18 * i})">
      <path d="M0 -2h44l18 -10" stroke-width=".7"/>
      <path d="M0 0h44l18 -10"/>
      ${i === damper
        ? '<path d="M8 -18L22 -7 36 -18" stroke="var(--spot)"/><circle cx="22" cy="-7.5" r="5" fill="var(--spot)" stroke="var(--spot)"/>'
        : '<path d="M4 -2L40 -18M4 -18L40 -2" stroke="var(--text-secondary)" stroke-width=".8"/>'}
    </g>`)}
  </g>`;
}

function house(x: number, y: number, scale: number, lit: boolean) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M-29 0v-39L0 -68l29 29V0Z" fill="var(--paper)"/>
    <path d="M-35 -36L0 -73l35 37 -4 4 -31 -32 -31 32Z" fill="url(#catalog-hatch)"/>
    <path d="M-20 -37q5 10 10 0q5 10 10 0q5 10 10 0q5 10 10 0" stroke="var(--spot)"/>
    <path d="M-6 0v-17a6 6 0 0 1 12 0V0Z" fill="url(#catalog-hatch)"/>
    <path d="M-24 -24h12v12h-12ZM12 -24h12v12H12Z" fill="${lit ? "var(--spot)" : "var(--paper)"}"/>
    <path d="M-18 -24v12M18 -24v12M-24 -18h12M12 -18h12"/>
    <circle cy="-46" r="5" fill="${lit ? "var(--spot)" : "var(--paper)"}"/>
  </g>`;
}

export const drawings = new Map<string, () => string>([
  ["shake-lab-specs", () => `
    <path d="M54 165v8h24v-8m146 0v8h24v-8" fill="url(#catalog-hatch)"/>
    <path d="M36 156l34 -19h230v9l-34 19H36Z" fill="var(--paper)"/>
    <path d="M36 156h230l34 -19m-34 19v9" fill="url(#catalog-hatch)"/>
    <path d="M36 156h230v9H36Z" fill="url(#catalog-hatch)"/>
    <path d="M32 173h66m103 0h66M67 147h220" stroke-width=".7"/>
    ${tower(58, 4, 2)}${tower(134, 6, 4)}${tower(210, 5, 1)}
    <path d="M102 184h98m-89 -4 -9 4 9 4m80 0 9 -4 -9 -4" stroke="var(--spot)" stroke-width="1.6"/>
    <path d="M201 28q8 8 0 16m5 -20q12 12 0 24M51 73q-8 8 0 16m-5 -20q-12 12 0 24" stroke="var(--spot)"/>`],

  ["safeguard-tax", () => `
    <path d="M84 39h112l22 22v121H84Z" fill="url(#catalog-hatch)"/>
    <path d="M91 32h112l22 22v121H91Z" fill="var(--paper)"/>
    <path d="M203 32v22h22M107 55h62M107 60h38"/>
    ${repeat(5, i => `<path transform="translate(108 ${76 + i * 18})" d="M0 0h8v8H0ZM19 1h${i % 2 ? 58 : 77}M19 6h35"/>`)}
    <path d="M226 130l37 37 -8 8 -37 -37" fill="url(#catalog-hatch)"/>
    <circle cx="198" cy="110" r="38" fill="var(--paper)"/><circle cx="198" cy="110" r="33"/>
    <path d="M180 92h36m-36 35h28M173 102h50v15h-50Z" stroke="var(--spot)" stroke-dasharray="4 3" fill="var(--wash)"/>`],

  ["skillcheck", () => `
    <path d="M53 60q64 -10 115 9 51 -19 115 -9v104q-64 -10 -115 9 -51 -19 -115 -9Z" fill="url(#catalog-hatch)"/>
    <path d="M59 54q58 -15 109 9 51 -24 109 -9v104q-58 -15 -109 9 -51 -24 -109 -9Z" fill="var(--paper)"/>
    <path d="M65 46q58 -15 103 14 45 -29 103 -14v104q-58 -15 -103 14 -45 -29 -103 -14Zm103 14v104" fill="var(--paper)"/>
    ${repeat(5, i => `<path d="M81 ${85+i*10}q36 -6 71 8" stroke-width=".9"/>`)}
    <path d="M82 65h26M201 78h37v34h-37Z" fill="url(#catalog-hatch)"/>
    <path d="M195 72h37v34h-37Z" fill="var(--paper)"/>
    ${seal(234, 117)}`],

  ["effectgate", () => `
    <path d="M46 113H266" stroke-width="2"/>
    <path d="M86 113c34 0 14 -56 52 -56h59c37 0 16 56 53 56" stroke="var(--spot)" stroke-dasharray="5 4" stroke-width="2"/>
    ${[57,86,250,279].map(x => `<circle cx="${x}" cy="113" r="6" fill="var(--paper)"/>`).join("")}
    <path d="M134 39h47l20 20v56h-67Z" fill="url(#catalog-hatch)"/>
    <path d="M127 46h47l20 20v56h-67ZM174 46v20h20" fill="var(--paper)"/>
    <path d="M140 81h10m-5 -5v10m14 -5h21m-40 19h10m9 0h14" stroke="var(--spot)" stroke-width="2"/>
    ${seal(200, 120)}
    <path d="M161 133v22m-10 0h20v14h-20Z" stroke="var(--text-secondary)"/>`],

  ["guildmas-twas-the-night", () => `
    <path d="M82 30a36 36 0 1 0 36 51 44 44 0 1 1 -36 -51Z" fill="url(#catalog-hatch)"/>
    <path d="M86 45v17m-8 -9h16m26 -22v14m-7 -7h14M55 139v12m-6 -6h12" stroke="var(--spot)"/>
    <path d="M152 35h126v129H152Z" fill="url(#catalog-hatch)"/>
    <path d="M143 43h126v129H143Z" fill="var(--paper)"/>
    <path d="M158 63h58m-58 6h26"/>
    ${repeat(4, i => `<g transform="translate(161 ${90+20*i})">
      <path d="M0 0l4 4 8 -10" stroke="var(--spot)" stroke-width="1.8"/>
      <path d="M22 -3h65M22 2h${i%2 ? 50 : 36}" stroke-width=".9"/></g>`)}`],

  ["guildmas-gingerbread-village", () => `
    <path d="M25 137q76 -50 170 -18t116 6M27 166q80 -20 150 -4t129 -5"/>
    ${house(76,117,.77,false)}${house(251,121,.9,true)}${house(162,132,1.3,true)}
    ${house(108,158,1,false)}${house(217,165,1.08,true)}
    <path d="M40 163v-27a6 6 0 0 1 12 0m231 18v-21a5 5 0 0 1 10 0" stroke="var(--spot)" stroke-width="3"/>
    ${[[47,57],[97,34],[119,73],[192,35],[218,60],[282,49],[281,88]].map(([x,y]) =>
      `<path transform="translate(${x} ${y})" d="M-4 0h8m-4 -4v8" stroke="var(--text-secondary)"/>`).join("")}`],

  ["ple-agent-harness", () => `
    <path d="M53 41h157v102H53Z" fill="var(--paper)"/>
    <path d="M53 41h157v17H53Z" fill="url(#catalog-hatch)"/>
    ${repeat(5, i => `<path d="M53 ${58+i*17}h157M${71+i*30} 41v102"/>`)}
    <path d="M101 75h30v17h-30Z" stroke="var(--spot)" stroke-width="2" fill="var(--wash)"/>
    <path d="M181 65h71l23 23v86h-94ZM252 65v23h23" fill="var(--paper)"/>
    <path d="M195 96h42m-42 7h60m-60 21h65m-65 7h57m-57 7h21"/>
    <path d="M116 93v64h91" stroke="var(--spot)" stroke-dasharray="4 4"/>
    ${seal(227,156)}`],

  ["gemma4-state-bridge", () => `
    <path d="M55 105h21q12 0 12 -12V74q0 -15 14 -15h26m-52 46q12 0 12 12v19q0 15 14 15h26"/>
    <circle cx="52" cy="105" r="7" fill="var(--wash)"/>
    ${[59,151].map((y,i) => `<g transform="translate(128 ${y})">
      <path d="M6 -22h71v54H6Z" fill="url(#catalog-hatch)"/>
      <path d="M0 -28h71v54H0Z" fill="var(--paper)"/>
      <path d="M12 -11h47m-39 10h24m-32 10h39M77 0h26m-7 -5 7 5 -7 5"/>
      <path d="M116 -18h36v36h-36Z" fill="${i ? "var(--wash)" : "var(--paper)"}"/>
      <path d="M123 -7h22m-22 7h${i ? 12 : 18}m-18 7h18" stroke="${i ? "var(--spot)" : "var(--text-primary)"}"/>
    </g>`).join("")}
    <path d="M253 101h18m-18 8h18m-13 6 8 -20" stroke="var(--spot)" stroke-width="1.8"/>`],

  ["kiroween-signal-box", () => `
    <path d="M54 141l22 -38h206l-22 38v28H54Zm206 0 22 -38v28l-22 38" fill="url(#catalog-hatch)"/>
    <path d="M54 141h206v28H54Z" fill="var(--paper)"/>
    ${repeat(5,i => `<g transform="translate(${78+i*39} 152)">
      <path d="M-11 -17l14 -26h14l-14 26ZM-8 -2H8v10H-8Z" fill="var(--paper)"/>
      <g transform="translate(4 -26) rotate(${[7,-9,7,7,-9][i]})">
        <path d="M-3 0v-56h6V0Z" fill="var(--paper)"/>
        <path d="M-6 -52v-30q6 -6 12 0v30Z" fill="${i===1||i===4?"var(--spot)":"var(--text-secondary)"}"/>
        <circle r="5" fill="var(--paper)"/>
      </g></g>`)}
    <path d="M42 173h228" stroke="var(--text-secondary)"/>`],
]);
