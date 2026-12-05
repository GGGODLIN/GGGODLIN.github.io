import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PLATFORM_HEADINGS = {
  medium: "## Medium",
  vocus: "## 方格子（vocus）",
};

const MEDIUM_WINDOW_MS = 24 * 60 * 60 * 1000;
const MEDIUM_MAX_PER_24H = 2;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSectionSlice(content, heading) {
  const headingIndex = content.indexOf(heading);
  if (headingIndex === -1) return "";
  const afterHeading = headingIndex + heading.length;
  const nextHeadingMatch = content.slice(afterHeading).match(/\n## /);
  const endIndex = nextHeadingMatch ? afterHeading + nextHeadingMatch.index : content.length;
  return content.slice(afterHeading, endIndex);
}

export function checkSyndicationState({
  platform,
  slug,
  logContent = "",
  queueContent = "",
  now = new Date(),
}) {
  const heading = PLATFORM_HEADINGS[platform];
  if (!heading) {
    throw new Error(`Unsupported platform: ${platform}`);
  }

  const section = getSectionSlice(logContent, heading);
  const slugPattern = new RegExp(`^\\s*-\\s+[^\\n]*\\|\\s*${escapeRegex(slug)}\\s*\\|`, "m");
  const existingLine = section.match(slugPattern)?.[0]?.trim() ?? null;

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
    const queuedLine = queueContent.match(queuePattern)?.[0]?.trim() ?? null;

    const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
    const recentTimestamps = [];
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

/**
 * @param {{ platform: string; date: string; slug: string; url: string; canonical: string; publishedAt?: string; meta?: string }} params
 */
export function formatSyndicationEntry({
  platform,
  date,
  slug,
  url,
  canonical,
  publishedAt,
  meta = "",
}) {
  if (!PLATFORM_HEADINGS[platform]) {
    throw new Error(`Unsupported platform: ${platform}`);
  }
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

export function appendEntryToSection(logContent, platform, entryLine) {
  const heading = PLATFORM_HEADINGS[platform];
  if (!heading) {
    throw new Error(`Unsupported platform: ${platform}`);
  }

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
  const insertAt = nextHeadingMatch ? afterHeading + nextHeadingMatch.index : logContent.length;
  const before = logContent.slice(0, insertAt).replace(/\n*$/, "");
  const after = logContent.slice(insertAt);
  return `${before}\n${entryLine}${after.startsWith("\n") ? after : `\n${after}`}`;
}

export function removeSlugFromQueue(queueContent, slug) {
  if (!queueContent) return "";
  const pattern = new RegExp(`^\\s*-\\s+[^\\n]*\\b${escapeRegex(slug)}\\b[^\\n]*\\r?\\n?`, "gm");
  return queueContent.replace(pattern, "");
}

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    }
  }
  return flags;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);
  const logPath = flags.log ?? join(process.cwd(), "docs/philip/syndication-log.md");
  const queuePath = flags.queue ?? join(process.cwd(), "docs/philip/medium-publish-queue.md");

  if (command === "check") {
    const logContent = existsSync(logPath) ? readFileSync(logPath, "utf8") : "";
    const queueContent = existsSync(queuePath) ? readFileSync(queuePath, "utf8") : "";
    const result = checkSyndicationState({
      platform: flags.platform,
      slug: flags.slug,
      logContent,
      queueContent,
      now: flags.now ? new Date(flags.now) : new Date(),
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.status === "NEW" ? 0 : 2);
  }

  if (command === "append") {
    const publishedAt = flags["published-at"] ?? (flags.platform === "medium" ? new Date().toISOString() : undefined);
    const date = flags.date ?? (publishedAt ? publishedAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
    const entry = formatSyndicationEntry({
      platform: flags.platform,
      date,
      slug: flags.slug,
      url: flags.url,
      canonical: flags.canonical ?? "ok",
      publishedAt,
      meta: flags.meta ?? "",
    });
    mkdirSync(dirname(logPath), { recursive: true });
    const currentLog = existsSync(logPath) ? readFileSync(logPath, "utf8") : "";
    const nextLog = appendEntryToSection(currentLog, flags.platform, entry);
    writeFileSync(logPath, nextLog);

    let queueCleaned = false;
    if (flags.platform === "medium" && existsSync(queuePath)) {
      const currentQueue = readFileSync(queuePath, "utf8");
      const nextQueue = removeSlugFromQueue(currentQueue, flags.slug);
      if (nextQueue !== currentQueue) {
        writeFileSync(queuePath, nextQueue);
        queueCleaned = true;
      }
    }

    const readBack = readFileSync(logPath, "utf8").includes(entry);
    console.log(JSON.stringify({ ok: readBack, entry, logPath, queueCleaned }, null, 2));
    process.exit(readBack ? 0 : 1);
  }

  console.error("usage: node syndicate-guard.mjs <check|append> --platform <medium|vocus> --slug <slug> ...");
  process.exit(1);
}
