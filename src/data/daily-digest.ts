// 每日話題日報來自公開 repo GGGODLIN/daily-topic-radar 的 reports/digest-YYYY-MM-DD.html。
// 2026-11-23 以前的日報夾帶大量私人工作脈絡，換詞遮不乾淨，所以只公開這天之後的期數。
export const FIRST_PUBLIC_DATE = "2026-11-23";

// 這天起改用街道版（daily-topic-radar 的 tools/digest-street）；更早的期數維持發布時的版面。
export const FIRST_STREET_DATE = "2027-01-02";

const DIGEST_FILE = /^digest-(\d{4}-\d{2}-\d{2})\.html$/;
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export interface DigestMeta {
  date: string;
  weekday: string;
  headline: string;
  highlights: string[];
  themes: string[];
  signals: number | null;
}

export function publicDigestDate(fileName: string): string | null {
  const match = DIGEST_FILE.exec(fileName);
  if (!match || match[1] < FIRST_PUBLIC_DATE) return null;
  return match[1];
}

// 上游自 2026-11-13 起有公開隱私閘門，這裡只是兜底，攔記憶檔名與本機路徑這類通用形狀。
// `[[-1, '← 前一日']]` 這種內嵌 JS 陣列以 `-` 開頭，不會被當成筆記連結。
const WIKI_LINK = /\[\[[a-z_][a-z0-9_-]*\]\]/gi;
const MEMORY_SLUG = /\b(?:feedback|project|reference|user)_[a-z0-9]+(?:_[a-z0-9]+){2,}(?:\.md)?\b/g;
const HOME_PATH = /\/Users\/[^/\s"'<>]+/g;
const DASHED_HOME = /-Users-[A-Za-z0-9]+-/g;

export function redactDigestHtml(html: string): string {
  return html
    .replace(WIKI_LINK, "個人筆記")
    .replace(MEMORY_SLUG, "個人筆記")
    .replace(HOME_PATH, "~")
    .replace(DASHED_HOME, "-Users-me-");
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

function toText(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ")
    .trim();
}

function weekdayOf(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

// 主軸是編號開頭的 h2，「1. 標題 <span class="tag">20 key URLs</span>」；固定段與雷達段沒有編號。
function extractThemes(html: string): string[] {
  const themes: string[] = [];
  for (const [, inner] of html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) {
    const text = toText(inner.replace(/<span class="tag">[\s\S]*?<\/span>/g, ""));
    const numbered = /^\d+\.\s*(.+)$/.exec(text);
    if (numbered) themes.push(numbered[1]);
  }
  return themes;
}

// 「今日判讀：」後面的粗體片語是當天各主軸的一句話重點；不是每期都有這段。
function extractHighlights(html: string): string[] {
  const start = html.indexOf("今日判讀：");
  if (start === -1) return [];
  const rest = html.slice(start);
  const end = rest.search(/<\/(?:p|div|li)>/);
  const paragraph = end === -1 ? rest : rest.slice(0, end);
  return [...paragraph.matchAll(/<strong>([\s\S]*?)<\/strong>/g)]
    .map(([, inner]) => toText(inner))
    .filter((text) => text !== "" && !text.startsWith("今日判讀"));
}

function extractSignals(html: string): number | null {
  const match = /([\d,]+)\s*則訊號/.exec(toText(html));
  return match ? Number(match[1].replace(/,/g, "")) : null;
}

export function extractDigestMeta(html: string, date: string): DigestMeta {
  const themes = extractThemes(html);
  const highlights = extractHighlights(html);
  return {
    date,
    weekday: weekdayOf(date),
    headline: highlights[0] ?? themes[0] ?? `每日話題 ${date}`,
    highlights,
    themes,
    signals: extractSignals(html),
  };
}

interface Neighbours {
  prev: string | null;
  next: string | null;
}

// 日報原本的前後日導覽只在 /reports/ 路徑下啟用，搬到 /daily/ 後由這條固定列接手。
export function injectDailyNav(html: string, { prev, next }: Neighbours): string {
  const link = (date: string, label: string) =>
    `<a href="/daily/digest-${date}.html" style="color:inherit">${label}</a>`;
  const parts = [
    `<a href="/daily/" style="color:inherit">← 每日話題列表</a>`,
    prev ? link(prev, `前一期 ${prev}`) : "",
    next ? link(next, `後一期 ${next}`) : "",
  ].filter(Boolean);
  const bar =
    `<nav aria-label="每日話題導覽" style="display:flex;flex-wrap:wrap;gap:16px;justify-content:center;` +
    `padding:10px 16px;font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;` +
    `border-bottom:1px solid rgba(127,127,127,.25)">${parts.join("")}</nav>`;
  const body = /<body[^>]*>/i.exec(html);
  if (!body) return bar + html;
  const at = body.index + body[0].length;
  return html.slice(0, at) + bar + html.slice(at);
}
