export interface ContentSignature {
  readonly topLevelBlocks: number;
  readonly externalLinks: number;
  readonly firstParagraph: string;
  readonly lastParagraph: string;
}

export interface PastePayloadStats {
  readonly slug: string;
  readonly canonicalURL: string;
  readonly selfCanonicalVerified: boolean;
  readonly bytes: number;
  readonly codeBlockPlaceholders: number;
  readonly tablePlaceholders: number;
  readonly relativeLinksAbsolutised: number;
  readonly relativeImagesAbsolutised: number;
  readonly paragraphs: number;
  readonly headings: number;
  readonly contentSignature: ContentSignature;
}

export type SyndicationPlatform = "medium" | "vocus";

export interface SyndicationState {
  readonly status: "NEW" | "PUBLISHED" | "QUEUED_DRAFT" | "MEDIUM_COOLDOWN";
  readonly platform: SyndicationPlatform;
  readonly slug: string;
  readonly existingEntry?: string;
  readonly queuedEntry?: string;
  readonly recentMedium24hCount: number;
  readonly cooldownUntil: string | null;
}

const PLATFORM_HEADINGS: Readonly<Record<SyndicationPlatform, string>> = {
  medium: "## Medium",
  vocus: "## 方格子（vocus）",
};

const MEDIUM_WINDOW_MS = 24 * 60 * 60 * 1000;
const MEDIUM_MAX_PER_24H = 2;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripHtmlTags(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractCanonicalHref(pageHtml: string): string | null {
  const linkTags = pageHtml.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if (/\brel=["']canonical["']/i.test(tag)) {
      const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (href) return href;
    }
  }
  return null;
}

export function computeContentSignature(pasteHtml: string): ContentSignature {
  const blocks =
    pasteHtml.match(
      /<(?:p|h2|h3|h4|blockquote|ul|ol|figure)\b[^>]*>[\s\S]*?<\/(?:p|h2|h3|h4|blockquote|ul|ol|figure)>/gi,
    ) ?? [];
  const paragraphs = (pasteHtml.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? [])
    .map((p) => stripHtmlTags(p))
    .filter((text) => text.length > 0 && !text.startsWith("⟦"));
  const externalLinks = (pasteHtml.match(/<a\b[^>]*\bhref=["']https?:\/\/[^"']+["']/gi) ?? []).length;

  return {
    topLevelBlocks: blocks.length,
    externalLinks,
    firstParagraph: paragraphs[0] ?? "",
    lastParagraph: paragraphs[paragraphs.length - 1] ?? "",
  };
}

export function extractPastePayload(
  pageHtml: string,
  options: { readonly slug: string; readonly site: string; readonly skipCanonicalCheck?: boolean },
): { readonly html: string; readonly stats: PastePayloadStats } {
  const { slug, site, skipCanonicalCheck = false } = options;
  const canonicalURL = `${site}/blog/${slug}/`;
  const pageCanonical = extractCanonicalHref(pageHtml);
  if (!skipCanonicalCheck && pageCanonical !== canonicalURL) {
    throw new Error(`canonical mismatch: expected ${canonicalURL}, got ${pageCanonical ?? "(missing)"}`);
  }

  const article = pageHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/)?.[1];
  if (!article) {
    throw new Error("article tag not found");
  }

  let html = article
    .replace(/<header[\s\S]*?<\/header>/, "")
    .replace(/<footer[\s\S]*?<\/footer>/, "")
    .replace(/<h1[\s\S]*?<\/h1>/, "");

  html = html.replace(
    /<aside[^>]*class="[^"]*article-tldr[^"]*"[^>]*>([\s\S]*?)<\/aside>/,
    (_match, inner: string) => {
      const cleaned = inner
        .replace(/<span[^>]*article-tldr-dot[^>]*><\/span>/g, "")
        .replace(
          /<p[^>]*class="[^"]*article-tldr-label[^"]*"[^>]*>\s*([\s\S]*?)\s*<\/p>/,
          "<p><strong>$1</strong></p>",
        )
        .replace(/<\/?div[^>]*>/g, "")
        .trim();
      return `<blockquote>${cleaned}</blockquote>`;
    },
  );

  const relativeLinks = (html.match(/href="\/(?!\/)/g) ?? []).length;
  html = html.replace(/href="\/(?!\/)/g, `href="${site}/`);

  const relativeImages = (html.match(/src="\/(?!\/)/g) ?? []).length;
  html = html.replace(/src="\/(?!\/)/g, `src="${site}/`);

  const preBlocks: string[] = [];
  html = html.replace(/<pre[\s\S]*?<\/pre>/g, (m) => {
    preBlocks.push(m);
    return `<p>⟦CODE-BLOCK-${preBlocks.length}⟧</p>`;
  });

  const tables: string[] = [];
  html = html.replace(/<table[\s\S]*?<\/table>/g, (m) => {
    tables.push(m);
    return `<p>⟦TABLE-${tables.length}⟧</p>`;
  });

  const trimmedHtml = html.trim();
  return {
    html: trimmedHtml,
    stats: {
      slug,
      canonicalURL,
      selfCanonicalVerified: pageCanonical === canonicalURL,
      bytes: trimmedHtml.length,
      codeBlockPlaceholders: preBlocks.length,
      tablePlaceholders: tables.length,
      relativeLinksAbsolutised: relativeLinks,
      relativeImagesAbsolutised: relativeImages,
      paragraphs: (trimmedHtml.match(/<p[ >]/g) ?? []).length,
      headings: (trimmedHtml.match(/<h2[ >]/g) ?? []).length,
      contentSignature: computeContentSignature(trimmedHtml),
    },
  };
}

function getSectionSlice(content: string, heading: string): string {
  const headingIndex = content.indexOf(heading);
  if (headingIndex === -1) return "";
  const afterHeading = headingIndex + heading.length;
  const nextHeadingMatch = content.slice(afterHeading).match(/\n## /);
  const endIndex = nextHeadingMatch?.index !== undefined ? afterHeading + nextHeadingMatch.index : content.length;
  return content.slice(afterHeading, endIndex);
}

export function checkSyndicationState(params: {
  readonly platform: SyndicationPlatform;
  readonly slug: string;
  readonly logContent?: string;
  readonly queueContent?: string;
  readonly now?: Date | string;
}): SyndicationState {
  const { platform, slug, logContent = "", queueContent = "", now = new Date() } = params;
  const heading = PLATFORM_HEADINGS[platform];
  const section = getSectionSlice(logContent, heading);
  const slugPattern = new RegExp(`^\\s*-\\s+[^\\n]*\\|\\s*${escapeRegex(slug)}\\s*\\|`, "m");
  const existingLine = section.match(slugPattern)?.[0]?.trim();

  if (existingLine) {
    return {
      status: "PUBLISHED",
      platform,
      slug,
      existingEntry: existingLine,
      recentMedium24hCount: 0,
      cooldownUntil: null,
    };
  }

  if (platform === "medium") {
    const queuePattern = new RegExp(`^\\s*-\\s+[^\\n]*\\b${escapeRegex(slug)}\\b`, "m");
    const queuedLine = queueContent.match(queuePattern)?.[0]?.trim();

    const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
    const recentTimestamps: number[] = [];
    for (const match of section.matchAll(/publishedAt=([^\s|]+)/g)) {
      const parsed = Date.parse(match[1]);
      if (!Number.isNaN(parsed) && nowMs - parsed >= 0 && nowMs - parsed < MEDIUM_WINDOW_MS) {
        recentTimestamps.push(parsed);
      }
    }
    recentTimestamps.sort((a, b) => a - b);

    const recentCount = recentTimestamps.length;
    const cooldownUntil =
      recentCount >= MEDIUM_MAX_PER_24H
        ? new Date(recentTimestamps[recentCount - MEDIUM_MAX_PER_24H] + MEDIUM_WINDOW_MS).toISOString()
        : null;

    if (queuedLine) {
      return {
        status: "QUEUED_DRAFT",
        platform,
        slug,
        queuedEntry: queuedLine,
        recentMedium24hCount: recentCount,
        cooldownUntil,
      };
    }

    if (recentCount >= MEDIUM_MAX_PER_24H) {
      return {
        status: "MEDIUM_COOLDOWN",
        platform,
        slug,
        recentMedium24hCount: recentCount,
        cooldownUntil,
      };
    }

    return {
      status: "NEW",
      platform,
      slug,
      recentMedium24hCount: recentCount,
      cooldownUntil: null,
    };
  }

  return {
    status: "NEW",
    platform,
    slug,
    recentMedium24hCount: 0,
    cooldownUntil: null,
  };
}

export function formatSyndicationEntry(params: {
  readonly platform: SyndicationPlatform;
  readonly date: string;
  readonly slug: string;
  readonly url: string;
  readonly canonical: string;
  readonly publishedAt?: string;
  readonly meta?: string;
}): string {
  const { platform, date, slug, url, canonical, publishedAt, meta = "" } = params;
  if (platform === "medium" && !publishedAt) {
    throw new Error("Medium syndication entry requires --published-at <ISO-8601>");
  }

  const parts = [date, slug, url, `canonical=${canonical}`];
  if (publishedAt) {
    parts.push(`publishedAt=${publishedAt}`);
  }
  if (meta.trim().length > 0) {
    parts.push(meta.trim());
  }
  return `- ${parts.join(" | ")}`;
}

export function appendEntryToSection(logContent: string, platform: SyndicationPlatform, entryLine: string): string {
  const heading = PLATFORM_HEADINGS[platform];
  if (logContent.trim().length === 0) {
    return `# Syndication Log\n\n${heading}\n${entryLine}\n`;
  }

  const headingIndex = logContent.indexOf(heading);
  if (headingIndex === -1) {
    const suffix = logContent.endsWith("\n") ? "\n" : "\n\n";
    return `${logContent}${suffix}${heading}\n${entryLine}\n`;
  }

  const afterHeading = headingIndex + heading.length;
  const nextHeadingMatch = logContent.slice(afterHeading).match(/\n## /);
  const insertAt = nextHeadingMatch?.index !== undefined ? afterHeading + nextHeadingMatch.index : logContent.length;
  const before = logContent.slice(0, insertAt).replace(/\n*$/, "");
  const after = logContent.slice(insertAt);
  return `${before}\n${entryLine}${after.startsWith("\n") ? after : `\n${after}`}`;
}

export function removeSlugFromQueue(queueContent: string, slug: string): string {
  if (!queueContent) return "";
  const pattern = new RegExp(`^\\s*-\\s+[^\\n]*\\b${escapeRegex(slug)}\\b[^\\n]*\\r?\\n?`, "gm");
  return queueContent.replace(pattern, "");
}
