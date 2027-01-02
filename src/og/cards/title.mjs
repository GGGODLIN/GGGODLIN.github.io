// Approximate advance widths in hundredths of an em for Georgia Bold.
// CJK ideographs and fullwidth punctuation occupy one em.
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ,-/.:<>!?_()—';
const units = [
    76,76,72,83,72,67,81,91,45,60,82,69,102,84,82,70,82,80,65,68,83,76,113,81,73,69,
    60,65,53,66,57,39,58,68,35,35,63,34,102,69,64,66,65,52,51,40,68,57,86,59,56,53,
    70,49,63,62,65,60,65,55,68,65,25,33,38,47,33,37,70,70,38,55,70,45,45,93,
];
const advances = new Map(Array.from(chars, (char,i) => [char,units[i]]));
function width(line) {
  let sum = 0;
  for (const ch of line.trim()) sum += advances.get(ch) ?? 100;
  return sum / 100;
}

function manual(title, cuts) {
  let rest = title;
  const lines = [];
  for (const cut of cuts) {
    const pos = rest.indexOf(cut);
    if (pos < 0) return [];
    const end = pos + cut.length;
    lines.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return [...lines, rest];
}

const segmenter = new Intl.Segmenter('zh-Hant', {granularity: 'word'});
// ICU's dictionary treats 工作 and 流 as separate words, and spaces in
// product names as opportunities to wrap. Protect these before segmentation.
const phrases = [
  /工作流|自動化|分散式|開放原始碼|上下文|可觀測性|程式碼|資料庫|資料夾|檢查表|回歸測試|向量記憶/,
  /人工智慧|模型評測|無人值守|提示詞|大語言模型|生成式|雲端|用戶端|伺服器|開發者|多模型|開源|下限|上限/,
  /(?:Claude Code|Model Context Protocol|Explore Agent|Coding Agent|Visual Studio Code|OpenAI API|GitHub Actions|Code Review|VS Code|Docker Compose|Google Cloud|Chat GPT)\b/,
  /[\p{Script=Latin}0-9]+(?:[./_+#&'’–-][\p{Script=Latin}0-9]+|,\d{3})*(?:\+\+|#)?/u,
];
const terms = new RegExp(phrases.map(re => re.source).join('|'), 'giu');
const open = /[「『《〈【（(“‘\[]$/u;
const attached = /^[\p{P}\p{S}嗎呢吧啊]|^的$/u;
function* segments(title) {
  let start = 0;
  for (const match of title.matchAll(terms)) {
    for (const part of segmenter.segment(title.slice(start, match.index))) yield part.segment;
    yield match[0];
    start = match.index + match[0].length;
  }
  for (const part of segmenter.segment(title.slice(start))) yield part.segment;
}

function chunks(title) {
  const parts = [];
  for (const segment of segments(title)) {
    const last = parts.at(-1) ?? '';
    if (last && (!segment.trim() || open.test(last.trimEnd()) || last.trimEnd().endsWith('第') ||
        (attached.test(segment) && !open.test(segment)))) {
      parts[parts.length - 1] += segment;
    } else {
      parts.push(segment);
    }
  }
  return parts;
}

// Compare complete settings, with extra weight on a pause at the right edge.
// A short last line is fine, but a dangling character isn't.
const standard = { column: 696, caps: [0, 126, 98, 84, 73, 57, 46] };
const full = { column: 1064, caps: [0, 96, 78, 54] };
function setting(lines, {column,caps} = standard) {
  const widths = lines.map(width);
  const longest = Math.max(...widths,1);
  const size = Math.max(44, Math.min(caps[lines.length], Math.floor(column / longest)));
  const measure = Math.min(column, longest * size);
  return { lines, size, measure, wide: column > standard.column,
    scales: widths.map(w => Math.min(1, column/(size*w))) };
}
function automatic(title) {
  const words = chunks(title);
  const n = words.length;
  const total = width(title);
  // A single long identifier can use the width of both columns. Reserve
  // the top band for the drawing and let the identifier sit on its own line.
  const wide = words.some(word => width(word) * 44 > standard.column);
  const format = wide ? full : standard;
  let best = -Infinity, result;
  for (let count=1; count<=Math.min(format.caps.length-1,n); count++) {
    const target = total / count;
    // Dynamic programming over word boundaries for a fixed line count.
    let previous = new Map([[0, {cost:0, lines:[]}]]);
    for (let row=1; row<=count; row++) {
      const next = new Map();
      for (const [i, prefix] of previous) {
        let line = '';
        for (let j=i+1; j<=n-count+row; j++) {
          line += words[j-1];
          if ((j === n) !== (row === count)) continue;
          if (i && /^\p{P}/u.test(line.trim())) break;
          const w = width(line);
          const orphan = j === n && count > 1 && Array.from(line.replace(/[\p{P}\s]/gu,'')).length < 2;
          if (!w || orphan) continue;
          const penalty = /[，。？！：、；,!?;:]$/u.test(line.trim()) ? -4 :
            /(?:[把跟和與或讓在是給而到將對從]|[一兩這那]個|\b(?:an?|the|of|and|to))$/iu.test(line.trim()) ? 2 : 0;
          const isolated = /[，。？！：、；,!?;:]\S$/u.test(line.trim()) ? 4 : 0;
          const cost = prefix.cost + (w-target)**2 + penalty + isolated;
          if (cost < (next.get(j)?.cost ?? Infinity)) next.set(j,{cost,lines:[...prefix.lines,line]});
        }
      }
      previous = next;
    }
    const choice = previous.get(n);
    if (!choice) continue;
    const candidate = setting(choice.lines, format);
    const score = candidate.size * Math.min(...candidate.scales) - (wide ? 1 : 4)*count -
      choice.cost / count * (wide ? .015 : 1) + Math.min(0, total-7)*count;
    if (score > best) {
      best = score;
      result = candidate;
    }
  }
  return result ?? setting([title], format);
}

export function layout(title, cuts) {
  const lines = cuts.length > 0 && manual(title, cuts);
  return lines && lines.length && lines.every(line => line.trim()) ? setting(lines) : automatic(title);
}
