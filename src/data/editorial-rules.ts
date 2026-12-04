import { parseTldrBlocks } from "./tldr.ts";

export interface EditorialViolation {
  readonly rule: string;
  readonly message: string;
}

export interface PublishedArticleInput {
  readonly slug: string;
  readonly title: string;
  readonly firstH1: string | null;
  readonly tldr: string | undefined;
  readonly body: string;
}

export const TLDR_MIN_CHARS = 55;
export const TLDR_MAX_CHARS = 95;
export const TLDR_MAX_LINKS = 2;
export const TITLE_MAX_CHARS = 25;

export const TLDR_BANNED_CLICHES = ["本文將", "反直覺", "總而言之"] as const;
export const PITFALL_BANNED_TERMS = ["踩坑", "翻車", "防雷"] as const;

// Managed public repositories that must carry a clickable link when named in published prose
// (codified from recurring Step 3 ablation failure where drafts omitted the verified repo URL).
export const MANAGED_PUBLIC_TOOL_LINKS: Readonly<Record<string, string>> = {
  "repo-to-bench": "https://github.com/GGGODLIN/repo-to-bench",
};

export const TAIWAN_LOCALE_REPLACEMENTS: Readonly<Record<string, string>> = {
  質量: "品質",
  數據庫: "資料庫",
  軟件: "軟體",
  硬件: "硬體",
  調用: "呼叫",
  緩存: "快取",
  視頻: "影片",
  默認: "預設",
  信息: "資訊",
  運行: "執行",
  屏幕: "螢幕",
  激活: "啟用",
  智能: "智慧",
  用戶: "使用者",
  網絡: "網路",
  字符: "字元",
  接口: "介面",
  文檔: "文件",
  菜單: "選單",
};

// Historical articles published before the rules were codified; kept explicit so new posts stay strict
// and removing an exemption when a legacy post is edited is caught by the corpus test.
export const LEGACY_LONG_TITLE_SLUGS: ReadonlySet<string> = new Set([
  "advisor-one-question",
  "agent-tool-reach",
  "ai-report-two-lies",
  "bumblebee-still-on-disk",
  "cc-session-index",
  "code-search-adoption",
  "dcg-safety-lock",
  "deep-research-rate-limit",
  "exit-0-illusion",
  "gpt-in-cc-performance",
  "gpt-in-cc",
  "gpt-review-tunnel-vision",
  "gpt-sha256",
  "local-llm-hook-judge",
  "matt-philosophy",
  "memory-cap-reframe",
  "one-model-not-enough",
  "prose-exams",
  "protocol-model-dependency",
  "retire-vector-memory",
  "review-materiality-gate",
  "rule-ladder",
  "sem-blast-radius",
  "sol-overimplementation",
  "stale-doc-smoke-detector",
  "trial-review-system",
  "unattended-workflow-resume",
  "vendor-benefit",
]);

export const LEGACY_COLON_TITLE_SLUGS: ReadonlySet<string> = new Set([
  "advisor-one-question",
  "ai-report-two-lies",
  "cc-session-index",
  "dcg-safety-lock",
  "dynamic-effort-routing",
  "gpt-in-cc-performance",
  "gpt-in-cc",
  "gpt-review-tunnel-vision",
  "gpt-sha256",
  "hook-watchdog",
  "local-llm-hook-judge",
  "matt-philosophy",
  "model-routing",
  "one-model-not-enough",
  "prose-exams",
  "review-materiality-gate",
  "rule-ladder",
  "sem-blast-radius",
  "steal-determinism-layer",
  "token-saving-tools",
  "trial-review-system",
]);

export const LEGACY_PITFALL_WORD_SLUGS: ReadonlySet<string> = new Set([
  "cc-session-index",
  "cc-vendor-swap",
  "prose-exams",
  "sem-blast-radius",
]);

export const LEGACY_PANZHUN_SLUGS: ReadonlySet<string> = new Set([
  "advisor-one-question",
  "gpt-review-tunnel-vision",
  "rule-ladder",
]);

export const LEGACY_MAINLAND_TERM_SLUGS: ReadonlySet<string> = new Set([
  "gpt-in-cc-performance",
]);

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;
const DISCLAIMER_HEADING_PATTERN = /^#{2,4}\s+.*(?:還沒驗證|未驗證的事|免責聲明|老實說我沒量過)/m;

export function stripMarkdownCode(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]+`/g, "");
}

export function extractFrontmatterField(source: string, field: string): string | undefined {
  const frontmatterMatch = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontmatterMatch) return undefined;
  const lines = frontmatterMatch[1].split(/\r?\n/);
  const keyPattern = new RegExp(`^${field}:\\s*(.*)$`);

  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(keyPattern);
    if (!match) continue;
    const raw = match[1].trim();
    if (raw === ">" || raw === ">-" || raw === "|" || raw === "|-") {
      const isFolded = raw.startsWith(">");
      const blockLines: string[] = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        if (/^[ \t]+/.test(lines[j])) {
          blockLines.push(lines[j].trim());
        } else if (lines[j].trim().length === 0) {
          blockLines.push("");
        } else {
          break;
        }
      }
      while (blockLines.length > 0 && blockLines[blockLines.length - 1] === "") {
        blockLines.pop();
      }
      if (!isFolded) return blockLines.join("\n");
      const paragraphs: string[] = [];
      let current: string[] = [];
      for (const line of blockLines) {
        if (line === "") {
          if (current.length > 0) {
            paragraphs.push(current.join(""));
            current = [];
          }
        } else {
          current.push(line);
        }
      }
      if (current.length > 0) paragraphs.push(current.join(""));
      return paragraphs.join("\n\n");
    }
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      return raw.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
    }
    return raw;
  }
  return undefined;
}

export function extractMarkdownBody(source: string): string {
  const frontmatterMatch = source.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return frontmatterMatch ? source.slice(frontmatterMatch[0].length) : source;
}

export function extractFirstH1(body: string): string | null {
  const stripped = body.replace(/```[\s\S]*?```/g, "");
  const match = stripped.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

export function renderTldrPlainText(tldr: string): { readonly plainText: string; readonly linkCount: number; readonly paragraphCount: number } {
  const blocks = parseTldrBlocks(tldr);
  let linkCount = 0;
  const paragraphTexts = blocks.map((paragraph) =>
    paragraph
      .map((token) => {
        if (token.type === "link") {
          linkCount += 1;
          return token.label;
        }
        return token.value;
      })
      .join(""),
  );
  return {
    plainText: paragraphTexts.join("\n\n"),
    linkCount,
    paragraphCount: blocks.length,
  };
}

export function countChineseSentences(text: string): number {
  const parts = text
    .split(/[。！？!?]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.length;
}

export function validateTldr(tldr: string | undefined): readonly EditorialViolation[] {
  const violations: EditorialViolation[] = [];
  if (!tldr || tldr.trim().length === 0) {
    return [{ rule: "tldr-required", message: "Missing frontmatter tldr" }];
  }

  const { plainText, linkCount, paragraphCount } = renderTldrPlainText(tldr);
  if (paragraphCount !== 1) {
    violations.push({
      rule: "tldr-single-paragraph",
      message: `tldr must be 1 paragraph, found ${paragraphCount}`,
    });
  }

  const sentenceCount = countChineseSentences(plainText);
  if (sentenceCount < 1 || sentenceCount > 2) {
    violations.push({
      rule: "tldr-sentence-count",
      message: `tldr must have 1-2 sentences, found ${sentenceCount}`,
    });
  }

  const visibleLength = Array.from(plainText).length;
  if (visibleLength < TLDR_MIN_CHARS || visibleLength > TLDR_MAX_CHARS) {
    violations.push({
      rule: "tldr-length",
      message: `tldr visible length must be ${TLDR_MIN_CHARS}-${TLDR_MAX_CHARS} chars, found ${visibleLength}`,
    });
  }

  if (linkCount > TLDR_MAX_LINKS) {
    violations.push({
      rule: "tldr-max-links",
      message: `tldr allows at most ${TLDR_MAX_LINKS} links, found ${linkCount}`,
    });
  }

  if (plainText.includes("——")) {
    violations.push({ rule: "tldr-no-emdash", message: "tldr must not contain ——" });
  }

  if (EMOJI_PATTERN.test(plainText)) {
    violations.push({ rule: "tldr-no-emoji", message: "tldr must not contain emoji" });
  }

  for (const cliche of TLDR_BANNED_CLICHES) {
    if (plainText.includes(cliche)) {
      violations.push({
        rule: "tldr-no-cliche",
        message: `tldr must not contain cliche "${cliche}"`,
      });
    }
  }

  if (/\d/.test(plainText)) {
    violations.push({
      rule: "tldr-no-digits",
      message: "tldr visible text must not contain concrete digits (keep numbers out of tldr)",
    });
  }

  return violations;
}

export function validateTitle(
  title: string,
  firstH1: string | null,
  slug: string,
): readonly EditorialViolation[] {
  const violations: EditorialViolation[] = [];

  if (firstH1 !== null && firstH1 !== title) {
    violations.push({
      rule: "title-matches-h1",
      message: `frontmatter title ("${title}") does not match body H1 ("${firstH1}")`,
    });
  }

  const titleLength = Array.from(title).length;
  if (titleLength > TITLE_MAX_CHARS && !LEGACY_LONG_TITLE_SLUGS.has(slug)) {
    violations.push({
      rule: "title-max-length",
      message: `title must be <= ${TITLE_MAX_CHARS} chars, found ${titleLength} ("${title}")`,
    });
  }

  if (/[:：]/.test(title) && !LEGACY_COLON_TITLE_SLUGS.has(slug)) {
    violations.push({
      rule: "title-no-colon-subtitle",
      message: `title must not use colon subtitle ("${title}")`,
    });
  }

  return violations;
}

export function validateEditorialProse(body: string, slug: string): readonly EditorialViolation[] {
  const violations: EditorialViolation[] = [];
  const prose = stripMarkdownCode(body);

  if (!LEGACY_PITFALL_WORD_SLUGS.has(slug)) {
    for (const term of PITFALL_BANNED_TERMS) {
      if (prose.includes(term)) {
        violations.push({
          rule: "prose-no-pitfall-trope",
          message: `body must not use pitfall trope term "${term}"`,
        });
      }
    }
  }

  if (!LEGACY_PANZHUN_SLUGS.has(slug) && prose.includes("判準")) {
    violations.push({
      rule: "prose-no-panzhun",
      message: 'body must not use "判準" (use 判定 / 判斷標準 instead)',
    });
  }

  if (!LEGACY_MAINLAND_TERM_SLUGS.has(slug)) {
    for (const [banned, preferred] of Object.entries(TAIWAN_LOCALE_REPLACEMENTS)) {
      if (prose.includes(banned)) {
        violations.push({
          rule: "prose-taiwan-locale",
          message: `body uses mainland term "${banned}" (use "${preferred}" instead)`,
        });
      }
    }
  }

  const disclaimerMatch = prose.match(DISCLAIMER_HEADING_PATTERN);
  if (disclaimerMatch) {
    violations.push({
      rule: "prose-no-disclaimer-heading",
      message: `body must not have a disclaimer section heading ("${disclaimerMatch[0].trim()}")`,
    });
  }

  for (const [toolName, expectedUrl] of Object.entries(MANAGED_PUBLIC_TOOL_LINKS)) {
    if (prose.includes(toolName)) {
      const escapedTool = toolName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const escapedUrl = expectedUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const linkPattern = new RegExp(`\\[[^\\]]*${escapedTool}[^\\]]*\\]\\(${escapedUrl}/?\\)`);
      if (!linkPattern.test(prose)) {
        violations.push({
          rule: "prose-managed-tool-link",
          message: `body mentions "${toolName}" without clickable link to ${expectedUrl}`,
        });
      }
    }
  }

  return violations;
}

export function validateNoInternalFrontmatterSource(source: string): readonly EditorialViolation[] {
  const fmSource = extractFrontmatterField(source, "source");
  if (!fmSource) return [];
  return [
    {
      rule: "frontmatter-no-internal-source",
      message: `published frontmatter must not leak internal source field ("${fmSource}")`,
    },
  ];
}

export function validatePublishedArticle(input: PublishedArticleInput): readonly EditorialViolation[] {
  return [
    ...validateTitle(input.title, input.firstH1, input.slug),
    ...validateTldr(input.tldr),
    ...validateEditorialProse(input.body, input.slug),
  ];
}
