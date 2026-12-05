import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function stripHtmlTags(fragment) {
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

export function extractCanonicalHref(pageHtml) {
  const linkTags = pageHtml.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if (/\brel=["']canonical["']/i.test(tag)) {
      const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (href) return href;
    }
  }
  return null;
}

export function computeContentSignature(pasteHtml) {
  const blocks = pasteHtml.match(/<(?:p|h2|h3|h4|blockquote|ul|ol|figure)\b[^>]*>[\s\S]*?<\/(?:p|h2|h3|h4|blockquote|ul|ol|figure)>/gi) ?? [];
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

export function extractPastePayload(pageHtml, { slug, site, skipCanonicalCheck = false }) {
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

  // 原站頂部先講結論塊（<aside class="article-tldr">）轉成原生 blockquote，讓 Medium / 方格子貼上時保留引言層次。
  html = html.replace(
    /<aside[^>]*class="[^"]*article-tldr[^"]*"[^>]*>([\s\S]*?)<\/aside>/,
    (_match, inner) => {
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

  // 站內相對連結轉絕對。不轉的話：Medium 貼上後變 medium.com/blog/…、vocus 的 Lexical 解析成
  // vocus.cc/blog/… 兩邊都是死連結。負向前瞻排除 protocol-relative 的 href="//cdn…"。
  const relativeLinks = (html.match(/href="\/(?!\/)/g) ?? []).length;
  html = html.replace(/href="\/(?!\/)/g, `href="${site}/`);

  // 圖片 src 同理：相對路徑在 Medium / vocus 網域上解不到，圖會整張消失。
  const relativeImages = (html.match(/src="\/(?!\/)/g) ?? []).length;
  html = html.replace(/src="\/(?!\/)/g, `src="${site}/`);

  const preBlocks = [];
  html = html.replace(/<pre[\s\S]*?<\/pre>/g, (m) => {
    preBlocks.push(m);
    return `<p>⟦CODE-BLOCK-${preBlocks.length}⟧</p>`;
  });

  const tables = [];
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

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const skipCanonicalCheck = args.includes("--skip-canonical-check");
  const slug = args.find((arg) => !arg.startsWith("--"));
  if (!slug) {
    console.error("usage: node medium-paste-html.mjs <slug> [--skip-canonical-check]");
    process.exit(1);
  }

  const site = readFileSync(join(process.cwd(), "astro.config.mjs"), "utf8").match(/site:\s*'([^']+)'/)?.[1];
  const canonicalURL = `${site}/blog/${slug}/`;

  const res = await fetch(canonicalURL);
  if (!res.ok) {
    console.error(`fetch ${canonicalURL} -> ${res.status}`);
    process.exit(1);
  }
  const page = await res.text();
  const { html, stats } = extractPastePayload(page, { slug, site, skipCanonicalCheck });

  const outDir = join("/tmp", `medium-syndicate-${slug}`);
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, "paste.html");
  writeFileSync(outFile, html);

  console.log(JSON.stringify({ ...stats, outFile }, null, 2));
}
